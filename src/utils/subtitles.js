/**
 * Parse timestamp strings like "00:01:23,456" or "01:23.456" into seconds.
 */
function parseTimestamp(ts) {
  const clean = ts.trim().replace(',', '.');
  const parts = clean.split(':').map(Number);
  if (parts.length === 3) {
    return parts[0] * 3600 + parts[1] * 60 + parts[2];
  }
  if (parts.length === 2) {
    return parts[0] * 60 + parts[1];
  }
  return Number(clean) || 0;
}

/**
 * Parse .srt or .vtt text into an array of { id, start, end, text } cues.
 */
export function parseSubtitles(rawText) {
  if (!rawText) return [];
  const text = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').trim();
  const lines = text.split('\n');
  const cues = [];
  let i = 0;

  // Skip WEBVTT header if present
  if (lines[0] && lines[0].startsWith('WEBVTT')) {
    i = 1;
    while (i < lines.length && lines[i].trim() !== '') i++;
  }

  while (i < lines.length) {
    while (i < lines.length && lines[i].trim() === '') i++;
    if (i >= lines.length) break;

    // Optional cue index line
    if (/^\d+$/.test(lines[i].trim()) && lines[i + 1] && lines[i + 1].includes('-->')) {
      i++;
    }

    if (lines[i] && lines[i].includes('-->')) {
      const [startStr, endPart] = lines[i].split('-->');
      const endStr = (endPart || '').trim().split(/\s+/)[0];
      const start = parseTimestamp(startStr);
      const end = parseTimestamp(endStr);
      i++;

      const textLines = [];
      while (i < lines.length && lines[i].trim() !== '') {
        // Strip basic HTML tags except line breaks
        textLines.push(lines[i].replace(/<[^>]+>/g, ''));
        i++;
      }

      if (textLines.length > 0 && !Number.isNaN(start) && !Number.isNaN(end)) {
        cues.push({
          id: `${cues.length}-${start}`,
          start,
          end,
          text: textLines.join('\n'),
        });
      }
    } else {
      i++;
    }
  }

  return cues;
}

/**
 * Return the active subtitle cue text for the current playback time.
 */
export function getActiveCue(cues, currentTime) {
  if (!cues || cues.length === 0) return null;
  for (let i = 0; i < cues.length; i++) {
    if (currentTime >= cues[i].start && currentTime <= cues[i].end) {
      return cues[i];
    }
  }
  return null;
}
