import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import {
  DEFAULT_FARE_CONFIG,
  METRO_LINES,
  METRO_STATIONS,
  getInitialNetworkDataset,
} from '../data/dmrcNetwork.ts';
import { NCR_DESTINATIONS } from '../data/ncrDestinations.ts';
import {
  applyClosuresToNetwork,
  applyOsrmResultsToOptions,
  enrichDestinationWithNearestStation,
  osrmSegmentKey,
  planDoorToDoorJourneys,
} from './multimodalEngine.ts';
import {
  ALLOWED_SYNC_INTERVALS,
  DEFAULT_SYNC_INTERVAL_MINUTES,
  MetroAutoSyncEngine,
  classifyUpdateCandidate,
  intervalMinutesToCronExpression,
} from '../server/autoSyncEngine.ts';
import {
  decodeOsrmGeoJsonCoordinates,
  routeOsrmSegment,
} from '../server/osrmService.ts';
import { searchCuratedAndStations } from '../server/placesService.ts';
import { createAppServer } from '../../server.ts';
import type { NetworkDataset, PlaceLocation } from './types.ts';

async function withTestServer<T>(fn: (baseUrl: string) => Promise<T>): Promise<T> {
  const { app } = createAppServer();
  const server = await new Promise<http.Server>((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;
  try {
    return await fn(`http://127.0.0.1:${port}`);
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

test('Scenario 1-3: Public endpoints require zero auth, expose security headers, and reject unauthorized /api/admin access', async () => {
  await withTestServer(async (baseUrl) => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.equal(healthRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(healthRes.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.equal(healthRes.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    const healthJson = (await healthRes.json()) as { status: string; stationsCount: number; networkVersion: string };
    assert.equal(healthJson.status, 'ok');
    assert.ok(healthJson.stationsCount >= 270);
    assert.ok(healthJson.networkVersion);

    const settingsRes = await fetch(`${baseUrl}/api/settings`);
    assert.equal(settingsRes.status, 200);
    const settingsJson = (await settingsRes.json()) as {
      settings: { appName: string; apiIntegrations: { osmOsrmEnabled: boolean; googlePlacesConfigured?: boolean } };
    };
    assert.equal(settingsJson.settings.appName, 'Delhi Metro Navigator');
    assert.equal(settingsJson.settings.apiIntegrations.osmOsrmEnabled, true);
    assert.equal(settingsJson.settings.apiIntegrations.googlePlacesConfigured, undefined);

    // Admin endpoints must reject unauthenticated requests
    const adminOverview = await fetch(`${baseUrl}/api/admin/overview`);
    assert.equal(adminOverview.status, 401);

    const adminSettings = await fetch(`${baseUrl}/api/admin/settings`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer invalid.jwt.token' },
      body: JSON.stringify({ appName: 'Hacked' }),
    });
    assert.equal(adminSettings.status, 401);

    const adminSync = await fetch(`${baseUrl}/api/admin/sync/run`, { method: 'POST' });
    assert.equal(adminSync.status, 401);

    const adminSchedule = await fetch(`${baseUrl}/api/admin/sync/schedule`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ syncIntervalMinutes: 30 }),
    });
    assert.equal(adminSchedule.status, 401);
  });
});

test('Scenario 4: API validates malformed multimodal, reverse-geocode, and nearby requests with HTTP 400', async () => {
  await withTestServer(async (baseUrl) => {
    const badMm = await fetch(`${baseUrl}/api/multimodal-route`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ origin: { lat: 'bad' } }),
    });
    assert.equal(badMm.status, 400);

    const badReverse = await fetch(`${baseUrl}/api/places/reverse?lat=abc&lng=77`);
    assert.equal(badReverse.status, 400);

    const badNearby = await fetch(`${baseUrl}/api/stations/nearby?lat=bad`);
    assert.equal(badNearby.status, 400);

    const emptyGeocode = await fetch(`${baseUrl}/api/places/geocode?q=`);
    assert.equal(emptyGeocode.status, 400);
  });
});

