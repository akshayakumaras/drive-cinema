# DriveCinema — Google Drive Video Player

An OTT-style web video player for streaming videos from **Google Drive** with **audio track switching**, **subtitles (CC)**, **video/playlist switching**, **144p Data Saver**, **mobile PWA support**, and **cross-device watch history**.

## Features

- **Google Drive Integration**
  - **Paste Drive Link**: Stream any video shared as *"Anyone with the link"* with HTTP `Range` seeking support.
  - **Sign in with Google Drive (OAuth 2.0)**: Browse folders, search Drive, and automatically attach matching subtitles and audio tracks from the same folder.
- **Audio Track Switching**
  - Switch between embedded native audio tracks, companion audio files from Google Drive (`.mp3`, `.m4a`, `.aac`, `.wav`), or local audio uploads with automatic playback sync.
- **Subtitles / CC**
  - Supports `.srt` and `.vtt` subtitles (auto-discovered from Drive, picked from Drive, or uploaded locally).
  - Toggle on/off, switch languages, and resize subtitle text (`sm` / `md` / `lg`).
- **Video & Quality Switching**
  - Switch videos via the **Videos** playlist tab, **Switch Video** popover, or **Previous / Next** controls.
  - **144p (Data Saver)** mode reduces pre-buffering on mobile data and auto-switches if a `*_144p.mp4` file exists in the same Drive folder.
- **Cross-Device Watch History**
  - Server-synced watch history (`data/history.json`) lets you play, resume from your last position, and delete individual items or clear all history across desktop and mobile.
- **Mobile OTT / PWA Ready**
  - Installable to iPhone/Android Home Screen via `manifest.json` with touch controls and iOS Safari fullscreen support.

---

## Quick Start

### Prerequisites
- [Node.js](https://nodejs.org/) v18+

### Install & Run

```bash
npm install
npm run build
npm start
```

Open **`http://localhost:3000`** in your browser (or use the printed `Mobile / LAN URL` on your phone over the same Wi-Fi).

### Development Mode

Run backend and frontend with hot reload in two terminals:

```bash
# Terminal 1 (Express proxy & history API on port 3000)
npm run server

# Terminal 2 (Vite dev server on port 5173)
npm run dev
```

---

## Google Drive OAuth Setup (Optional)

To sign in and browse private Drive folders:
1. Open [Google Cloud Console](https://console.cloud.google.com/) and enable the **Google Drive API**.
2. Go to **Credentials → Create Credentials → OAuth client ID** (Web application).
3. Add your app URL under **Authorized JavaScript origins** (e.g. `http://localhost:3000` or `https://your-app.onrender.com`).
4. Under **OAuth consent screen → Audience**, add your Google email as a **Test user** (or publish the app).
5. Click **Connect Google Drive** in the app and paste your Client ID.

---

## Deploying Online (Render / Railway)

- **Build Command**: `npm install && npm run build`
- **Start Command**: `npm start`
- Add your deployed `https://...` URL to **Authorized JavaScript origins** in Google Cloud Console for Google Sign-In to work on mobile and desktop.

---

## Keyboard Shortcuts

| Key | Action |
| --- | --- |
| `Space` / `K` | Play / Pause |
| `F` | Fullscreen |
| `M` | Mute / Unmute |
| `C` | Toggle Subtitles |
| `←` / `→` | Seek -10s / +10s |
| `↑` / `↓` | Volume Up / Down |
