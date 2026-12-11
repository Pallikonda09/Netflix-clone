import Movie from '../models/Movie.js';
import Series from '../models/Series.js';
import Progress from '../models/Progress.js';
import Watchlist from '../models/Watchlist.js';
import RecommendationFeedback from '../models/RecommendationFeedback.js';

export const MATURITY_ORDER = ['G', 'PG', 'PG-13', 'R', 'NC-17'];

export const MOOD_GENRE_MAP = {
  scary: ['Horror', 'Thriller', 'Mystery'],
  horror: ['Horror', 'Thriller'],
  intense: ['Thriller', 'Action', 'Crime', 'Sci-Fi'],
  thriller: ['Thriller', 'Mystery', 'Crime'],
  space: ['Sci-Fi', 'Adventure'],
  'sci-fi': ['Sci-Fi', 'Action', 'Adventure'],
  futuristic: ['Sci-Fi', 'Thriller'],
  mind: ['Sci-Fi', 'Mystery', 'Thriller'],
  funny: ['Comedy', 'Family', 'Animation'],
  comedy: ['Comedy', 'Romance'],
  happy: ['Comedy', 'Family', 'Adventure', 'Animation'],
  sad: ['Drama', 'Romance'],
  emotional: ['Drama', 'Romance', 'Biography'],
  action: ['Action', 'Adventure', 'Thriller'],
  adventure: ['Adventure', 'Action', 'Fantasy', 'Sci-Fi'],
  family: ['Family', 'Animation', 'Comedy', 'Adventure'],
  kids: ['Family', 'Animation', 'Comedy'],
  cozy: ['Family', 'Animation', 'Comedy', 'Drama'],
  dark: ['Thriller', 'Mystery', 'Crime', 'Horror'],
};

const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const recommendationCache = new Map();

export const getCachedRecommendation = (key) => {
  const entry = recommendationCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    recommendationCache.delete(key);
    return null;
  }
  return entry.value;
};

export const setCachedRecommendation = (key, value) => {
  if (recommendationCache.size > 500) {
    const oldestKey = recommendationCache.keys().next().value;
    if (oldestKey) recommendationCache.delete(oldestKey);
  }
  recommendationCache.set(key, { value, expiresAt: Date.now() + CACHE_TTL_MS });
};

export const invalidateProfileRecommendationCache = (profileId) => {
  if (!profileId) return;
  const prefix = `${profileId.toString()}:`;
  for (const key of recommendationCache.keys()) {
    if (key.startsWith(prefix)) {
      recommendationCache.delete(key);
    }
  }
};

export const isAllowedForProfile = (rating, profile) => {
  if (!profile || !rating) return true;
  const maxAllowedIndex = profile.isKidsProfile
    ? MATURITY_ORDER.indexOf('PG')
    : MATURITY_ORDER.indexOf(profile.maturityLevel || 'NC-17');
  const idx = MATURITY_ORDER.indexOf(rating);
  return idx === -1 || idx <= maxAllowedIndex;
};

const addWeight = (map, rawKey, delta) => {
  if (!rawKey) return;
  const key = String(rawKey).toLowerCase().trim();
  if (!key) return;
  map.set(key, (map.get(key) || 0) + delta);
};

// Load normalized Movies + TV Series filtered by profile maturity level with platform popularity counts
export const getNormalizedCatalog = async (profile) => {
  const [movies, seriesList, progressAgg, watchlistAgg] = await Promise.all([
    Movie.find({ isPublished: { $ne: false } }).lean(),
    Series.find({ isPublished: { $ne: false } }).lean(),
    Progress.aggregate([{ $group: { _id: '$videoId', count: { $sum: 1 } } }]),
    Watchlist.aggregate([{ $group: { _id: '$itemId', count: { $sum: 1 } } }]),
  ]);

  const popularityMap = new Map();
  for (const row of progressAgg) {
    if (row._id) popularityMap.set(row._id.toString(), (popularityMap.get(row._id.toString()) || 0) + row.count);
  }
  for (const row of watchlistAgg) {
    if (row._id) popularityMap.set(row._id.toString(), (popularityMap.get(row._id.toString()) || 0) + row.count * 1.5);
  }

  const normalizedMovies = movies
    .filter((m) => isAllowedForProfile(m.maturityRating, profile))
    .map((m) => {
      const idStr = m._id.toString();
      return {
        ...m,
        catalogKey: `movie:${idStr}`,
        contentType: 'movie',
        genreList: m.genre ? [m.genre] : [],
        castList: Array.isArray(m.cast) ? m.cast : [],
        language: m.language || 'English',
        computedPopularity: (Number(m.popularityScore) || 0) + (popularityMap.get(idStr) || 0),
      };
    });

  const normalizedSeries = seriesList
    .filter((s) => isAllowedForProfile(s.maturityRating, profile))
    .map((s) => {
      const idStr = s._id.toString();
      return {
        ...s,
        catalogKey: `series:${idStr}`,
        contentType: 'series',
        genre: (s.genres || []).slice(0, 2).join(' • ') || 'TV Series',
        genreList: s.genres || [],
        castList: Array.isArray(s.cast) ? s.cast : [],
        language: s.language || 'English',
        thumbnailUrl: s.bannerUrl || s.posterUrl || '',
        computedPopularity: popularityMap.get(idStr) || 0,
      };
    });

  // Deduplicate by catalogKey
  const seen = new Set();
  const combined = [];
  for (const item of [...normalizedMovies, ...normalizedSeries]) {
    if (seen.has(item.catalogKey)) continue;
    seen.add(item.catalogKey);
    combined.push(item);
  }
  return combined;
};