test('Scenario 5-7: Door-to-Door Multimodal Planner computes stages, verified metro fare vs estimates, and rankings to Movie Theatres', async () => {
  const origin: PlaceLocation = {
    id: 'connaught-place-origin',
    name: 'Connaught Place Inner Circle',
    address: 'Block A, Connaught Place, New Delhi',
    category: 'shopping_mall',
    lat: 28.6328,
    lng: 77.2197,
  };
  const selectCitywalk = NCR_DESTINATIONS.find((d) => d.id === 'pvr-select-citywalk-saket');
  assert.ok(selectCitywalk, 'Select Citywalk PVR destination must exist');

  const result = planDoorToDoorJourneys({
    origin,
    destination: selectCitywalk,
    stations: METRO_STATIONS,
    lines: METRO_LINES,
    fareConfig: DEFAULT_FARE_CONFIG,
  });

  assert.equal(result.error, undefined);
  assert.ok(result.options.length >= 4);

  const modes = new Set(result.options.map((o) => o.modeId));
  assert.ok(modes.has('walk_metro_walk'));
  assert.ok(modes.has('auto_metro_walk'));
  assert.ok(modes.has('cab_metro_walk'));
  assert.ok(modes.has('bus_metro_walk'));
  assert.ok(modes.has('direct_cab'));

  const walkMetro = result.options.find((o) => o.modeId === 'walk_metro_walk')!;
  assert.ok(walkMetro.verifiedMetroFareInr > 0);
  assert.equal(walkMetro.estimatedFirstLastMileInr, 0);
  assert.equal(walkMetro.estimatedTotalCostInr, walkMetro.verifiedMetroFareInr);
  assert.ok(walkMetro.totalWalkingMinutes >= 1);
  assert.ok(walkMetro.costDisclaimer.includes('estimate'));
  assert.ok(walkMetro.legs.some((l) => l.mode === 'walk'));
  assert.ok(walkMetro.legs.some((l) => l.mode === 'metro'));
  assert.ok(walkMetro.boardingStation);
  assert.ok(walkMetro.alightingStation);

  const allTags = new Set(result.options.flatMap((o) => o.rankingTags));
  assert.ok(allTags.has('Fastest'));
  assert.ok(allTags.has('Cheapest'));
  assert.ok(allTags.has('Least Walking'));
  assert.ok(allTags.has('Fewest Interchanges'));
  assert.ok(allTags.has('Most Convenient'));
});

test('Scenario 8: Short-distance trip offers Direct Walk option with zero cost', () => {
  const origin: PlaceLocation = {
    id: 'orig-short',
    name: 'Select Citywalk Gate 1',
    address: 'Saket, New Delhi',
    category: 'custom_address',
    lat: 28.5286,
    lng: 77.2192,
  };
  const dest: PlaceLocation = {
    id: 'dest-short',
    name: 'DLF Avenue Mall',
    address: 'Saket, New Delhi',
    category: 'shopping_mall',
    lat: 28.5279,
    lng: 77.2169,
  };

  const result = planDoorToDoorJourneys({
    origin,
    destination: dest,
    stations: METRO_STATIONS,
    lines: METRO_LINES,
    fareConfig: DEFAULT_FARE_CONFIG,
  });

  const directWalk = result.options.find((o) => o.modeId === 'direct_walk');
  assert.ok(directWalk, 'Trips under 2.4km must offer Direct Walk option');
  assert.equal(directWalk.estimatedTotalCostInr, 0);
  assert.equal(directWalk.verifiedMetroFareInr, 0);
});

