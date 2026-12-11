// Maps exact movie/series titles and title keywords to thematic Unsplash cinema imagery,
// plus generates a deterministic, high-contrast SVG cinema poster when offline or unmapped.

const EXACT_TITLE_IMAGES = {
  'tears of steel':
    'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1200&q=85',
  sintel:
    'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=85',
  'big buck bunny':
    'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=85',
  'elephants dream':
    'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1200&q=85',
  'apex velocity':
    'https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?auto=format&fit=crop&w=1200&q=85',
  'continental rally':
    'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=85',
  'wilderness ridge':
    'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=85',
  'inferno line':
    'https://images.unsplash.com/photo-1486915309851-b0cc1f8a0084?auto=format&fit=crop&w=1200&q=85',
  'the great escape plan':
    'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1200&q=85',
  'sunday carnival':
    'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=85',
  '9th gate':
    'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=1200&q=85',
  'ai future: 2045':
    'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=1200&q=85',
  'meadow tales':
    'https://images.unsplash.com/photo-1441974231531-c6227db7b66e?auto=format&fit=crop&w=1200&q=85',
  'redline syndicate':
    'https://images.unsplash.com/photo-1492144534655-ae79c964c9d7?auto=format&fit=crop&w=1200&q=85',
};

const KEYWORD_THEMES = [
  {
    keys: ['space', 'galaxy', 'star', 'interstellar', 'cosmos', 'planet', 'orbit', 'moon', 'mars', 'dune', 'solar'],
    url: 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1200&q=85',
  },
  {
    keys: ['cyber', 'ai', 'future', 'matrix', 'neon', 'robot', 'tech', 'code', 'signal', 'cache', 'hack', 'tron'],
    url: 'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=1200&q=85',
  },
  {
    keys: ['race', 'car', 'speed', 'rally', 'velocity', 'drift', 'f1', 'redline', 'fast', 'highway', 'drive'],
    url: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=85',
  },
  {
    keys: ['fire', 'inferno', 'blaze', 'flame', 'burn', 'volcano', 'ash'],
    url: 'https://images.unsplash.com/photo-1486915309851-b0cc1f8a0084?auto=format&fit=crop&w=1200&q=85',
  },
  {
    keys: ['mountain', 'ridge', 'peak', 'snow', 'winter', 'wilderness', 'frozen', 'ice', 'everest'],
    url: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=85',
  },
  {
    keys: ['ocean', 'sea', 'water', 'deep', 'island', 'wave', 'titanic', 'pirate', 'ship'],
    url: 'https://images.unsplash.com/photo-1505118380757-91f5f5632de0?auto=format&fit=crop&w=1200&q=85',
  },
  {
    keys: ['forest', 'jungle', 'meadow', 'bunny', 'wild', 'woods', 'tree', 'nature', 'earth'],
    url: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=85',
  },
  {
    keys: ['night', 'dark', 'shadow', 'ghost', 'horror', 'static', 'batman', 'joker', 'crime', 'heist', 'murder'],
    url: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1200&q=85',
  },
  {
    keys: ['love', 'heart', 'romance', 'wedding', 'kiss', 'train', 'paris', 'summer'],
    url: 'https://images.unsplash.com/photo-1518199266791-5375a83190b7?auto=format&fit=crop&w=1200&q=85',
  },
  {
    keys: ['carnival', 'party', 'music', 'concert', 'dance', 'festival', 'fun', 'comedy', 'laugh'],
    url: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=85',
  },
  {
    keys: ['escape', 'road', 'trip', 'journey', 'adventure', 'quest', 'dragon', 'king', 'knight'],
    url: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1200&q=85',
  },
  {
    keys: ['war', 'soldier', 'battle', 'steel', 'army', 'mission', 'spy', 'agent', 'wick'],
    url: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1200&q=85',
  },
];

const GENRE_THEMES = {
  'sci-fi': 'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1200&q=85',
  action: 'https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?auto=format&fit=crop&w=1200&q=85',
  thriller: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1200&q=85',
  mystery: 'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=1200&q=85',
  adventure: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=85',
  animation: 'https://images.unsplash.com/photo-1441974231531-c6227db7b66e?auto=format&fit=crop&w=1200&q=85',
  family: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=85',
  comedy: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1200&q=85',
  drama: 'https://images.unsplash.com/photo-1486915309851-b0cc1f8a0084?auto=format&fit=crop&w=1200&q=85',
  horror: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1200&q=85',
  romance: 'https://images.unsplash.com/photo-1518199266791-5375a83190b7?auto=format&fit=crop&w=1200&q=85',
};

const PALETTES = [
  ['#450a0a', '#dc2626', '#18181b'],
  ['#082f49', '#0284c7', '#09090b'],
  ['#1e1b4b', '#7c3aed', '#09090b'],
  ['#064e3b', '#10b981', '#09090b'],
  ['#431407', '#ea580c', '#09090b'],
  ['#3b0764', '#db2777', '#09090b'],
];

