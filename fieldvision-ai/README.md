# FieldVision AI

AI-powered multilingual satellite and crop-photo monitoring platform designed for farmers across India.

## Features

1. **Strict Multilingual Support (22 Scheduled Indian Languages + English)**
   - Telugu (`te`) is the default language with a 100% complete built-in dictionary enforced by TypeScript.
   - English + all 22 scheduled Indian languages are supported: Telugu, Hindi, Tamil, Kannada, Malayalam, Bengali, Marathi, Gujarati, Punjabi, Odia, Assamese, Urdu, Sanskrit, Kashmiri, Konkani, Manipuri, Nepali, Bodo, Dogri, Santali, Sindhi, and Maithili.
   - Dynamic UI translations are served through `/api/translate-ui` with server-side and client-side caching, retry controls, and a built-in **Language Consistency Check** audit panel on the Language Selection screen.
   - Crop photo analysis reports track the language they were generated in and include a **Translate This Report** button when switching languages.

2. **Multilingual AI Voice Assistant**
   - Supports browser speech recognition (Web Speech API) where available, with audio recording + server-side transcription fallback for languages with limited browser STT.
   - Speaks responses aloud with play, pause, resume, replay, and stop controls.
   - Supports voice navigation across screens (Dashboard, Satellite Map, Crop Photo, Combined Analysis, Recommendations, Farmer Profile, Language).

3. **Farmer Profile (On-Device)**
   - Store farmer name, optional photo, state, district, village, mobile number (masked on the Home screen and never sent in AI prompts), land area in acres, main crops, and preferred language.

4. **GPS Location Access with Explicit Consent**
   - Clear consent modal explaining why location is needed before calling browser geolocation.
   - Resolves village, district, and state through `/api/reverse-geocode`.
   - Full manual selection fallback (enter village/district/coordinates or click directly on the satellite map).

5. **Interactive Satellite Map + Sentinel-2 Integration**
   - Interactive Leaflet satellite map using Esri World Imagery aerial tiles.
   - Backend route `POST /api/satellite/sentinel2` queries real public **Element84 Earth Search STAC API** (`sentinel-2-l2a`) for actual acquisition dates, cloud cover %, sun elevation, and thumbnails around the selected field coordinates.
   - Optional Google Earth Engine (`GEE_*`) and Sentinel Hub (`SENTINEL_HUB_*`) server environment variables are supported for full live pixel-level NDVI raster tiles.
   - When live pixel NDVI credentials are not configured, sample NDVI grid overlays are clearly labeled as **DEMO DATA**.

6. **Farmer Crop Photo + Satellite Map Integration**
   - Uploaded/captured JPG/JPEG/PNG crop photos are linked to the farmer's selected GPS/manual field coordinates.
   - Every photo renders as a clickable thumbnail observation marker directly over the satellite map — clearly labeled as a **Farmer-Uploaded Ground Observation (Not Satellite Imagery)**.
   - Clicking any marker opens a modal showing the original uploaded photo, analysis details, upload date, coordinates, combined NDVI context, voice playback, and link to treatment guidance.

7. **AI Crop Photo Analysis & Grounded Treatment Guidance**
   - Server-side Gemini analysis checks photo clarity, identifies likely crop, separates confirmed visible cues from uncertain possibilities, and never claims a confirmed disease diagnosis.
   - On-demand **What Should I Do Next?** section fetches IPM-first and India CIB&RC/ICAR/KVK-grounded safety guidance using Google Search grounding when available.

## Environment Variables (`.env.example`)

- `GEMINI_API_KEY` — Required for crop photo analysis, voice assistant, translation, audio transcription, TTS, and treatment guidance.
- `APP_URL` — Hosting URL.
- `GEE_PROJECT_ID`, `GEE_SERVICE_ACCOUNT_EMAIL`, `GEE_PRIVATE_KEY` — Optional Google Earth Engine credentials for live Sentinel-2 NDVI raster layers.
- `SENTINEL_HUB_CLIENT_ID`, `SENTINEL_HUB_CLIENT_SECRET`, `SENTINEL_HUB_INSTANCE_ID` — Optional Sentinel Hub / Copernicus Data Space credentials.
- `OPEN_STAC_ENABLED` — Defaults to `"true"` to enable public Sentinel-2 L2A STAC scene metadata lookup.

## Scripts & Verification

```bash
# Start full-stack dev server (Express + Vite middleware on port 3000)
npm run dev

# Build production frontend bundle
npm run build

# Run TypeScript check
npm run lint

# Run language dictionary parity verification
node scripts/verify-languages.mjs
```

## Deployment

1. Configure `GEMINI_API_KEY` (and optional satellite provider variables) in your hosting environment secrets.
2. Run `npm run build`.
3. Start the production server with `NODE_ENV=production node server.ts` (listens on `PORT`, defaulting to `3000`).