test('Scenario 9-10: Movie Theatre directory and Places API enrich theatres with nearest metro station and walk distance', async () => {
  const theatres = NCR_DESTINATIONS.filter((d) => d.category === 'movie_theatre');
  assert.ok(theatres.length >= 10, 'Should have comprehensive NCR movie theatres directory');

  const enriched = theatres
    .map((t) => enrichDestinationWithNearestStation(t, METRO_STATIONS))
    .filter((item): item is NonNullable<typeof item> => item !== null);
  assert.equal(enriched.length, theatres.length);
  for (const item of enriched) {
    assert.ok(item.nearestStation.name.length > 0);
    assert.ok(item.distanceFromStationKm >= 0);
    assert.ok(item.walkMinutesFromStation >= 1);
  }

  const hits = searchCuratedAndStations('Select Citywalk', METRO_STATIONS, METRO_LINES);
  assert.ok(hits.some((h) => h.id === 'pvr-select-citywalk-saket'));

  await withTestServer(async (baseUrl) => {
    const res = await fetch(`${baseUrl}/api/places/search?category=movie_theatre&q=PVR`);
    assert.equal(res.status, 200);
    const body = (await res.json()) as { results: Array<{ category: string; nearestStation?: { id: string } }> };
    assert.ok(body.results.length >= 3);
    assert.ok(body.results.every((r) => r.category === 'movie_theatre'));
    assert.ok(body.results.every((r) => Boolean(r.nearestStation?.id)));

    const routeRes = await fetch(`${baseUrl}/api/multimodal-route`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        origin: { id: 'o', name: 'New Delhi Railway Station', address: 'NDLS', category: 'railway_station', lat: 28.6429, lng: 77.2191 },
        destination: NCR_DESTINATIONS.find((d) => d.id === 'pvr-select-citywalk-saket'),
      }),
    });
    assert.equal(routeRes.status, 200);
    const routeBody = (await routeRes.json()) as { options: Array<{ modeId: string }> };
    assert.ok(routeBody.options.length >= 4);
  });
});

test('Scenario 11-12: Temporary station & corridor closures automatically reroute Door-to-Door and Metro journeys', () => {
  const origin: PlaceLocation = {
    id: 'o-kg',
    name: 'Kashmere Gate ISBT',
    address: 'Kashmere Gate',
    category: 'bus_terminal',
    lat: 28.6675,
    lng: 77.2282,
  };
  const dest: PlaceLocation = {
    id: 'd-hk',
    name: 'Hauz Khas Village',
    address: 'Hauz Khas, South Delhi',
    category: 'tourist_attraction',
    lat: 28.5431,
    lng: 77.2067,
  };

  // Close Rajiv Chowk temporarily
  const closures = [
    {
      id: 'closure-rc',
      targetType: 'station' as const,
      targetId: 'rajiv-chowk',
      targetName: 'Rajiv Chowk',
      reason: 'Scheduled platform maintenance',
      active: true,
      updatedAt: new Date().toISOString(),
    },
  ];

  const { closedStationNames } = applyClosuresToNetwork(METRO_STATIONS, METRO_LINES, closures);
  assert.equal(closedStationNames.length, 1);

  const rerouted = planDoorToDoorJourneys({
    origin,
    destination: dest,
    stations: METRO_STATIONS,
    lines: METRO_LINES,
    fareConfig: DEFAULT_FARE_CONFIG,
    closures,
  });

  const metroOption = rerouted.options.find((o) => o.metroRoute);
  assert.ok(metroOption, 'Should find alternate corridor route avoiding closed Rajiv Chowk');
  assert.ok(
    !metroOption!.metroRoute!.allStationIds.includes('rajiv-chowk'),
    'Rerouted metro path must avoid closed Rajiv Chowk station'
  );
  assert.ok(metroOption!.closureWarnings.length >= 1);
});

