import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { initializeApp as initAdminApp, getApps as getAdminApps } from 'firebase-admin/app';
import { getAuth as getAdminAuth } from 'firebase-admin/auth';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { getInitialNetworkDataset } from './src/data/dmrcNetwork.ts';
import { buildMetroNetworkDatabase } from './src/data/metroDatabase.ts';
import { calculateFare } from './src/shared/fareEngine.ts';
import { validateMetroNetworkDatabase } from './src/shared/networkValidator.ts';
import { findMetroRoutes } from './src/shared/routeEngine.ts';
import { findNearestStations, searchStations } from './src/shared/searchEngine.ts';
import type { FareConfig, MetroLine, MetroStation, ServiceAlert } from './src/shared/types.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

if (getAdminApps().length === 0) {
  initAdminApp({
    projectId: firebaseConfig.projectId,
  });
}

const adminAuth = getAdminAuth();
const ADMIN_EMAIL = 'abhishek.gh2001@gmail.com';

// In-memory authoritative operational mirror seeded from verified DMRC dataset
// Admin API mutations and Firestore synchronization update this live without rebuilds.
const networkState = getInitialNetworkDataset();

const app = express();
app.use(express.json({ limit: '1mb' }));

interface AuthedRequest extends express.Request {
  user?: {
    uid: string;
    email?: string;
    email_verified?: boolean;
  };
}

async function requireAdmin(
  req: AuthedRequest,
  res: express.Response,
  next: express.NextFunction
) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required for administrative changes.' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified || decoded.email !== ADMIN_EMAIL) {
      res.status(403).json({ error: 'Authorized administrator privileges required.' });
      return;
    }
    req.user = {
      uid: decoded.uid,
      email: decoded.email,
      email_verified: decoded.email_verified,
    };
    next();
  } catch (err) {
    console.error('Admin token verification failed:', err);
    res.status(401).json({ error: 'Invalid or expired authentication token.' });
  }
}

app.get('/api/health', (_req, res) => {
  res.json({
    status: 'ok',
    stationsCount: networkState.stations.length,
    linesCount: networkState.lines.length,
    lastSyncedAt: networkState.lastSyncedAt,
  });
});

app.get('/api/network', (_req, res) => {
  res.json(networkState);
});

app.get('/api/database', (_req, res) => {
  const db = buildMetroNetworkDatabase(networkState);
  res.json(db);
});

app.get('/api/validate', (_req, res) => {
  const db = buildMetroNetworkDatabase(networkState);
  const validation = validateMetroNetworkDatabase(db);
  res.json(validation);
});

app.get('/api/stations/search', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q : '';
  const limitRaw = Number(req.query.limit ?? 15);
  const limit = Number.isFinite(limitRaw) ? Math.min(50, Math.max(1, limitRaw)) : 15;
  const results = searchStations(q, networkState.stations, networkState.lines, limit);
  res.json({ results });
});

app.get('/api/stations/nearby', (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    res.status(400).json({ error: 'Valid numeric lat and lng query parameters are required.' });
    return;
  }
  const results = findNearestStations(lat, lng, networkState.stations, 6);
  res.json({ results });
});

app.post('/api/route', (req, res) => {
  const { fromStationId, toStationId, isHoliday } = req.body ?? {};
  const result = findMetroRoutes(
    String(fromStationId ?? ''),
    String(toStationId ?? ''),
    networkState.stations,
    networkState.lines,
    networkState.fareConfig,
    { isHoliday: Boolean(isHoliday) }
  );
  if (result.error) {
    res.status(400).json(result);
    return;
  }
  res.json(result);
});

app.post('/api/fare', (req, res) => {
  const { fromStationId, toStationId, isHoliday } = req.body ?? {};
  const result = findMetroRoutes(
    String(fromStationId ?? ''),
    String(toStationId ?? ''),
    networkState.stations,
    networkState.lines,
    networkState.fareConfig,
    { isHoliday: Boolean(isHoliday) }
  );
  if (result.error || result.routes.length === 0) {
    res.status(400).json({ error: result.error ?? 'Unable to calculate fare.' });
    return;
  }
  const primary = result.routes[0];
  const fare = calculateFare(
    primary.totalDistanceKm,
    primary.segments.map((s) => s.lineId),
    networkState.fareConfig,
    { isHoliday: Boolean(isHoliday) }
  );
  res.json({
    fare,
    routeSummary: {
      totalStations: primary.totalStations,
      totalMinutes: primary.totalMinutes,
      interchangeCount: primary.interchangeCount,
      lines: primary.segments.map((s) => s.lineName),
    },
  });
});

