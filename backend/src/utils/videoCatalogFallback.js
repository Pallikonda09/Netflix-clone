// Verified working public HTTPS MP4 streams (HTTP 206 / range-capable)
// Used automatically when backend/videos/ is empty (e.g., Render deploy without Git video binaries)
const STREAM_SOURCES = {
  tearsOfSteel: 'https://archive.org/download/Tears-of-Steel/tears_of_steel_720p.mp4',
  sintelTrailer: 'https://media.w3.org/2010/05/sintel/trailer_hd.mp4',
  sintelBackup: 'https://download.blender.org/durian/trailer/sintel_trailer-480p.mp4',
  bunnyMovie: 'https://media.w3.org/2010/05/bunny/movie.mp4',
  bunnyTrailer: 'https://media.w3.org/2010/05/bunny/trailer.mp4',
  elephantsDream: 'https://archive.org/download/ElephantsDream/ed_1024_512kb.mp4',
  w3Movie: 'https://media.w3.org/2010/05/video/movie_300.mp4',
  mdnFlower: 'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
  oceans: 'https://vjs.zencdn.net/v/oceans.mp4',
};

export const REMOTE_VIDEO_FALLBACK_MAP = {
  'tears-of-steel.mp4': STREAM_SOURCES.tearsOfSteel,
  'sintel.mp4': STREAM_SOURCES.sintelTrailer,
  'big-buck-bunny.mp4': STREAM_SOURCES.bunnyMovie,
  'elephants-dream.mp4': STREAM_SOURCES.elephantsDream,
  'volkswagen-gti.mp4': STREAM_SOURCES.w3Movie,
  'bullrun-rally.mp4': STREAM_SOURCES.bunnyTrailer,
  'subaru-outback.mp4': STREAM_SOURCES.oceans,
  'for-bigger-blazes.mp4': STREAM_SOURCES.sintelTrailer,
  'for-bigger-escapes.mp4': STREAM_SOURCES.bunnyTrailer,
  'for-bigger-fun.mp4': STREAM_SOURCES.bunnyMovie,
  'for-bigger-joyrides.mp4': STREAM_SOURCES.mdnFlower,
  'for-bigger-meltdowns.mp4': STREAM_SOURCES.sintelBackup,
  'orbit-zero.mp4': STREAM_SOURCES.tearsOfSteel,
  'neon-harbour.mp4': STREAM_SOURCES.elephantsDream,
  'shadow-protocol.mp4': STREAM_SOURCES.sintelTrailer,
  'glass-ocean.mp4': STREAM_SOURCES.oceans,
  'saffron-road.mp4': STREAM_SOURCES.bunnyTrailer,
  'midnight-signal.mp4': STREAM_SOURCES.sintelBackup,
  'paper-planets.mp4': STREAM_SOURCES.bunnyMovie,
  'monsoon-express.mp4': STREAM_SOURCES.w3Movie,
  '9th-gate-part_1.mp4': STREAM_SOURCES.tearsOfSteel,
  '9th_gate_part2.mp4': STREAM_SOURCES.elephantsDream,
  'test-movie.mp4': STREAM_SOURCES.sintelTrailer,
};

const FALLBACK_POOL = [
  STREAM_SOURCES.sintelTrailer,
  STREAM_SOURCES.bunnyMovie,
  STREAM_SOURCES.oceans,
  STREAM_SOURCES.w3Movie,
  STREAM_SOURCES.bunnyTrailer,
  STREAM_SOURCES.sintelBackup,
  STREAM_SOURCES.mdnFlower,
];

export const getFallbackVideoUrl = (fileName = '', seedStr = '') => {
  const cleanName = String(fileName || '')
    .trim()
    .split(/[\\/]/)
    .pop()
    ?.toLowerCase();

  if (cleanName && REMOTE_VIDEO_FALLBACK_MAP[cleanName]) {
    return REMOTE_VIDEO_FALLBACK_MAP[cleanName];
  }

  const hash = String(seedStr || cleanName || 'default')
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  return FALLBACK_POOL[hash % FALLBACK_POOL.length];
};
