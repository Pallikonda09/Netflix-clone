const GTV_SAMPLE = 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample';

// Reliable public HTTPS MP4 streams used when backend/videos/ is empty (e.g., Render deploy without Git video binaries)
export const REMOTE_VIDEO_FALLBACK_MAP = {
  'tears-of-steel.mp4': `${GTV_SAMPLE}/TearsOfSteel.mp4`,
  'sintel.mp4': `${GTV_SAMPLE}/Sintel.mp4`,
  'big-buck-bunny.mp4': `${GTV_SAMPLE}/BigBuckBunny.mp4`,
  'elephants-dream.mp4': `${GTV_SAMPLE}/ElephantsDream.mp4`,
  'volkswagen-gti.mp4': `${GTV_SAMPLE}/VolkswagenGTIReview.mp4`,
  'bullrun-rally.mp4': `${GTV_SAMPLE}/WeAreGoingOnBullrun.mp4`,
  'subaru-outback.mp4': `${GTV_SAMPLE}/SubaruOutbackOnStreetAndDirt.mp4`,
  'for-bigger-blazes.mp4': `${GTV_SAMPLE}/ForBiggerBlazes.mp4`,
  'for-bigger-escapes.mp4': `${GTV_SAMPLE}/ForBiggerEscapes.mp4`,
  'for-bigger-fun.mp4': `${GTV_SAMPLE}/ForBiggerFun.mp4`,
  'for-bigger-joyrides.mp4': `${GTV_SAMPLE}/ForBiggerJoyrides.mp4`,
  'for-bigger-meltdowns.mp4': `${GTV_SAMPLE}/ForBiggerMeltdowns.mp4`,
  'orbit-zero.mp4': `${GTV_SAMPLE}/TearsOfSteel.mp4`,
  'neon-harbour.mp4': `${GTV_SAMPLE}/ElephantsDream.mp4`,
  'shadow-protocol.mp4': `${GTV_SAMPLE}/ForBiggerBlazes.mp4`,
  'glass-ocean.mp4': `${GTV_SAMPLE}/Sintel.mp4`,
  'saffron-road.mp4': `${GTV_SAMPLE}/WeAreGoingOnBullrun.mp4`,
  'midnight-signal.mp4': `${GTV_SAMPLE}/ForBiggerMeltdowns.mp4`,
  'paper-planets.mp4': `${GTV_SAMPLE}/BigBuckBunny.mp4`,
  'monsoon-express.mp4': `${GTV_SAMPLE}/ForBiggerEscapes.mp4`,
  '9th-gate-part_1.mp4': `${GTV_SAMPLE}/TearsOfSteel.mp4`,
  '9th_gate_part2.mp4': `${GTV_SAMPLE}/ElephantsDream.mp4`,
  'test-movie.mp4': `${GTV_SAMPLE}/ForBiggerFun.mp4`,
};

const FALLBACK_POOL = [
  `${GTV_SAMPLE}/TearsOfSteel.mp4`,
  `${GTV_SAMPLE}/Sintel.mp4`,
  `${GTV_SAMPLE}/BigBuckBunny.mp4`,
  `${GTV_SAMPLE}/ElephantsDream.mp4`,
  `${GTV_SAMPLE}/ForBiggerBlazes.mp4`,
  `${GTV_SAMPLE}/ForBiggerEscapes.mp4`,
  `${GTV_SAMPLE}/ForBiggerFun.mp4`,
  `${GTV_SAMPLE}/ForBiggerJoyrides.mp4`,
  `${GTV_SAMPLE}/ForBiggerMeltdowns.mp4`,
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
