# Delhi Metro Navigator 2.0

> **Your City. Your Metro. Your Journey.**

A complete, production-oriented Delhi NCR Door-to-Door Smart Journey Planner, Interactive Transit Map, Admin Network Control Center, and Automatic Metro Network Update platform built with React, Vite, TypeScript, Tailwind CSS, Express.js, Firebase Auth (Admin-only) & Firestore, and Leaflet / OpenStreetMap.

## Key Capabilities

- **Zero-Friction Public Access**: All commuters can search stations, browse Delhi NCR destinations and movie theatres, calculate door-to-door and metro-only journeys, inspect fares, and use the interactive map immediately without login or account creation.
- **Door-to-Door Smart Journey Planner**: Combines first-mile and last-mile transport (`Walk`, `Auto-Rickshaw`, `Cab`, `Feeder Bus`) with shortest-time and fewest-interchange DMRC/NMRC/Rapid Metro graph routing, displaying stage-by-stage timelines and comparative rankings (`Fastest`, `Cheapest`, `Least Walking`, `Fewest Interchanges`, `Most Convenient`). Verified DMRC metro fares are clearly separated from labelled first/last-mile estimates.
- **Hybrid NCR Place Search & Movie Theatre Discovery**: Searches curated NCR landmarks (including 12 major Delhi NCR Movie Theatres), all operational metro stations, OpenStreetMap Nominatim geocoding (with caching & fallback), GPS current location, saved Home location (`localStorage`), and interactive map pin picking — with zero paid Maps API keys required.
- **Interactive Dual-Mode Map & OSRM Routing**: Supports both **SVG Schematic Network Map** and **Geographic OpenStreetMap (Leaflet)** with OSM attribution compliance, dashed OSRM footpath walking legs, solid line-colored metro segments, dotted OSRM auto/cab road feeder legs, Movie Theatre / POI pins, click-on-map origin/destination selection, and consent-first Live GPS Tracking (`Start Live GPS Tracking` / `Stop Tracking`).
- **Admin-Only Control Portal (`#admin`)**: Restricted via Google Sign-In allowlist (`ADMIN_EMAILS` + `email_verified` + Firestore rules). Manages live application branding (`appName`, `tagline`, colors, typography, homepage toggles, announcement banner, maintenance mode), temporary station/corridor closures with instant rerouting, fare slabs, service alerts, and immutable audit logs.
- **METRO AUTO-SYNC ENGINE (`node-cron`)**: Runs backend scheduled checks via free `node-cron` (defaulting to every 1 hour, configurable in Admin Control Center between 15m, 30m, 1h, 6h, and 24h and stored in Firestore) with concurrency locking and safe retry on failure. Classifies candidate updates (`A` through `E`), strictly isolates planned/future projects (`B_planned_future`), enforces `validateMetroNetworkDatabase` before publication, displays Old vs New JSON diffs, and supports versioned snapshots & rollback.

## Local Setup & Verification

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment**:
   - Review `.env.example` for optional `ADMIN_EMAILS`. Maps, Nominatim search, OSRM walking/road routing, and `node-cron` auto-sync work out of the box with zero paid API keys.
   - Ensure `firebase-applet-config.json` is present in the project root.
3. **Run unit & integration tests (18+ scenarios)**:
   ```bash
   npx tsx --test src/shared/routeEngine.test.ts src/shared/platform2.test.ts
   npm run validate:network
   ```
4. **Start development server (Express + Vite on port 3000)**:
   ```bash
   npm run dev
   ```
5. **Type-check & production build**:
   ```bash
   npm run lint
   npm run build
   NODE_ENV=production npm start
   ```
