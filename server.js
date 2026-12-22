const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Readable } = require('stream');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

/**
 * Helper to forward a fetch Response stream to Express res with Range/206 support.
 */
function pipeFetchResponse(upstream, res) {
  const status = upstream.status;
  const forwardHeaders = [
    'content-type',
    'content-length',
    'content-range',
    'accept-ranges',
    'cache-control',
  ];

  forwardHeaders.forEach((h) => {
    const val = upstream.headers.get(h);
    if (val) res.setHeader(h, val);
  });

  if (!upstream.headers.get('accept-ranges')) {
    res.setHeader('Accept-Ranges', 'bytes');
  }

  res.status(status);
  if (upstream.body) {
    Readable.fromWeb(upstream.body).pipe(res);
  } else {
    res.end();
  }
}

/**
 * Fetch a public Google Drive file, handling Google's large-file virus scan confirmation page.
 */
async function fetchPublicDriveFile(fileId, rangeHeader) {
  const headers = {
    'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
  };
  if (rangeHeader) headers['Range'] = rangeHeader;

  const initialUrl = `https://drive.google.com/uc?export=download&id=${encodeURIComponent(fileId)}`;
  let response = await fetch(initialUrl, { headers, redirect: 'follow' });

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('text/html')) {
    const html = await response.text();
    const confirmMatch = html.match(/name="confirm"\s+value="([^"]+)"/) || html.match(/confirm=([0-9A-Za-z_-]+)/);
    const uuidMatch = html.match(/name="uuid"\s+value="([^"]+)"/);

    const confirm = confirmMatch ? confirmMatch[1] : 't';
    let downloadUrl = `https://drive.usercontent.google.com/download?id=${encodeURIComponent(fileId)}&export=download&confirm=${encodeURIComponent(confirm)}`;
    if (uuidMatch) {
      downloadUrl += `&uuid=${encodeURIComponent(uuidMatch[1])}`;
    }

    response = await fetch(downloadUrl, { headers, redirect: 'follow' });
  }

  return response;
}

/**
 * Stream video or audio file from Google Drive.
 * Supports:
 * - Authenticated Drive API v3 via ?token=ACCESS_TOKEN or Authorization header
 * - Publicly shared Drive files via fileId
 */
app.get('/api/drive/stream/:fileId', async (req, res) => {
  const { fileId } = req.params;
  const authHeader = req.headers.authorization;
  const token = req.query.token || (authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null);
  const rangeHeader = req.headers.range;

  try {
    let upstream;
    if (token) {
      const headers = {
        Authorization: `Bearer ${token}`,
      };
      if (rangeHeader) headers['Range'] = rangeHeader;

      upstream = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
        { headers }
      );
    } else {
      upstream = await fetchPublicDriveFile(fileId, rangeHeader);
    }

    if (!upstream.ok && upstream.status !== 206) {
      const errText = await upstream.text().catch(() => '');
      return res.status(upstream.status).json({
        error: `Google Drive returned ${upstream.status}`,
        details: errText.slice(0, 300),
      });
    }

    const ct = upstream.headers.get('content-type') || '';
    if (ct.includes('text/html')) {
      return res.status(403).json({
        error: 'Unable to stream file. Make sure the Google Drive file is shared as "Anyone with the link" or sign in with Google Drive.',
      });
    }

    pipeFetchResponse(upstream, res);
  } catch (err) {
    console.error('Drive stream error:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Failed to stream file from Google Drive', details: err.message });
    }
  }
});

/**
 * Fetch subtitle (.srt / .vtt) or text content from Google Drive.
 */
app.get('/api/drive/text/:fileId', async (req, res) => {
  const { fileId } = req.params;
  const token = req.query.token;

  try {
    let upstream;
    if (token) {
      upstream = await fetch(
        `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
    } else {
      upstream = await fetchPublicDriveFile(fileId);
    }

    if (!upstream.ok) {
      return res.status(upstream.status).json({ error: `Failed to load subtitle (${upstream.status})` });
    }

    const text = await upstream.text();
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.send(text);
  } catch (err) {
    res.status(500).json({ error: 'Failed to fetch text from Google Drive', details: err.message });
  }
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'drive-cinema' });
});

// --- Cross-Device Watch History Persistence ---
const DATA_DIR = path.join(__dirname, 'data');
const HISTORY_FILE = path.join(DATA_DIR, 'history.json');

function readHistory() {
  try {
    if (!fs.existsSync(HISTORY_FILE)) return [];
    const raw = fs.readFileSync(HISTORY_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.error('Failed to read history:', err);
    return [];
  }
}

function writeHistory(items) {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(items, null, 2), 'utf8');
}

app.get('/api/history', (_req, res) => {
  const items = readHistory().sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  res.json({ items });
});

app.post('/api/history', (req, res) => {
  const item = req.body;
  if (!item || !item.id || !item.src) {
    return res.status(400).json({ error: 'Invalid history item' });
  }

  const items = readHistory();
  const idx = items.findIndex((x) => x.id === item.id);
  const entry = {
    id: item.id,
    title: item.title || 'Untitled Video',
    subtitle: item.subtitle || '',
    sourceType: item.sourceType || 'drive',
    src: item.src,
    currentTime: Number(item.currentTime) || 0,
    duration: Number(item.duration) || 0,
    updatedAt: Date.now(),
  };

  if (idx >= 0) {
    items[idx] = { ...items[idx], ...entry };
  } else {
    items.unshift(entry);
  }

  // Keep latest 50 items
  const trimmed = items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 50);
  writeHistory(trimmed);
  res.json({ items: trimmed });
});

app.delete('/api/history/:id', (req, res) => {
  const targetId = decodeURIComponent(req.params.id);
  const items = readHistory().filter((x) => x.id !== targetId);
  writeHistory(items);
  res.json({ items });
});

app.delete('/api/history', (_req, res) => {
  writeHistory([]);
  res.json({ items: [] });
});

// Serve built frontend in production
const distPath = path.join(__dirname, 'dist');
if (fs.existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(PORT, '0.0.0.0', () => {
  console.log(`DriveCinema server running at http://localhost:${PORT}`);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        console.log(`Mobile / LAN URL: http://${net.address}:${PORT}`);
      }
    }
  }
});