function escapeXml(str = '') {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

// Guaranteed custom SVG movie artwork tailored to the title & genre
export function buildGeneratedPosterDataUri(item = {}, variant = 'landscape') {
  const title = (item.title || 'AdiCinemas').trim();
  const genre =
    item.genre || (Array.isArray(item.genres) ? item.genres[0] : '') || 'CINEMA';
  const year = item.releaseYear || '';

  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  }
  const [c1, c2, c3] = PALETTES[hash % PALETTES.length];
  const width = variant === 'poster' ? 600 : 960;
  const height = variant === 'poster' ? 900 : 540;
  const initials = title
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');

  const safeTitle = escapeXml(title.length > 26 ? `${title.slice(0, 24)}…` : title);
  const safeMeta = escapeXml([genre.toUpperCase(), year].filter(Boolean).join(' • '));

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
      <defs>
        <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${c1}" />
          <stop offset="55%" stop-color="${c2}" stop-opacity="0.55" />
          <stop offset="100%" stop-color="${c3}" />
        </linearGradient>
        <radialGradient id="glow" cx="72%" cy="28%" r="60%">
          <stop offset="0%" stop-color="${c2}" stop-opacity="0.55" />
          <stop offset="100%" stop-color="${c3}" stop-opacity="0" />
        </radialGradient>
      </defs>
      <rect width="${width}" height="${height}" fill="url(#bg)" />
      <rect width="${width}" height="${height}" fill="url(#glow)" />
      <circle cx="${width * 0.78}" cy="${height * 0.25}" r="${Math.min(width, height) * 0.28}" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="2" />
      <circle cx="${width * 0.78}" cy="${height * 0.25}" r="${Math.min(width, height) * 0.18}" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1.5" />
      <text x="${width * 0.5}" y="${height * 0.44}" text-anchor="middle" font-family="system-ui,Segoe UI,sans-serif" font-weight="900" font-size="${variant === 'poster' ? 170 : 140}" fill="rgba(255,255,255,0.11)" letter-spacing="8">${escapeXml(initials)}</text>
      <text x="${width * 0.5}" y="${height * 0.52}" text-anchor="middle" font-family="system-ui,Segoe UI,sans-serif" font-weight="900" font-size="${variant === 'poster' ? 42 : 46}" fill="rgba(255,255,255,0.95)">${safeTitle}</text>
      <text x="${width * 0.5}" y="${height * 0.61}" text-anchor="middle" font-family="system-ui,Segoe UI,sans-serif" font-weight="700" font-size="18" fill="rgba(255,255,255,0.65)" letter-spacing="3">${safeMeta}</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

export function getTitleMatchedArtworkUrl(item = {}) {
  const titleLower = (item.title || '').toLowerCase().trim();
  if (EXACT_TITLE_IMAGES[titleLower]) {
    return EXACT_TITLE_IMAGES[titleLower];
  }

  for (const theme of KEYWORD_THEMES) {
    if (theme.keys.some((k) => titleLower.includes(k))) {
      return theme.url;
    }
  }

  const genreRaw = (
    item.genre ||
    (Array.isArray(item.genres) ? item.genres[0] : '') ||
    ''
  )
    .toLowerCase()
    .trim();

  for (const [gKey, url] of Object.entries(GENRE_THEMES)) {
    if (genreRaw.includes(gKey)) return url;
  }

  return '';
}

function isGenericSampleOrPlaceholder(url = '') {
  const lower = String(url).toLowerCase();
  return (
    !lower ||
    lower.includes('placehold.co') ||
    lower.includes('commondatastorage.googleapis.com/gtv-videos-bucket/sample/images')
  );
}

/**
 * Resolves the best artwork URL for a movie or TV series card:
 * 1. Custom uploaded / explicit non-generic image URL (unless fallback requested)
 * 2. Title-matched thematic artwork (based on movie/series name & genre)
 * 3. Deterministic custom SVG poster generated from the title & genre
 */
export function resolveMovieArtwork(item = {}, apiUrl = '', variant = 'landscape', preferFallback = false) {
  const rawImg =
    variant === 'poster'
      ? item.posterUrl || item.thumbnailUrl || item.bannerUrl
      : item.thumbnailUrl || item.bannerUrl || item.posterUrl;

  if (!preferFallback && rawImg && !isGenericSampleOrPlaceholder(rawImg)) {
    return /^https?:\/\//i.test(rawImg) ? rawImg : `${apiUrl}${rawImg}`;
  }

  const matched = getTitleMatchedArtworkUrl(item);
  if (!preferFallback && matched) {
    return matched;
  }

  // If network/external image failed, fall back to guaranteed title SVG poster
  if (preferFallback && matched && rawImg && rawImg !== matched && !isGenericSampleOrPlaceholder(rawImg)) {
    return matched;
  }

  return buildGeneratedPosterDataUri(item, variant);
}
