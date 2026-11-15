import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FARE_CONFIG,
  METRO_LINES,
  METRO_STATIONS,
} from '../data/dmrcNetwork.ts';
import { buildMetroNetworkDatabase } from '../data/metroDatabase.ts';
import { calculateFare, haversineDistanceKm } from './fareEngine.ts';
import { validateMetroNetworkDatabase } from './networkValidator.ts';
import { findMetroRoutes } from './routeEngine.ts';
import { findNearestStations, searchStations } from './searchEngine.ts';

test('Normalized NCR database passes complete graph, sequence symmetry, and reachability validation', () => {
  const db = buildMetroNetworkDatabase();
  const validation = validateMetroNetworkDatabase(db);

  assert.equal(validation.valid, true, validation.errors.join('; '));
  assert.equal(validation.errors.length, 0);
  assert.equal(validation.stats.operatorsCount, 3);
  assert.equal(validation.stats.linesCount, 14);
  assert.equal(validation.stats.unreachableStations.length, 0);
  assert.equal(validation.stats.stationsMissingPrevNextSymmetry, 0);

  // Verify NMRC Aqua Line has all 21 operational stations in order
  const aquaStations = db.stations.filter((s) => s.lines.includes('aqua'));
  assert.equal(aquaStations.length, 21);
  assert.ok(aquaStations.some((s) => s.id === 'noida-sector-143'));
  assert.ok(aquaStations.some((s) => s.id === 'noida-sector-148'));
  assert.ok(aquaStations.some((s) => s.id === 'gnida-office'));
  assert.ok(aquaStations.some((s) => s.id === 'depot-station'));

  // Verify separate physical stations are NOT merged
  assert.notEqual(
    db.stations.find((s) => s.id === 'pitampura')?.id,
    db.stations.find((s) => s.id === 'madhuban-chowk')?.id
  );
  assert.notEqual(
    db.stations.find((s) => s.id === 'dhaula-kuan')?.id,
    db.stations.find((s) => s.id === 'durgabai-deshmukh-south-campus')?.id
  );
  assert.notEqual(
    db.stations.find((s) => s.id === 'noida-sector-52')?.id,
    db.stations.find((s) => s.id === 'noida-sector-51')?.id
  );
});

