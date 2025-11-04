# DiveGuide — Molasses Reef (MVP)

This is a self-contained, static web app to plan and share dive routes for Molasses Reef using your provided image overlay. No backend required.

Open `index.html` in a browser. Create waypoints, photo pins, add details, save locally, and export a shareable viewer HTML for customers.

## Features
- Image overlay editor (Leaflet + CRS.Simple)
- Waypoints with ordering and draggable positions
- Photo and POI markers with captions and optional depth/notes
- Local persistence (localStorage)
- Export/Import route JSON
- Generate shareable, read-only Viewer HTML (embeds your route + images)
- Print-friendly briefing sheet (use the browser Print dialog)
- Progressive Web App basics (service worker caches app + reef image)

## Quick Start
1. Open `index.html` in your browser.
2. Set your guide name and Save Profile.
3. Enter route details (title, description, etc.).
4. Use the toolbar:
   - 🖱️ Select/Move
   - 🔵 Add Waypoint (click map to add)
   - 📷 Add Photo Pin
   - ⚠️ Add POI/Hazard
   - 🗑️ Delete (click item to remove)
5. Click items to edit details in the side panel. Upload images for photo pins.
6. Save the route (stored in localStorage), or Export JSON.
7. Share: click “Share: Viewer HTML” to download a stand‑alone HTML for customers.
8. For a briefing printout, use “Export Briefing (Print)” then save as PDF.

## Notes
- The viewer HTML embeds the reef image and your pin photos, so it works offline once opened.
- Distances/bearings are manual fields (no GPS underwater). Use them as briefing aids.
- To load previously saved routes, use the dropdown + Load button.
- To run as a PWA offline, open `index.html` via a local server (Chrome blocks SW on file://). Any simple server works, e.g. `python -m http.server`.

## Files
- `index.html` — App UI
- `styles.css` — Styling
- `app.js` — Editor logic
- `service-worker.js` — Offline cache
- `manifest.json` — PWA manifest
- `molassesReef.JPG` — Reef base image overlay
- `vercel.json` — Vercel static deploy config (headers + caching)

## Safety
This tool supports pre‑dive orientation. It does not replace training, procedures, situational awareness, or proper supervision. Share exact locations judiciously to protect sensitive sites.

## Deploy on Vercel

Two easy ways to deploy under your Vercel account (`vercel.com/gregkormendi0101`). The repo already includes `vercel.json` with sensible caching headers (long cache for static assets, `no-cache` for the service worker so updates propagate).

### Option A — GitHub + Vercel Dashboard
1. Create a new GitHub repository and push this project to it.
2. In Vercel, click “New Project” → “Import Git Repository”.
3. Framework Preset: “Other”. Build Command: leave empty. Output Directory: `.` (root).
4. Root Directory: select the repo root (contains `index.html`).
5. Deploy. Your site will be live at a `*.vercel.app` URL.

### Option B — Vercel CLI (local deploy)
1. Install CLI: `npm i -g vercel` (or `pnpm add -g vercel`).
2. From the project root, run:
   - `vercel` (answer prompts: scope `gregkormendi0101`, create new project, accept defaults)
   - `vercel --prod` to promote to production.

Notes:
- For PWA offline usage, open the deployed site once online so the service worker can cache assets. On updates, the new service worker will take over on the next reload. If you ship changes to cached assets, consider bumping `CACHE_NAME` in `service-worker.js`.
- Leaflet is loaded from a CDN; it’s cached after first use by the service worker.