// Admin endpoints (verified Firebase ID token required)
app.post('/api/admin/stations', requireAdmin, (req, res) => {
  const body = req.body as Partial<MetroStation>;
  if (!body.id || !body.name || !body.lines?.length) {
    res.status(400).json({ error: 'Station id, name, and at least one line are required.' });
    return;
  }
  const existingIdx = networkState.stations.findIndex((s) => s.id === body.id);
  const stationRecord: MetroStation = {
    id: body.id,
    name: body.name,
    hindiName: body.hindiName || body.name,
    lines: body.lines,
    sequences:
      body.sequences && body.sequences.length > 0
        ? body.sequences
        : body.lines.map((lineId) => ({
            lineId,
            order:
              networkState.stations.filter((s) => s.lines.includes(lineId)).length,
          })),
    isInterchange: body.lines.length > 1,
    interchangeWalkMinutes: body.interchangeWalkMinutes ?? 4,
    lat: Number(body.lat ?? 28.6328),
    lng: Number(body.lng ?? 77.2197),
    schematicX: Number(body.schematicX ?? 760),
    schematicY: Number(body.schematicY ?? 530),
    firstTrain: body.firstTrain || '05:30',
    lastTrain: body.lastTrain || '23:15',
    accessibility:
      body.accessibility ||
      'Step-free elevator access, tactile guiding paths, and wheelchair assistance',
    facilities: body.facilities ?? ['Drinking Water', 'Restrooms', 'CISF Helpdesk'],
    parking: body.parking || 'Two-wheeler & Bicycle parking',
    nearbyLandmarks: body.nearbyLandmarks ?? [`${body.name} Vicinity`],
    feederBus: body.feederBus ?? ['DMRC Feeder Service'],
    aliases: body.aliases ?? [],
    layout: body.layout ?? 'Elevated',
  };

  if (existingIdx >= 0) {
    networkState.stations[existingIdx] = {
      ...networkState.stations[existingIdx],
      ...stationRecord,
    };
  } else {
    networkState.stations.push(stationRecord);
  }
  networkState.lastSyncedAt = new Date().toISOString();
  res.json({ station: stationRecord, totalStations: networkState.stations.length });
});

app.post('/api/admin/lines', requireAdmin, (req, res) => {
  const body = req.body as Partial<MetroLine>;
  if (!body.id || !body.name || !body.color) {
    res.status(400).json({ error: 'Line id, name, and color are required.' });
    return;
  }
  const existingIdx = networkState.lines.findIndex((l) => l.id === body.id);
  const lineRecord: MetroLine = {
    id: body.id,
    code: body.code || body.id.slice(0, 2).toUpperCase(),
    name: body.name,
    hindiName: body.hindiName || body.name,
    color: body.color,
    textColor: body.textColor || '#FFFFFF',
    terminals: body.terminals ?? [body.name, body.name],
    operator: body.operator ?? 'DMRC',
    status: body.status ?? 'operational',
    frequencyPeakMin: Number(body.frequencyPeakMin ?? 5),
    frequencyOffPeakMin: Number(body.frequencyOffPeakMin ?? 8),
  };

  if (existingIdx >= 0) {
    networkState.lines[existingIdx] = { ...networkState.lines[existingIdx], ...lineRecord };
  } else {
    networkState.lines.push(lineRecord);
  }
  networkState.lastSyncedAt = new Date().toISOString();
  res.json({ line: lineRecord });
});

app.put('/api/admin/fare-rules', requireAdmin, (req, res) => {
  const incoming = req.body as Partial<FareConfig>;
  if (!incoming.slabs || !Array.isArray(incoming.slabs) || incoming.slabs.length === 0) {
    res.status(400).json({ error: 'Valid fare slabs array is required.' });
    return;
  }
  networkState.fareConfig = {
    ...networkState.fareConfig,
    ...incoming,
    lastUpdated: new Date().toISOString().slice(0, 10),
  };
  networkState.lastSyncedAt = new Date().toISOString();
  res.json({ fareConfig: networkState.fareConfig });
});

app.post('/api/admin/alerts', requireAdmin, (req, res) => {
  const body = req.body as Partial<ServiceAlert>;
  if (!body.title || !body.message) {
    res.status(400).json({ error: 'Alert title and message are required.' });
    return;
  }
  const alert: ServiceAlert = {
    id: body.id || `alert-${Date.now()}`,
    lineId: body.lineId || 'all',
    severity: body.severity ?? 'advisory',
    title: body.title,
    message: body.message,
    active: body.active ?? true,
    updatedAt: new Date().toISOString(),
  };
  networkState.alerts.unshift(alert);
  networkState.lastSyncedAt = new Date().toISOString();
  res.json({ alert });
});

app.delete('/api/admin/alerts/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  networkState.alerts = networkState.alerts.filter((a) => a.id !== id);
  networkState.lastSyncedAt = new Date().toISOString();
  res.json({ deleted: id });
});

async function startServer() {
  const PORT = Number(process.env.PORT ?? 3000);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Delhi Metro Navigator server running at http://localhost:${PORT}`);
  });
}

startServer();
