const DRIVE_SCOPES = 'https://www.googleapis.com/auth/drive.readonly';

/**
 * Extract a Google Drive File ID from a sharing URL or return the ID directly.
 */
export function extractDriveFileId(input) {
  if (!input) return null;
  const trimmed = input.trim();

  // Matches /file/d/FILE_ID/ or /d/FILE_ID
  const dMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
  if (dMatch) return dMatch[1];

  // Matches ?id=FILE_ID or &id=FILE_ID
  const idMatch = trimmed.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (idMatch) return idMatch[1];

  // Raw file ID
  if (/^[a-zA-Z0-9_-]{15,}$/.test(trimmed)) return trimmed;

  return null;
}

/**
 * Build a streamable URL for a Google Drive file via our Express proxy.
 */
export function buildDriveStreamUrl(fileId, accessToken = null) {
  const base = `/api/drive/stream/${encodeURIComponent(fileId)}`;
  return accessToken ? `${base}?token=${encodeURIComponent(accessToken)}` : base;
}

/**
 * Build a subtitle/text fetch URL for a Google Drive file.
 */
export function buildDriveTextUrl(fileId, accessToken = null) {
  const base = `/api/drive/text/${encodeURIComponent(fileId)}`;
  return accessToken ? `${base}?token=${encodeURIComponent(accessToken)}` : base;
}

/**
 * Trigger Google Identity Services OAuth2 popup to get a Drive readonly access token.
 */
export function requestDriveAccessToken(clientId) {
  return new Promise((resolve, reject) => {
    if (!window.google || !window.google.accounts || !window.google.accounts.oauth2) {
      reject(new Error('Google Identity Services script has not loaded yet. Please check your internet connection and reload.'));
      return;
    }

    if (!clientId || !clientId.trim()) {
      reject(new Error('Please enter your Google OAuth Client ID first.'));
      return;
    }

    const tokenClient = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: DRIVE_SCOPES,
      callback: (response) => {
        if (response.error) {
          reject(new Error(response.error_description || response.error));
        } else {
          resolve({
            accessToken: response.access_token,
            expiresIn: response.expires_in,
          });
        }
      },
      error_callback: (err) => {
        reject(new Error(err?.message || 'Google sign-in popup was closed or blocked.'));
      },
    });

    tokenClient.requestAccessToken({ prompt: 'consent' });
  });
}

/**
 * Fetch user profile info from Google Drive About endpoint.
 */
export async function fetchDriveUser(accessToken) {
  const res = await fetch('https://www.googleapis.com/drive/v3/about?fields=user(displayName,emailAddress,photoLink)', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) throw new Error('Failed to fetch Google Drive account info');
  const data = await res.json();
  return data.user;
}

/**
 * List videos, folders, subtitles, and audio files from Google Drive.
 */
export async function listDriveMedia(accessToken, { folderId = 'root', query = '' } = {}) {
  const qParts = ['trashed = false'];

  if (query.trim()) {
    const escaped = query.trim().replace(/'/g, "\\'");
    qParts.push(`name contains '${escaped}'`);
  } else if (folderId) {
    qParts.push(`'${folderId}' in parents`);
  }

  const fields = 'files(id,name,mimeType,size,modifiedTime,thumbnailLink,videoMediaMetadata,parents)';
  const url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(qParts.join(' and '))}&fields=${encodeURIComponent(fields)}&pageSize=100&orderBy=folder,name`;

  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err?.error?.message || `Google Drive API error (${res.status})`);
  }

  const data = await res.json();
  const files = data.files || [];

  const folders = files.filter((f) => f.mimeType === 'application/vnd.google-apps.folder');
  const videos = files.filter((f) => f.mimeType.startsWith('video/'));
  const subtitles = files.filter((f) => /\.(vtt|srt)$/i.test(f.name));
  const audios = files.filter(
    (f) => f.mimeType.startsWith('audio/') || /\.(mp3|m4a|aac|wav|ogg|opus)$/i.test(f.name)
  );

  return { folders, videos, subtitles, audios, allFiles: files };
}

/**
 * Format bytes into human-readable file size.
 */
export function formatBytes(bytes) {
  if (!bytes) return '';
  const num = Number(bytes);
  if (Number.isNaN(num)) return '';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let val = num;
  while (val >= 1024 && i < units.length - 1) {
    val /= 1024;
    i++;
  }
  return `${val.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
