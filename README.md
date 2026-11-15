# Delhi Metro Navigator

> **Your City. Your Metro. Your Journey.**

A production-grade Delhi Metro (DMRC & NCR) navigation Progressive Web App built with React, Vite, TypeScript, Tailwind CSS, Express.js, Firebase Auth & Firestore, Leaflet/OpenStreetMap, and an SVG schematic network visualizer.

## Features

- **Smart Route Planner**: Graph-based multi-criteria Dijkstra routing engine on a `(station, line)` state-space graph computing **Recommended**, **Fastest**, **Fewest Interchanges**, and **Alternative** routes with train direction terminals, intermediate stops, interchange walk times, distance, travel duration, and fares.
- **Complete Operational DMRC & NCR Network**: Yellow, Blue, Blue (Vaishali Branch), Red, Green, Green (Kirti Nagar Branch), Violet, Pink, Magenta, Grey, Airport Express, Rapid Metro Gurugram, and NMRC Aqua Line with pedestrian skywalk interchanges (Dhaula Kuan ↔ South Campus, Noida Sec 52 ↔ Sec 51).
- **Interactive Metro Map**: Dual-mode **SVG Schematic Network Map** (pan, drag, zoom, direct search, line filtering, route highlighting, station quick-cards) and **Geographic OpenStreetMap (Leaflet)** view.
- **Configurable Fare Calculator**: Single Journey Token/QR, Smart Card (10% discount), Off-Peak Smart Card (extra 10%), and Sunday/National Holiday slabs with Airport Express and Rapid Metro rules.
- **Station Details & Favourites**: First/last train timings, nearby landmarks, feeder bus links, parking, accessibility info, embedded Leaflet map, and synced favourites/journey history (Firebase Firestore for signed-in users, localStorage in Guest Mode).
- **Bilingual & Dual-Theme**: Full English and Hindi (`हिंदी`) UI & station search (including common aliases like `CP`, `IGI`, `NDLS`, `HUDA`), plus Light and Dark mode.
- **Admin Data Manager**: Live management of stations, lines, fare slabs, schedules, and service alerts secured by Firebase Auth & Firestore Security Rules.
- **Installable PWA**: Service worker precaching, offline route/fare fallback, and in-app install prompt.

## Local Setup

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Configure environment & Firebase**:
   - Ensure `firebase-applet-config.json` is present in the project root.
   - Review `.env.example` for optional runtime variables (`PORT`).
3. **Run unit tests**:
   ```bash
   npx tsx --test src/shared/routeEngine.test.ts
   ```
4. **Start full-stack development server** (Express + Vite on port 3000):
   ```bash
   npm run dev
   ```

## Build & Deployment

1. **Type-check and build frontend**:
   ```bash
   npm run lint
   npm run build
   ```
2. **Run production server**:
   ```bash
   NODE_ENV=production npm start
   ```
   The Express server serves API routes (`/api/network`, `/api/route`, `/api/fare`, `/api/stations/*`, `/api/admin/*`) and the compiled `dist/` SPA bundle on port `3000`.