test('Scenario 13-18: Metro Auto-Sync Engine handles A-E classification, Category B isolation, validation gate, rollback, and offline resilience', async () => {
  let state: NetworkDataset = getInitialNetworkDataset();
  const engine = new MetroAutoSyncEngine(
    () => state,
    (next) => {
      state = next;
    },
    DEFAULT_SYNC_INTERVAL_MINUTES
  );

  // 13. Classification A..E
  assert.equal(
    classifyUpdateCandidate({
      title: 'Station Update',
      summary: 'Operational update',
      entityType: 'station',
      operationalStatusFlag: 'operational',
    }).category,
    'A_operational_confirmed'
  );
  assert.equal(
    classifyUpdateCandidate({
      title: 'Golden Line Phase IV',
      summary: 'Planned future corridor',
      entityType: 'project',
      operationalStatusFlag: 'planned',
    }).category,
    'B_planned_future'
  );
  assert.equal(
    classifyUpdateCandidate({
      title: 'Airport Extension Works',
      summary: 'Under construction',
      entityType: 'line',
      operationalStatusFlag: 'under_construction',
    }).category,
    'B_planned_future'
  );
  assert.equal(
    classifyUpdateCandidate({
      title: 'Station Concourse Renovation',
      summary: 'Escalator replacement upgrade',
      entityType: 'station',
      operationalStatusFlag: 'renovation',
    }).category,
    'C_construction_renovation'
  );
  assert.equal(
    classifyUpdateCandidate({
      title: 'Short Signal Delay',
      summary: 'Temporary advisory on Blue Line',
      entityType: 'disruption',
      operationalStatusFlag: 'advisory',
    }).category,
    'D_temporary_disruption'
  );
  assert.equal(
    classifyUpdateCandidate({
      title: 'Social media rumor',
      summary: 'Unverified report circulating online',
      entityType: 'station',
      operationalStatusFlag: 'rumor',
    }).category,
    'E_unverified_report'
  );

  // 14. Strict Category B Isolation (Golden Line must never enter active routing)
  const initialStationCount = state.stations.length;
  const initialLineCount = state.lines.length;
  const goldenProposal = engine.stageProposal({
    title: 'Golden Line Aerocity – Tughlakabad Corridor',
    summary: 'Under construction Phase IV corridor',
    entityType: 'project',
    changeType: 'add',
    operationalStatusFlag: 'planned',
    newValue: { id: 'golden-line', name: 'Golden Line', operationalStatus: 'planned' },
  });
  assert.equal(goldenProposal.category, 'B_planned_future');
  assert.equal(goldenProposal.entersOperationalRouting, false);

  const goldenApprove = engine.approveProposal(goldenProposal.id, 'admin@test.com');
  assert.equal(goldenApprove.appliedToOperational, false);
  assert.equal(state.stations.length, initialStationCount);
  assert.equal(state.lines.length, initialLineCount);
  assert.ok(!state.lines.some((l) => l.id === 'golden-line'));

  // 15. Validation gate rejects invalid operational station update
  const badStationProposal = engine.stageProposal({
    title: 'Broken Station Coordinate Test',
    summary: 'Malformed latitude outside NCR bounds',
    entityType: 'station',
    changeType: 'add',
    operationalStatusFlag: 'operational',
    newValue: { id: 'broken-station', name: 'Broken Station', lat: 12.9, lng: 77.5 },
  });
  assert.equal(badStationProposal.status, 'blocked_validation');
  assert.ok(badStationProposal.validationErrors.length >= 1);
  const badApprove = engine.approveProposal(badStationProposal.id, 'admin@test.com');
  assert.ok(badApprove.error);

  // 16. Category D advisory publication + Category A versioned operational update + rollback snapshot restoration
  const advisoryProposal = engine.stageProposal({
    title: 'Signage Advisory',
    summary: 'Check Platform 2 signage',
    entityType: 'disruption',
    changeType: 'advisory',
    operationalStatusFlag: 'advisory',
    newValue: { lineId: 'yellow', title: 'Signage Advisory', message: 'Check Platform 2 signage', severity: 'info' },
  });
  assert.equal(advisoryProposal.status, 'pending');
  engine.approveProposal(advisoryProposal.id, 'admin@test.com');
  assert.ok(state.alerts.some((a) => a.title === 'Signage Advisory'));

  const initialYellowFreq = state.lines.find((l) => l.id === 'yellow')?.frequencyPeakMin;
  const opProposal = engine.stageProposal({
    title: 'Yellow Line Peak Frequency Optimization',
    summary: 'Confirmed DMRC headway upgrade to 2 mins peak',
    entityType: 'line',
    changeType: 'update',
    operationalStatusFlag: 'operational',
    previousValue: { id: 'yellow', frequencyPeakMin: initialYellowFreq },
    newValue: { id: 'yellow', name: 'Yellow Line', frequencyPeakMin: 2 },
  });
  assert.equal(opProposal.category, 'A_operational_confirmed');
  const opApproved = engine.approveProposal(opProposal.id, 'admin@test.com');
  assert.equal(opApproved.appliedToOperational, true);
  assert.equal(state.lines.find((l) => l.id === 'yellow')?.frequencyPeakMin, 2);

  const overviewAfterApprove = engine.getState();
  assert.ok(overviewAfterApprove.versions.length >= 2);
  const baseVersion = overviewAfterApprove.versions[overviewAfterApprove.versions.length - 1];
  const rollback = engine.rollbackToVersion(baseVersion.versionId, 'admin@test.com');
  assert.ok(rollback);
  assert.equal(state.lines.find((l) => l.id === 'yellow')?.frequencyPeakMin, initialYellowFreq);
  assert.ok(!state.alerts.some((a) => a.title === 'Signage Advisory'));

  // 17. Source toggles, allowed schedule normalization, and cron expression mapping
  engine.toggleSource('dmrc-official', false);
  assert.equal(engine.getState().sources.find((s) => s.id === 'dmrc-official')?.enabled, false);
  assert.equal(engine.setScheduleInterval(2), 15);
  assert.equal(engine.setScheduleInterval(360), 360);
  assert.equal(engine.getState().cronExpression, '0 */6 * * *');
  assert.deepEqual([...ALLOWED_SYNC_INTERVALS], [15, 30, 60, 360, 1440]);
  assert.equal(intervalMinutesToCronExpression(15), '*/15 * * * *');
  assert.equal(intervalMinutesToCronExpression(30), '*/30 * * * *');
  assert.equal(intervalMinutesToCronExpression(60), '0 * * * *');
  assert.equal(intervalMinutesToCronExpression(1440), '0 0 * * *');

  // 18. Offline-safe sync run preserves last verified dataset cleanly
  const syncJob = await engine.runSync('manual', 'admin@test.com', { skipExternalFetch: true });
  assert.equal(syncJob.status, 'success');
  assert.equal(state.stations.length, initialStationCount);
  assert.equal(engine.verifyCurrentNetwork().valid, true);
  engine.stopScheduler();
});