// Analyze profile's watchlist, preferred genres, cast preferences, language, history, and feedback
export const buildProfileTasteContext = async (profile) => {
  const profileId = profile?._id;
  if (!profileId) {
    return {
      watchedKeys: new Set(),
      notInterestedKeys: new Set(),
      likedKeys: new Set(),
      watchlistKeys: new Set(),
      recentTitles: [],
      likedTitles: [],
      genreWeights: new Map(),
      castWeights: new Map(),
      preferredLanguage: 'English',
      feedbackById: new Map(),
    };
  }

  const [history, watchlistDocs, feedbackDocs] = await Promise.all([
    Progress.find({ profileId }).sort({ lastPlayedAt: -1 }).limit(30).lean(),
    Watchlist.find({ profileId }).sort({ createdAt: -1 }).limit(30).lean(),
    RecommendationFeedback.find({ profileId }).lean(),
  ]);

  const movieIds = new Set();
  const seriesIds = new Set();

  for (const h of history) {
    if (h.contentType === 'episode' && h.seriesId) seriesIds.add(h.seriesId);
    else if (h.videoId) movieIds.add(h.videoId);
  }
  for (const w of watchlistDocs) {
    if (w.contentType === 'series') seriesIds.add(w.itemId);
    else movieIds.add(w.itemId);
  }
  for (const f of feedbackDocs) {
    if (f.contentType === 'series') seriesIds.add(f.itemId);
    else movieIds.add(f.itemId);
  }

  const [movieDocs, seriesDocs] = await Promise.all([
    movieIds.size ? Movie.find({ _id: { $in: [...movieIds] } }).lean() : [],
    seriesIds.size ? Series.find({ _id: { $in: [...seriesIds] } }).lean() : [],
  ]);

  const movieMap = new Map(movieDocs.map((m) => [m._id.toString(), m]));
  const seriesMap = new Map(seriesDocs.map((s) => [s._id.toString(), s]));

  const watchedKeys = new Set();
  const notInterestedKeys = new Set();
  const likedKeys = new Set();
  const watchlistKeys = new Set();
  const recentTitles = [];
  const likedTitles = [];
  const genreWeights = new Map();
  const castWeights = new Map();
  const feedbackById = new Map();

  // Seed explicit profile genre preferences
  for (const prefGenre of profile.genrePreferences || []) {
    addWeight(genreWeights, prefGenre, 2.0);
  }

  const getItemDoc = (type, id) => {
    const idStr = id?.toString();
    if (!idStr) return null;
    if (type === 'series' || type === 'episode') {
      const s = seriesMap.get(idStr);
      return s ? { ...s, _key: `series:${idStr}`, _genres: s.genres || [], _cast: s.cast || [] } : null;
    }
    const m = movieMap.get(idStr);
    return m
      ? { ...m, _key: `movie:${idStr}`, _genres: m.genre ? [m.genre] : [], _cast: m.cast || [] }
      : null;
  };

  // Watch history signals
  for (const entry of history) {
    const doc = getItemDoc(
      entry.contentType === 'episode' ? 'series' : 'movie',
      entry.contentType === 'episode' ? entry.seriesId : entry.videoId
    );
    if (!doc) continue;
    watchedKeys.add(doc._key);
    if (!recentTitles.includes(doc.title) && recentTitles.length < 5) {
      recentTitles.push(doc.title);
    }
    const bonus = entry.isCompleted ? 1.8 : 1.1;
    doc._genres.forEach((g) => addWeight(genreWeights, g, bonus));
    doc._cast.forEach((c) => addWeight(castWeights, c, bonus * 0.8));
  }

  // Watchlist signals
  for (const w of watchlistDocs) {
    const doc = getItemDoc(w.contentType, w.itemId);
    if (!doc) continue;
    watchlistKeys.add(doc._key);
    doc._genres.forEach((g) => addWeight(genreWeights, g, 1.5));
    doc._cast.forEach((c) => addWeight(castWeights, c, 1.0));
  }

  // Explicit user feedback signals
  for (const fb of feedbackDocs) {
    const idStr = fb.itemId?.toString();
    if (idStr) feedbackById.set(idStr, fb.feedbackType);

    const doc = getItemDoc(fb.contentType, fb.itemId);
    if (!doc) continue;

    if (fb.feedbackType === 'not_interested') {
      notInterestedKeys.add(doc._key);
      doc._genres.forEach((g) => addWeight(genreWeights, g, -2.5));
      doc._cast.forEach((c) => addWeight(castWeights, c, -2.0));
    } else if (fb.feedbackType === 'already_watched') {
      watchedKeys.add(doc._key);
      doc._genres.forEach((g) => addWeight(genreWeights, g, 1.0));
    } else if (fb.feedbackType === 'more_like_this') {
      likedKeys.add(doc._key);
      if (!likedTitles.includes(doc.title) && likedTitles.length < 4) {
        likedTitles.push(doc.title);
      }
      doc._genres.forEach((g) => addWeight(genreWeights, g, 3.0));
      doc._cast.forEach((c) => addWeight(castWeights, c, 2.2));
    }
  }

  return {
    watchedKeys,
    notInterestedKeys,
    likedKeys,
    watchlistKeys,
    recentTitles,
    likedTitles,
    genreWeights,
    castWeights,
    preferredLanguage: profile.preferredLanguage || 'English',
    feedbackById,
  };
};

