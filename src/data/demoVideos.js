export const DEMO_VIDEOS = [
  {
    id: 'demo-bbb',
    title: 'Big Buck Bunny Trailer (Demo)',
    subtitle: 'Sample Multi-Audio & Multi-Subtitle Stream',
    sourceType: 'demo',
    durationLabel: '00:33',
    qualityOptions: [
      {
        label: 'HD Stream',
        src: 'https://media.w3.org/2010/05/bunny/trailer.mp4',
      },
      {
        label: '144p (Data Saver)',
        src: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
      },
    ],
    src: 'https://media.w3.org/2010/05/bunny/trailer.mp4',
    audioTracks: [
      { id: 'orig', label: 'Original Audio (English)', lang: 'en', type: 'native' },
      {
        id: 'alt-music',
        label: 'Ambient Score (Alternate Track)',
        lang: 'und',
        type: 'external-synth',
        description: 'Demonstrates synchronized alternate audio switching',
      },
    ],
    subtitles: [
      {
        id: 'en',
        label: 'English',
        lang: 'en',
        raw: `WEBVTT

00:00:00.500 --> 00:00:04.500
Welcome to DriveCinema — Google Drive Video Player.

00:00:05.000 --> 00:00:10.000
You can switch subtitles, audio tracks, and videos anytime.

00:00:10.500 --> 00:00:16.000
Connect your Google Drive or paste any public Drive link to stream.`,
      },
      {
        id: 'es',
        label: 'Español (Spanish)',
        lang: 'es',
        raw: `WEBVTT

00:00:00.500 --> 00:00:04.500
Bienvenido a DriveCinema — Reproductor de Google Drive.

00:00:05.000 --> 00:00:10.000
Puedes cambiar subtítulos, pistas de audio y videos en cualquier momento.

00:00:10.500 --> 00:00:16.000
Conecta tu Google Drive o pega cualquier enlace público para reproducir.`,
      },
      {
        id: 'hi',
        label: 'हिन्दी (Hindi)',
        lang: 'hi',
        raw: `WEBVTT

00:00:00.500 --> 00:00:04.500
DriveCinema में आपका स्वागत है — गूगल ड्राइव वीडियो प्लेयर।

00:00:05.000 --> 00:00:10.000
आप कभी भी सबटाइटल, ऑडियो ट्रैक और वीडियो बदल सकते हैं।

00:00:10.500 --> 00:00:16.000
स्ट्रीम करने के लिए अपना Google Drive कनेक्ट करें या लिंक पेस्ट करें।`,
      },
    ],
  },
  {
    id: 'demo-sintel',
    title: 'Sintel Trailer (Demo)',
    subtitle: 'Blender Open Movie',
    sourceType: 'demo',
    durationLabel: '00:52',
    src: 'https://media.w3.org/2010/05/sintel/trailer.mp4',
    qualityOptions: [
      {
        label: 'HD Stream',
        src: 'https://media.w3.org/2010/05/sintel/trailer.mp4',
      },
    ],
    audioTracks: [
      { id: 'orig', label: 'Original Audio', lang: 'en', type: 'native' },
    ],
    subtitles: [
      {
        id: 'en',
        label: 'English',
        lang: 'en',
        raw: `WEBVTT

00:00:01.000 --> 00:00:06.000
Sintel — Switched via the Video Change playlist!

00:00:06.500 --> 00:00:12.000
Use the CC menu to toggle or upload .srt / .vtt subtitles.`,
      },
    ],
  },
  {
    id: 'demo-flower',
    title: 'Blooming Flower (Demo)',
    subtitle: 'CC0 Sample Clip',
    sourceType: 'demo',
    durationLabel: '00:05',
    src: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
    qualityOptions: [
      {
        label: 'Standard',
        src: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
      },
    ],
    audioTracks: [
      { id: 'orig', label: 'Original Audio', lang: 'en', type: 'native' },
    ],
    subtitles: [
      {
        id: 'en',
        label: 'English',
        lang: 'en',
        raw: `WEBVTT

00:00:00.200 --> 00:00:05.000
Blooming Flower — Press F for Fullscreen or C for Subtitles.`,
      },
    ],
  },
];