test('Scenario 19: OSRM GeoJSON decoder, foot/driving segment routing, fallback safety, and multimodal enrichment', async () => {
  const decoded = decodeOsrmGeoJsonCoordinates([
    [77.2197, 28.6328],
    [77.2212, 28.6341],
    [77.2235, 28.6358],
  ]);
  assert.deepEqual(decoded, [
    [28.6328, 77.2197],
    [28.6341, 77.2212],
    [28.6358, 77.2235],
  ]);

  const mockOsrmFetch = (async () => ({
    ok: true,
    status: 200,
    json: async () => ({
      code: 'Ok',
      routes: [
        {
          distance: 1450,
          duration: 1080,
          geometry: {
            coordinates: [
              [77.2197, 28.6328],
              [77.221, 28.6335],
              [77.2225, 28.6349],
            ],
          },
        },
      ],
    }),
  })) as unknown as typeof fetch;

  const footSeg = await routeOsrmSegment({
    profile: 'foot',
    fromLatLng: [28.6328, 77.2197],
    toLatLng: [28.6349, 77.2225],
    fetchImpl: mockOsrmFetch,
  });
  assert.equal(footSeg.source, 'osrm');
  assert.equal(footSeg.distanceKm, 1.45);
  assert.equal(footSeg.durationMinutes, 18);
  assert.equal(footSeg.pathCoordinates.length, 3);

  const failingFetch = (async () => {
    throw new Error('OSRM timeout');
  }) as unknown as typeof fetch;

  const fallbackDrive = await routeOsrmSegment({
    profile: 'driving',
    fromLatLng: [28.6101, 77.2001],
    toLatLng: [28.5902, 77.2402],
    fetchImpl: failingFetch,
  });
  assert.equal(fallbackDrive.source, 'fallback');
  assert.ok(fallbackDrive.distanceKm > 0);
  assert.ok(fallbackDrive.durationMinutes >= 1);
  assert.equal(fallbackDrive.pathCoordinates.length, 2);

  // Apply mocked OSRM geometries onto multimodal journey options
  const origin: PlaceLocation = {
    id: 'osrm-orig',
    name: 'India Gate Lawns',
    address: 'Kartavya Path, New Delhi',
    category: 'tourist_attraction',
    lat: 28.6129,
    lng: 77.2295,
  };
  const dest = NCR_DESTINATIONS.find((d) => d.id === 'pvr-select-citywalk-saket')!;
  const planned = planDoorToDoorJourneys({
    origin,
    destination: dest,
    stations: METRO_STATIONS,
    lines: METRO_LINES,
    fareConfig: DEFAULT_FARE_CONFIG,
  });

  const walkMetro = planned.options.find((o) => o.modeId === 'walk_metro_walk')!;
  const firstWalkLeg = walkMetro.legs.find((l) => l.mode === 'walk' && l.distanceKm > 0)!;
  assert.ok(firstWalkLeg, 'Expected non-zero walking leg for OSRM enrichment');
  const osrmMap = new Map();
  osrmMap.set(osrmSegmentKey('foot', firstWalkLeg.fromLatLng, firstWalkLeg.toLatLng), footSeg);

  const enriched = applyOsrmResultsToOptions(planned.options, osrmMap);
  const enrichedWalkMetro = enriched.find((o) => o.modeId === 'walk_metro_walk')!;
  const enrichedFirstLeg = enrichedWalkMetro.legs.find((l) => l.id === firstWalkLeg.id)!;
  assert.equal(enrichedFirstLeg.pathCoordinates.length, 3);
  assert.equal(enrichedFirstLeg.durationMinutes, 18);
  assert.ok(enrichedWalkMetro.totalWalkingMinutes >= 18);
  assert.ok(enrichedFirstLeg.instruction.includes('OSRM'));
});