test('Kashmere Gate <-> Rajiv Chowk computes direct Yellow Line route in both directions with STEP 1..N instructions', () => {
  const forward = findMetroRoutes(
    'kashmere-gate',
    'rajiv-chowk',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(forward.error, undefined);
  assert.ok(forward.routes.length >= 1);
  const rec = forward.routes[0];
  assert.equal(rec.interchangeCount, 0);
  assert.equal(rec.segments.length, 1);
  assert.equal(rec.segments[0].lineId, 'yellow');
  assert.equal(rec.segments[0].directionTerminal, 'Millennium City Centre Gurugram');
  assert.equal(rec.totalStations, 5);
  assert.ok(rec.steps.length >= 3);
  assert.equal(rec.steps[0].stepNumber, 1);
  assert.ok(rec.steps[0].title.includes('Kashmere Gate'));
  assert.ok(rec.fare.singleJourneyFare >= 20);
  assert.ok(rec.fare.smartCardFare < rec.fare.singleJourneyFare);

  const reverse = findMetroRoutes(
    'rajiv-chowk',
    'kashmere-gate',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(reverse.error, undefined);
  assert.equal(reverse.routes[0].segments[0].directionTerminal, 'Samaypur Badli');
});

test('Single & multiple interchange routes populate paid/unpaid transfer metadata', () => {
  const singleIc = findMetroRoutes(
    'rithala',
    'hauz-khas',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(singleIc.error, undefined);
  const r1 = singleIc.routes[0];
  assert.ok(r1.interchangeCount >= 1);
  assert.equal(r1.interchanges.length, r1.interchangeCount);
  for (const ic of r1.interchanges) {
    assert.ok(ic.station.name.length > 0);
    assert.ok(ic.toDirection.length > 0);
    assert.ok(ic.platformInfo.length > 0);
    assert.notEqual(ic.fromLineId, ic.toLineId);
  }

  // Multi-interchange corridor across Green -> Blue/Yellow -> Magenta
  const multiIc = findMetroRoutes(
    'brigadier-hoshiar-singh',
    'okhla-bird-sanctuary',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(multiIc.error, undefined);
  assert.ok(multiIc.routes[0].interchangeCount >= 2);
  assert.ok(multiIc.routes[0].steps.some((s) => s.type === 'interchange'));
});

test('Branch corridors, Pink Line Ring closure, Magenta North, Airport Express, Rapid Metro, and 21-station Aqua Line connect accurately', () => {
  // 1. Pink Line Northern Ring (March 2026 operational closure): Burari -> Yamuna Vihar direct
  const pinkRing = findMetroRoutes(
    'burari',
    'yamuna-vihar',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(pinkRing.error, undefined);
  assert.equal(pinkRing.routes[0].interchangeCount, 0);
  assert.equal(pinkRing.routes[0].segments[0].lineId, 'pink');

  // 2. Magenta Line Krishna Park Extn -> Botanical Garden
  const magWest = findMetroRoutes(
    'krishna-park-extension',
    'hauz-khas',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(magWest.error, undefined);
  assert.equal(magWest.routes[0].interchangeCount, 0);

  // 3. Magenta Line North (Deepali Chowk -> Hauz Khas via Haiderpur Badli Mor / Yellow Line)
  const magNorth = findMetroRoutes(
    'deepali-chowk',
    'hauz-khas',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(magNorth.error, undefined);
  assert.ok(magNorth.routes[0].segments.some((s) => s.lineId === 'magenta_north'));

  // 4. Separate physical transfer Pitampura (Red) -> Deepali Chowk (Magenta North via Madhuban Chowk unpaid link)
  const pitamTransfer = findMetroRoutes(
    'kohat-enclave',
    'deepali-chowk',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(pitamTransfer.error, undefined);
  assert.ok(pitamTransfer.routes[0].interchanges.some((ic) => !ic.paidAreaTransfer));

  // 5. Vaishali branch & Green Kirti Nagar branch
  const vaishaliRoute = findMetroRoutes(
    'rajiv-chowk',
    'vaishali',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(vaishaliRoute.error, undefined);
  assert.ok(vaishaliRoute.routes[0].segments.some((s) => s.lineId === 'blue_vaishali'));

  const kirtiBranch = findMetroRoutes(
    'kirti-nagar',
    'peeragarhi',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(kirtiBranch.error, undefined);
  assert.ok(kirtiBranch.routes[0].segments.some((s) => s.lineId === 'green_kirti'));

  // 6. Airport Express, Rapid Metro Gurugram, Grey Line & NMRC Aqua 21st terminal (Depot Station)
  const airportRoute = findMetroRoutes(
    'rajiv-chowk',
    'yashobhoomi-dwarka-sec-25',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(airportRoute.error, undefined);
  assert.ok(airportRoute.routes[0].segments.some((s) => s.lineId === 'airport'));

  const rapidRoute = findMetroRoutes(
    'new-delhi',
    'cyber-city',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(rapidRoute.error, undefined);
  assert.ok(rapidRoute.routes[0].segments.some((s) => s.lineId === 'rapid'));

  const greyRoute = findMetroRoutes(
    'rajiv-chowk',
    'dhansa-bus-stand',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(greyRoute.error, undefined);
  assert.ok(greyRoute.routes[0].segments.some((s) => s.lineId === 'grey'));

  const aquaRoute = findMetroRoutes(
    'rajiv-chowk',
    'depot-station',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(aquaRoute.error, undefined);
  assert.ok(aquaRoute.routes[0].segments.some((s) => s.lineId === 'aqua'));
  assert.ok(aquaRoute.routes[0].interchanges.some((ic) => !ic.paidAreaTransfer));
});

test('Invalid, same-station, and maintenance corridor selections return clear validation errors', () => {
  const same = findMetroRoutes(
    'rajiv-chowk',
    'rajiv-chowk',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(same.routes.length, 0);
  assert.ok(same.error);

  const missing = findMetroRoutes(
    'non-existent-id',
    'rajiv-chowk',
    METRO_STATIONS,
    METRO_LINES,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(missing.routes.length, 0);
  assert.ok(missing.error);

  const maintenanceLines = METRO_LINES.map((l) =>
    l.id === 'aqua' ? { ...l, status: 'maintenance' as const } : l
  );
  const blocked = findMetroRoutes(
    'rajiv-chowk',
    'depot-station',
    METRO_STATIONS,
    maintenanceLines,
    DEFAULT_FARE_CONFIG
  );
  assert.equal(blocked.routes.length, 0);
  assert.ok(blocked.error?.toLowerCase().includes('maintenance'));
});

test('Fare engine calculates configurable weekday, smart card, off-peak, and holiday slabs', () => {
  const fare10km = calculateFare(10, ['blue'], DEFAULT_FARE_CONFIG);
  assert.equal(fare10km.singleJourneyFare, 30);
  assert.equal(fare10km.smartCardFare, 27);
  assert.equal(fare10km.offPeakSmartCardFare, 24);
  assert.equal(fare10km.holidayFare, 20);

  const holidayFare = calculateFare(10, ['blue'], DEFAULT_FARE_CONFIG, { isHoliday: true });
  assert.equal(holidayFare.singleJourneyFare, 20);
});

test('Search engine normalizes punctuation/abbreviations and matches English, Hindi, aliases, and new Phase IV stations', () => {
  const cpMatches = searchStations('CP', METRO_STATIONS, METRO_LINES);
  assert.equal(cpMatches[0].station.id, 'rajiv-chowk');

  const hindiMatches = searchStations('कश्मीरी', METRO_STATIONS, METRO_LINES);
  assert.equal(hindiMatches[0].station.id, 'kashmere-gate');

  const secMatch = searchStations('sec 18', METRO_STATIONS, METRO_LINES);
  assert.ok(secMatch.some((m) => m.station.id === 'noida-sector-18'));

  const rkMatch = searchStations('rk ashram', METRO_STATIONS, METRO_LINES);
  assert.ok(rkMatch.some((m) => m.station.id === 'rk-ashram-marg'));

  const newStationMatch = searchStations('Deepali', METRO_STATIONS, METRO_LINES);
  assert.equal(newStationMatch[0].station.id, 'deepali-chowk');
});

test('Haversine nearby finder returns closest metro station to Connaught Place', () => {
  const nearCP = findNearestStations(28.6328, 77.2197, METRO_STATIONS, 3);
  assert.equal(nearCP[0].station.id, 'rajiv-chowk');
  assert.ok(haversineDistanceKm(28.6328, 77.2197, 28.6675, 77.2282) > 3);
});