// Optional Groq LLM ranking pass
export const rankWithGroq = async ({ catalog, promptInstruction }) => {
  if (!process.env.GROQ_API_KEY || catalog.length === 0) return null;

  try {
    const compactCatalog = catalog.map((item) => ({
      key: item.catalogKey,
      type: item.contentType,
      title: item.title,
      genres: item.genreList,
      cast: item.castList.slice(0, 4),
      language: item.language,
      description: item.description,
    }));

    const aiRes = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.GROQ_API_KEY}`,
      },
      body: JSON.stringify({
        model: process.env.GROQ_MODEL || 'llama-3.1-8b-instant',
        temperature: 0.25,
        messages: [
          {
            role: 'system',
            content:
              'You are a streaming recommendation engine. Return ONLY a JSON array of objects with "key" and a concise 3-6 word "reason". Example: [{"key":"series:123","reason":"High-stakes sci-fi thriller"}]',
          },
          {
            role: 'user',
            content: `${promptInstruction}\nCatalog: ${JSON.stringify(compactCatalog)}`,
          },
        ],
      }),
    });

    if (!aiRes.ok) return null;

    const aiData = await aiRes.json();
    const raw = aiData.choices?.[0]?.message?.content || '[]';
    const jsonMatch = raw.match(/\[[\s\S]*\]/);
    if (!jsonMatch) return null;

    const parsed = JSON.parse(jsonMatch[0]);
    const aiMap = new Map();

    parsed.forEach((entry, idx) => {
      const key = typeof entry === 'string' ? entry : entry?.key;
      if (!key || aiMap.has(String(key))) return;
      aiMap.set(String(key), {
        rank: idx,
        reason: typeof entry === 'object' && entry?.reason ? entry.reason : 'AI Top Match',
      });
    });

    return aiMap.size > 0 ? aiMap : null;
  } catch (err) {
    console.warn('Groq ranking fallback triggered:', err.message);
    return null;
  }
};

// Hybrid scoring engine combining AI rank + genre similarity + cast + language + popularity + feedback
export const scoreCatalogItems = ({
  catalog,
  taste,
  aiRankMap = null,
  moodQuery = '',
  excludeWatched = false,
}) => {
  const tokens = moodQuery
    ? moodQuery
        .toLowerCase()
        .split(/[^a-z0-9-]+/)
        .filter((t) => t.length > 2)
    : [];

  const expandedGenres = new Set();
  for (const token of tokens) {
    const mapped = MOOD_GENRE_MAP[token];
    if (mapped) mapped.forEach((g) => expandedGenres.add(g.toLowerCase()));
  }

  const scored = [];

  for (const item of catalog) {
    if (taste.notInterestedKeys.has(item.catalogKey)) continue;
    if (excludeWatched && taste.watchedKeys.has(item.catalogKey)) continue;

    let score = item.isFeatured ? 1.5 : 0;
    let topGenreReason = '';
    let topCastMatch = '';

    // 1. AI Rank Bonus
    const aiInfo = aiRankMap?.get(item.catalogKey);
    if (aiInfo) {
      score += Math.max(4, 24 - aiInfo.rank * 2);
    }

    // 2. Mood Token & Genre Matching (when moodQuery is provided)
    let moodMatchScore = 0;
    const titleLower = (item.title || '').toLowerCase();
    const descLower = (item.description || '').toLowerCase();
    const genresLower = item.genreList.map((g) => g.toLowerCase());

    if (moodQuery) {
      for (const g of item.genreList) {
        if (expandedGenres.has(g.toLowerCase())) {
          moodMatchScore += 5;
          if (!topGenreReason) topGenreReason = `Matches ${g} mood`;
        }
      }
      for (const token of tokens) {
        if (titleLower.includes(token)) moodMatchScore += 4;
        if (genresLower.some((g) => g.includes(token))) moodMatchScore += 4;
        if (descLower.includes(token)) moodMatchScore += 1.5;
        if (item.castList.some((c) => c.toLowerCase().includes(token))) moodMatchScore += 3;
      }

      // If a mood search was requested and neither AI nor local mood tokens matched, skip
      if (!aiInfo && moodMatchScore === 0) continue;
      score += moodMatchScore;
    }

    // 3. Genre Affinity (Watch history + Profile preferences + Watchlist + Feedback)
    for (const g of item.genreList) {
      const w = taste.genreWeights.get(g.toLowerCase()) || 0;
      score += w * 1.6;
      if (w > 0 && !topGenreReason) {
        topGenreReason = `Because you like ${g}`;
      }
    }

    // 4. Cast Affinity
    for (const actor of item.castList) {
      const cw = taste.castWeights.get(actor.toLowerCase().trim()) || 0;
      if (cw > 0) {
        score += cw * 1.4;
        if (!topCastMatch) topCastMatch = actor;
      }
    }

    // 5. Language Preference
    if (
      item.language &&
      taste.preferredLanguage &&
      item.language.toLowerCase() === taste.preferredLanguage.toLowerCase()
    ) {
      score += 1.5;
    }

    // 6. Platform Popularity
    if (item.computedPopularity > 0) {
      score += Math.min(5, Math.log1p(item.computedPopularity) * 1.8);
    }

    // 7. Watchlist / "More Like This" boost
    if (taste.likedKeys.has(item.catalogKey)) {
      score += 3.5;
    }
    if (taste.watchlistKeys.has(item.catalogKey)) {
      score += 1.2;
    }

    const matchReason = aiInfo?.reason
      ? aiInfo.reason
      : topCastMatch
        ? `Starring ${topCastMatch}`
        : taste.likedTitles[0]
          ? `Because you liked ${taste.likedTitles[0]}`
          : topGenreReason
            ? topGenreReason
            : taste.recentTitles[0]
              ? `Inspired by ${taste.recentTitles[0]}`
              : 'Popular on AdiCinemas';

    scored.push({
      item: {
        ...item,
        score: Number(score.toFixed(2)),
        matchReason,
        userFeedback: taste.feedbackById.get(item._id.toString()) || null,
      },
      score,
    });
  }

  return scored
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);
};

export const paginateItems = (items, rawPage = 1, rawLimit = 8) => {
  const page = Math.max(1, parseInt(rawPage, 10) || 1);
  const limit = Math.min(24, Math.max(1, parseInt(rawLimit, 10) || 8));
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / limit));
  const safePage = Math.min(page, totalPages);
  const start = (safePage - 1) * limit;
  const pagedItems = items.slice(start, start + limit);

  return {
    items: pagedItems,
    page: safePage,
    limit,
    totalItems,
    totalPages,
    hasMore: safePage < totalPages,
  };
};