test('Scenario 20: node-cron auto-sync defaults to 60m, prevents concurrent duplicates, and safely retries failed runs', async () => {
  let state: NetworkDataset = getInitialNetworkDataset();
  let calls = 0;

  const engine = new MetroAutoSyncEngine(
    () => state,
    (next) => {
      state = next;
    },
    undefined,
    {
      retryDelayMs: 25,
      sourceFetcher: async () => {
        calls += 1;
        await new Promise((r) => setTimeout(r, 20));
        // Fail on the very first sync batch (5 sources), succeed on retry
        if (calls <= 5) {
          return { ok: false, status: 503, text: '', note: 'Simulated 503 outage' };
        }
        return { ok: true, status: 200, text: '<html><title>DMRC Status OK</title></html>', note: 'HTTP 200 OK' };
      },
    }
  );

  try {
    const initialOverview = engine.getState();
    assert.equal(initialOverview.syncIntervalMinutes, 60);
    assert.equal(initialOverview.cronExpression, '0 * * * *');
    assert.equal(initialOverview.syncStatus, 'idle');

    // Concurrent calls share the exact same in-flight promise and produce only 1 job record
    const [jobA, jobB] = await Promise.all([
      engine.runSync('manual', 'admin1@test.com'),
      engine.runSync('scheduled', 'node-cron@system'),
    ]);
    assert.equal(jobA.id, jobB.id);
    assert.equal(jobA.status, 'failed');
    assert.equal(engine.getState().jobs.length, 1);
    assert.equal(engine.getState().syncStatus, 'failed');
    assert.ok(engine.getState().lastSyncError?.includes('Simulated 503 outage'));

    // Wait briefly for the safe bounded auto-retry (retryDelayMs = 25ms)
    await new Promise((r) => setTimeout(r, 140));

    const afterRetry = engine.getState();
    assert.equal(afterRetry.jobs.length, 2);
    assert.equal(afterRetry.jobs[0].trigger, 'retry');
    assert.equal(afterRetry.jobs[0].status, 'success');
    assert.equal(afterRetry.syncStatus, 'success');
    assert.equal(afterRetry.lastSyncError, null);
    assert.ok(afterRetry.lastSuccessfulSyncAt);
  } finally {
    engine.stopScheduler();
  }
});
