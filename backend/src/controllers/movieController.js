import Movie from '../models/Movie.js';
import Series from '../models/Series.js';
import Progress from '../models/Progress.js';
import Profile from '../models/Profile.js';
import fs from 'fs';
import path from 'path';
import Season from '../models/Season.js';
import Episode from '../models/Episode.js';
import Watchlist from '../models/Watchlist.js';
import RecommendationFeedback from '../models/RecommendationFeedback.js';
import { recordAuditLog } from './adminController.js';
import {
  getCachedRecommendation,
  setCachedRecommendation,
  invalidateProfileRecommendationCache,
  getNormalizedCatalog,
  buildProfileTasteContext,
  rankWithGroq,
  scoreCatalogItems,
  paginateItems,
} from '../services/recommendationService.js';

export const addMovie = async (req, res) => {
  try {
    const {
      title,
      genre,
      releaseYear,
      description,
      videoFileName,
      thumbnailUrl,
      maturityRating = 'PG-13',
      language = 'English',
      cast = [],
      isFeatured = false,
      isPublished = true,
    } = req.body || {};

    if (!title || !genre || !description) {
      return res.status(400).json({ message: 'Title, genre, and description are required' });
    }

    const videoFile = req.files?.video?.[0];
    const posterFile = req.files?.poster?.[0];

    const savedFileName = videoFile
      ? videoFile.filename
      : (videoFileName?.trim() || 'test-movie.mp4');

    const posterUrl = posterFile
      ? `${req.protocol}://${req.get('host')}/posters/${posterFile.filename}`
      : (thumbnailUrl?.trim() || '');

    const movie = await Movie.create({
      title: String(title).trim(),
      genre: String(genre).trim(),
      releaseYear: Number(releaseYear) || new Date().getFullYear(),
      description: String(description).trim(),
      maturityRating,
      language,
      cast: Array.isArray(cast)
        ? cast
        : String(cast || '')
            .split(',')
            .map((c) => c.trim())
            .filter(Boolean),
      isFeatured: Boolean(isFeatured),
      isPublished: Boolean(isPublished),
      videoFileName: savedFileName,
      thumbnailUrl: posterUrl,
    });

    await recordAuditLog({
      req,
      action: 'MOVIE_CREATE',
      targetType: 'Movie',
      targetId: movie._id,
      details: { title: movie.title, genre: movie.genre },
    });

    res.status(201).json({ message: 'Movie added successfully', movie });
  } catch (error) {
    console.error('Error adding movie:', error);
    res.status(500).json({ message: 'Server error adding movie' });
  }
};

// 2. Get all movies OR filter by search/genre
export const getMovies = async (req, res) => {
  try {
    const { search, genre, includeDrafts } = req.query;
    let query = {};

    if (includeDrafts !== 'true' || req.user?.role !== 'admin') {
      query.isPublished = { $ne: false };
    }

    if (search) {
      query.title = { $regex: search, $options: 'i' };
    }

    if (genre) {
      query.genre = { $regex: genre, $options: 'i' };
    }

    const movies = await Movie.find(query).sort({ createdAt: -1 });
    res.status(200).json({
      count: movies.length,
      movies,
    });
  } catch (error) {
    console.error('Error fetching movies:', error);
    res.status(500).json({ message: 'Server error fetching movies' });
  }
};


// 3. Get a single movie by its ID
export const getMovieById = async (req, res) => {
  try {
    const movie = await Movie.findById(req.params.id);

    if (!movie) {
      return res.status(404).json({ message: 'Movie not found' });
    }

    res.status(200).json(movie);
  } catch (error) {
    console.error('Error fetching movie:', error);
    res.status(500).json({ message: 'Invalid movie ID or server error' });
  }
};


// 4. Update a movie by ID (Admin only)
export const updateMovie = async (req, res) => {
  try {
    const allowed = [
      'title',
      'description',
      'genre',
      'releaseYear',
      'maturityRating',
      'language',
      'cast',
      'isFeatured',
      'isPublished',
      'thumbnailUrl',
      'videoFileName',
    ];
    const updates = {};
    for (const key of allowed) {
      if (req.body?.[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }
    if (typeof updates.cast === 'string') {
      updates.cast = updates.cast
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);
    }

    const movie = await Movie.findByIdAndUpdate(
      req.params.id,
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!movie) {
      return res.status(404).json({ message: 'Movie not found' });
    }

    await recordAuditLog({
      req,
      action: 'MOVIE_UPDATE',
      targetType: 'Movie',
      targetId: movie._id,
      details: { title: movie.title, updates: Object.keys(updates) },
    });

    res.status(200).json({ message: 'Movie updated successfully', movie });
  } catch (error) {
    console.error('Error updating movie:', error);
    res.status(500).json({ message: 'Server error updating movie' });
  }
};

// 5. Bulk actions on movies: publish, unpublish, delete (Admin only)
export const bulkMovieAction = async (req, res) => {
  try {
    const { ids = [], action } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ message: 'Select at least one movie' });
    }
    if (!['publish', 'unpublish', 'delete'].includes(action)) {
      return res.status(400).json({ message: 'Invalid bulk action' });
    }

    let result;
    if (action === 'delete') {
      result = await Movie.deleteMany({ _id: { $in: ids } });
      await Progress.deleteMany({ videoId: { $in: ids }, contentType: 'movie' });
    } else {
      result = await Movie.updateMany(
        { _id: { $in: ids } },
        { $set: { isPublished: action === 'publish' } }
      );
    }

    await recordAuditLog({
      req,
      action: `MOVIE_BULK_${action.toUpperCase()}`,
      targetType: 'Movie',
      details: { count: ids.length, ids },
    });

    res.json({
      message: `Bulk ${action} completed (${result.modifiedCount ?? result.deletedCount ?? 0} affected)`,
    });
  } catch (error) {
    console.error('Bulk movie action error:', error);
    res.status(500).json({ message: 'Bulk action failed' });
  }
};

// 6. Delete a movie by ID (Admin only)
export const deleteMovie = async (req, res) => {
  try {
    const movie = await Movie.findByIdAndDelete(req.params.id);

    if (!movie) {
      return res.status(404).json({ message: 'Movie not found' });
    }

    await recordAuditLog({
      req,
      action: 'MOVIE_DELETE',
      targetType: 'Movie',
      targetId: movie._id,
      details: { title: movie.title },
    });

    res.status(200).json({ message: 'Movie deleted successfully!' });
  } catch (error) {
    console.error('Error deleting movie:', error);
    res.status(500).json({ message: 'Server error deleting movie' });
  }
};


// POST /api/movies/recommend - Hybrid AI Mood + Profile Recommendations (Cached + Paginated)
export const recommendMovies = async (req, res) => {
  try {
    const mood = (req.body?.mood || '').trim();
    const profileId = req.body?.profileId || null;
    const page = req.body?.page || req.query?.page || 1;
    const limit = req.body?.limit || req.query?.limit || 12;
    const userId = req.user?._id || req.user?.id || req.user?.userId;

    const profile = profileId ? await Profile.findOne({ _id: profileId, userId }).lean() : null;
    if (profileId && !profile) {
      return res.status(403).json({ message: 'Unauthorized profile access' });
    }

    const cacheKey = `${profile?._id || 'anon'}:mood:${mood.toLowerCase()}:${page}:${limit}`;
    const cached = getCachedRecommendation(cacheKey);
    if (cached) {
      return res.json({ ...cached, cached: true });
    }

    const [catalog, taste] = await Promise.all([
      getNormalizedCatalog(profile),
      buildProfileTasteContext(profile),
    ]);

    if (!mood) {
      const paged = paginateItems(catalog, page, limit);
      const responsePayload = {
        recommendations: paged.items,
        page: paged.page,
        limit: paged.limit,
        totalItems: paged.totalItems,
        totalPages: paged.totalPages,
        hasMore: paged.hasMore,
      };
      setCachedRecommendation(cacheKey, responsePayload);
      return res.json({ ...responsePayload, cached: false });
    }

    const aiRankMap = await rankWithGroq({
      catalog,
      promptInstruction: `User mood/request: "${mood}". Preferred language: ${taste.preferredLanguage}. Recently watched: ${JSON.stringify(taste.recentTitles)}. Liked titles: ${JSON.stringify(taste.likedTitles)}. Select and rank the best matching movies and TV series.`,
    });

    const ranked = scoreCatalogItems({
      catalog,
      taste,
      aiRankMap,
      moodQuery: mood,
      excludeWatched: false,
    });

    const paged = paginateItems(ranked, page, limit);
    const responsePayload = {
      recommendations: paged.items,
      page: paged.page,
      limit: paged.limit,
      totalItems: paged.totalItems,
      totalPages: paged.totalPages,
      hasMore: paged.hasMore,
    };

    setCachedRecommendation(cacheKey, responsePayload);
    res.json({ ...responsePayload, cached: false });
  } catch (error) {
    console.error('Recommend movies error:', error);
    res.status(500).json({ message: 'Failed to generate recommendations' });
  }
};

// GET /api/movies/for-you/:profileId - Personalized hybrid picks with caching & pagination
export const getPersonalizedPicks = async (req, res) => {
  try {
    const { profileId } = req.params;
    const { page = 1, limit = 8 } = req.query;
    const userId = req.user?._id || req.user?.id || req.user?.userId;

    const profile = await Profile.findOne({ _id: profileId, userId }).lean();
    if (!profile) {
      return res.status(403).json({ message: 'Unauthorized profile access' });
    }

    const cacheKey = `${profileId}:for-you:${page}:${limit}`;
    const cached = getCachedRecommendation(cacheKey);
    if (cached) {
      return res.json({ ...cached, cached: true });
    }

    const [catalog, taste] = await Promise.all([
      getNormalizedCatalog(profile),
      buildProfileTasteContext(profile),
    ]);

    const unwatchedCount = catalog.filter(
      (item) => !taste.watchedKeys.has(item.catalogKey) && !taste.notInterestedKeys.has(item.catalogKey)
    ).length;

    const excludeWatched = unwatchedCount >= 2;
    const candidatePool = catalog.filter(
      (item) =>
        !taste.notInterestedKeys.has(item.catalogKey) &&
        (!excludeWatched || !taste.watchedKeys.has(item.catalogKey))
    );

    let aiRankMap = null;
    if (taste.recentTitles.length > 0 || taste.likedTitles.length > 0 || taste.watchlistKeys.size > 0) {
      const topGenres = [...taste.genreWeights.entries()]
        .filter(([, w]) => w > 0)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 4)
        .map(([g]) => g);

      aiRankMap = await rankWithGroq({
        catalog: candidatePool.slice(0, 25),
        promptInstruction: `Recommend up to 12 movies or TV series for a viewer who recently watched ${JSON.stringify(taste.recentTitles)}, liked ${JSON.stringify(taste.likedTitles)}, prefers ${taste.preferredLanguage}, and enjoys genres ${JSON.stringify(topGenres)}.`,
      });
    }

    const ranked = scoreCatalogItems({
      catalog,
      taste,
      aiRankMap,
      excludeWatched,
    });

    const paged = paginateItems(ranked, page, limit);
    const responsePayload = {
      picks: paged.items,
      basisTitles: taste.likedTitles.length > 0 ? taste.likedTitles.slice(0, 2) : taste.recentTitles.slice(0, 2),
      page: paged.page,
      limit: paged.limit,
      totalItems: paged.totalItems,
      totalPages: paged.totalPages,
      hasMore: paged.hasMore,
    };

    setCachedRecommendation(cacheKey, responsePayload);
    res.json({ ...responsePayload, cached: false });
  } catch (error) {
    console.error('Personalized picks error:', error);
    res.status(500).json({ message: 'Failed to load personalized picks' });
  }
};

// POST /api/movies/feedback - Save or toggle Not Interested / More Like This / Already Watched
export const submitRecommendationFeedback = async (req, res) => {
  try {
    const { profileId, itemId, contentType = 'movie', feedbackType } = req.body;
    const userId = req.user?._id || req.user?.id || req.user?.userId;

    if (!profileId || !itemId) {
      return res.status(400).json({ message: 'profileId and itemId are required' });
    }
    if (!['not_interested', 'more_like_this', 'already_watched'].includes(feedbackType)) {
      return res.status(400).json({ message: 'Invalid feedbackType' });
    }

    const profile = await Profile.findOne({ _id: profileId, userId }).lean();
    if (!profile) {
      return res.status(403).json({ message: 'Unauthorized profile access' });
    }

    const existing = await RecommendationFeedback.findOne({ profileId, itemId });
    let activeFeedback = feedbackType;

    if (existing && existing.feedbackType === feedbackType) {
      await RecommendationFeedback.deleteOne({ _id: existing._id });
      activeFeedback = null;
    } else {
      await RecommendationFeedback.findOneAndUpdate(
        { profileId, itemId },
        {
          $set: {
            userId,
            profileId,
            itemId,
            contentType: contentType === 'series' ? 'series' : 'movie',
            feedbackType,
          },
        },
        { new: true, upsert: true }
      );
    }

    invalidateProfileRecommendationCache(profileId);
    res.json({
      message: activeFeedback ? `Marked as ${activeFeedback.replace(/_/g, ' ')}` : 'Feedback cleared',
      itemId,
      feedbackType: activeFeedback,
    });
  } catch (error) {
    console.error('Feedback submit error:', error);
    res.status(500).json({ message: 'Failed to save recommendation feedback' });
  }
};

// GET /api/movies/feedback/:profileId - Return feedback map for profile
export const getProfileFeedback = async (req, res) => {
  try {
    const { profileId } = req.params;
    const userId = req.user?._id || req.user?.id || req.user?.userId;

    const profile = await Profile.findOne({ _id: profileId, userId }).lean();
    if (!profile) {
      return res.status(403).json({ message: 'Unauthorized profile access' });
    }

    const rows = await RecommendationFeedback.find({ profileId }).lean();
    const feedbackMap = {};
    for (const r of rows) {
      feedbackMap[r.itemId.toString()] = r.feedbackType;
    }
    res.json({ feedbackMap });
  } catch (error) {
    console.error('Get feedback error:', error);
    res.status(500).json({ message: 'Failed to load profile feedback' });
  }
};

// GET /api/movies/watchlist/:profileId - Load MongoDB watchlist for profile
export const getProfileWatchlist = async (req, res) => {
  try {
    const { profileId } = req.params;
    const userId = req.user?._id || req.user?.id || req.user?.userId;

    const profile = await Profile.findOne({ _id: profileId, userId }).lean();
    if (!profile) {
      return res.status(403).json({ message: 'Unauthorized profile access' });
    }

    const entries = await Watchlist.find({ profileId }).sort({ createdAt: -1 }).lean();
    res.json({
      itemIds: entries.map((e) => e.itemId.toString()),
      entries,
    });
  } catch (error) {
    console.error('Get watchlist error:', error);
    res.status(500).json({ message: 'Failed to load watchlist' });
  }
};

// POST /api/movies/watchlist/toggle - Add/Remove item from MongoDB watchlist
export const toggleProfileWatchlist = async (req, res) => {
  try {
    const { profileId, itemId, contentType = 'movie' } = req.body;
    const userId = req.user?._id || req.user?.id || req.user?.userId;

    if (!profileId || !itemId) {
      return res.status(400).json({ message: 'profileId and itemId are required' });
    }

    const profile = await Profile.findOne({ _id: profileId, userId }).lean();
    if (!profile) {
      return res.status(403).json({ message: 'Unauthorized profile access' });
    }

    const existing = await Watchlist.findOne({ profileId, itemId });
    let added = false;

    if (existing) {
      await Watchlist.deleteOne({ _id: existing._id });
    } else {
      await Watchlist.create({
        userId,
        profileId,
        itemId,
        contentType: contentType === 'series' ? 'series' : 'movie',
      });
      added = true;
    }

    invalidateProfileRecommendationCache(profileId);
    const entries = await Watchlist.find({ profileId }).sort({ createdAt: -1 }).lean();
    res.json({
      added,
      itemIds: entries.map((e) => e.itemId.toString()),
    });
  } catch (error) {
    console.error('Toggle watchlist error:', error);
    res.status(500).json({ message: 'Failed to update watchlist' });
  }
};

const detectLocalMp4Names = () => {
  const candidateDirs = [
    path.resolve('videos'),
    path.resolve('uploads'),
    path.resolve('uploads', 'videos'),
    path.resolve('public', 'videos'),
  ];

  const names = [];
  for (const dir of candidateDirs) {
    if (fs.existsSync(dir)) {
      for (const entry of fs.readdirSync(dir)) {
        if (/\.(mp4|webm|mkv)$/i.test(entry) && !names.includes(entry)) {
          names.push(entry);
        }
      }
    }
  }
  return names.length > 0 ? names : ['test-movie.mp4'];
};

// POST /api/movies/seed-catalog - Populate 20 Movies & 5 TV Series mapped to distinct videos
export const seedFullCatalog = async (req, res) => {
  try {
    const shouldReset = req.body?.reset === true || req.query?.reset === 'true';

    if (shouldReset) {
      await Promise.all([
        Movie.deleteMany({}),
        Series.deleteMany({}),
        Season.deleteMany({}),
        Episode.deleteMany({}),
      ]);
    }

    const IMG_MAP = {
      tears: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1200&q=85',
      sintel: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?auto=format&fit=crop&w=1200&q=85',
      bunny: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=85',
      dream: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1200&q=85',
      gti: 'https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?auto=format&fit=crop&w=1200&q=85',
      rally: 'https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1200&q=85',
      ridge: 'https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=85',
      fire: 'https://images.unsplash.com/photo-1486915309851-b0cc1f8a0084?auto=format&fit=crop&w=1200&q=85',
      escape: 'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1200&q=85',
      fun: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1200&q=85',
    };

    const realMovies = [
      {
        title: 'Tears of Steel',
        description:
          'In a dystopian future Amsterdam, a group of warriors and scientists gathers at the Oude Kerk to stage a desperate stand against destructive robots.',
        genre: 'Sci-Fi',
        releaseYear: 2025,
        maturityRating: 'PG-13',
        thumbnailUrl: IMG_MAP.tears,
        videoFileName: 'tears-of-steel.mp4',
      },
      {
        title: 'Sintel',
        description:
          'A lonely young woman embarks on a perilous quest across frozen peaks and desert wastelands to rescue a baby dragon she befriended.',
        genre: 'Adventure',
        releaseYear: 2025,
        maturityRating: 'PG',
        thumbnailUrl: IMG_MAP.sintel,
        videoFileName: 'sintel.mp4',
      },
      {
        title: 'Big Buck Bunny',
        description:
          'A gentle giant rabbit in a peaceful forest meadow devises clever woodland traps when three mischievous rodents bully his butterfly friends.',
        genre: 'Animation',
        releaseYear: 2026,
        maturityRating: 'G',
        thumbnailUrl: IMG_MAP.bunny,
        videoFileName: 'big-buck-bunny.mp4',
      },
      {
        title: 'Elephants Dream',
        description:
          'Two travelers explore a colossal, surreal clockwork machine where every wire and gear responds to human imagination.',
        genre: 'Sci-Fi',
        releaseYear: 2024,
        maturityRating: 'PG-13',
        thumbnailUrl: IMG_MAP.dream,
        videoFileName: 'elephants-dream.mp4',
      },
      {
        title: 'Apex Velocity',
        description:
          'An underground street-circuit engineer modifies a prototype grand tourer for a high-stakes mountain pass time trial.',
        genre: 'Action',
        releaseYear: 2026,
        maturityRating: 'PG-13',
        thumbnailUrl: IMG_MAP.gti,
        videoFileName: 'volkswagen-gti.mp4',
      },
      {
        title: 'Continental Rally',
        description:
          'Eighteen teams race across four time zones in a non-stop endurance rally where navigation matters as much as raw horsepower.',
        genre: 'Action',
        releaseYear: 2025,
        maturityRating: 'PG-13',
        thumbnailUrl: IMG_MAP.rally,
        videoFileName: 'bullrun-rally.mp4',
      },
      {
        title: 'Wilderness Ridge',
        description:
          'Cut off by an early winter storm, a backcountry rescue team navigates washed-out logging trails to reach a stranded research camp.',
        genre: 'Thriller',
        releaseYear: 2026,
        maturityRating: 'PG-13',
        thumbnailUrl: IMG_MAP.ridge,
        videoFileName: 'subaru-outback.mp4',
      },
      {
        title: 'Inferno Line',
        description:
          'Smokejumpers drop into a canyon wildfire to protect a historic mountain observatory before the winds shift.',
        genre: 'Drama',
        releaseYear: 2025,
        maturityRating: 'R',
        thumbnailUrl: IMG_MAP.fire,
        videoFileName: 'for-bigger-blazes.mp4',
      },
      {
        title: 'The Great Escape Plan',
        description:
          'Tired of monotonous office life, three best friends map out a spontaneous coastal road trip with zero itinerary.',
        genre: 'Comedy',
        releaseYear: 2026,
        maturityRating: 'PG',
        thumbnailUrl: IMG_MAP.escape,
        videoFileName: 'for-bigger-escapes.mp4',
      },
      {
        title: 'Sunday Carnival',
        description:
          'A neighborhood festival brings together inventors, street musicians, and young filmmakers for one unforgettable weekend.',
        genre: 'Family',
        language: 'English',
        cast: ['Maya Lin', 'Leo Vance', 'Samir Patel'],
        releaseYear: 2026,
        maturityRating: 'G',
        thumbnailUrl: IMG_MAP.fun,
        videoFileName: 'for-bigger-fun.mp4',
      },
      {
        title: 'Orbit Zero',
        description:
          'When a solar flare severs communications with Earth, a lone orbital repair engineer must dock a damaged shuttle before oxygen runs out.',
        genre: 'Sci-Fi',
        language: 'English',
        cast: ['Ananya Rao', 'Vikram Dev', 'Elena Rostova'],
        releaseYear: 2026,
        maturityRating: 'PG-13',
        isFeatured: true,
        thumbnailUrl:
          'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?auto=format&fit=crop&w=1200&q=85',
        videoFileName: 'orbit-zero.mp4',
      },
      {
        title: 'Neon Harbour',
        description:
          'A cyber-forensics investigator tracks an encrypted AI syndicate through rain-slicked port districts and underground server vaults.',
        genre: 'Sci-Fi',
        language: 'Japanese',
        cast: ['Kenji Takahashi', 'Maya Lin', 'Marcus Vance'],
        releaseYear: 2025,
        maturityRating: 'R',
        thumbnailUrl:
          'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=1200&q=85',
        videoFileName: 'neon-harbour.mp4',
      },
      {
        title: 'Shadow Protocol',
        description:
          'After a diplomatic archive is breached, a retired intelligence analyst races across Europe to clear her former team.',
        genre: 'Thriller',
        language: 'English',
        cast: ['Claire Moreau', 'Rohan Kapoor', 'Dante Silva'],
        releaseYear: 2026,
        maturityRating: 'PG-13',
        thumbnailUrl:
          'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=1200&q=85',
        videoFileName: 'shadow-protocol.mp4',
      },
      {
        title: 'Glass Ocean',
        description:
          'A deep-sea cartographer aboard a research submarine uncovers a submerged wreck carrying century-old naval secrets.',
        genre: 'Mystery',
        language: 'English',
        cast: ['Freya Lindqvist', 'Tomasz Nowak', 'Elena Rostova'],
        releaseYear: 2025,
        maturityRating: 'PG-13',
        thumbnailUrl:
          'https://images.unsplash.com/photo-1505118380757-91f5f5632de0?auto=format&fit=crop&w=1200&q=85',
        videoFileName: 'glass-ocean.mp4',
      },
      {
        title: 'Saffron Road',
        description:
          'Two estranged siblings embark on a cross-country motorcycle journey from Mumbai to Ladakh to honor their grandfather’s map.',
        genre: 'Adventure',
        language: 'Hindi',
        cast: ['Kiran Verma', 'Aarav Mehta', 'Ananya Rao'],
        releaseYear: 2026,
        maturityRating: 'PG',
        thumbnailUrl:
          'https://images.unsplash.com/photo-1469854523086-cc02fe5d8800?auto=format&fit=crop&w=1200&q=85',
        videoFileName: 'saffron-road.mp4',
      },
      {
        title: 'Midnight Signal',
        description:
          'At a remote mountain weather station, a night-shift operator intercepts mysterious Morse broadcasts echoing from an empty valley.',
        genre: 'Horror',
        language: 'English',
        cast: ['Dante Silva', 'Claire Moreau'],
        releaseYear: 2025,
        maturityRating: 'R',
        thumbnailUrl:
          'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1200&q=85',
        videoFileName: 'midnight-signal.mp4',
      },
      {
        title: 'Paper Planets',
        description:
          'A curious eight-year-old builds an origami rocket in her backyard and imagines friendly constellations across every room.',
        genre: 'Animation',
        language: 'English',
        cast: ['Leo Vance', 'Maya Lin'],
        releaseYear: 2026,
        maturityRating: 'G',
        thumbnailUrl:
          'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1200&q=85',
        videoFileName: 'paper-planets.mp4',
      },
      {
        title: 'Monsoon Express',
        description:
          'Strangers sharing an overnight coastal train compartment discover all their journeys intersect around one lost parcel.',
        genre: 'Drama',
        language: 'Hindi',
        cast: ['Aarav Mehta', 'Samir Patel', 'Kiran Verma'],
        releaseYear: 2025,
        maturityRating: 'PG',
        thumbnailUrl:
          'https://images.unsplash.com/photo-1474487548417-781cb71495f3?auto=format&fit=crop&w=1200&q=85',
        videoFileName: 'monsoon-express.mp4',
      },
      {
        title: 'Last Train Home',
        description:
          'A portrait photographer and a jazz pianist keep missing and crossing paths at the same winter platform over five years.',
        genre: 'Romance',
        language: 'Korean',
        cast: ['Ji-hoon Park', 'Min-ji Seo'],
        releaseYear: 2026,
        maturityRating: 'PG',
        thumbnailUrl:
          'https://images.unsplash.com/photo-1518199266791-5375a83190b7?auto=format&fit=crop&w=1200&q=85',
        videoFileName: 'for-bigger-joyrides.mp4',
      },
      {
        title: 'Parallel Breach',
        description:
          'When two quantum laboratories open linked gateways simultaneously, agents must close the rift before time collapses.',
        genre: 'Action',
        language: 'English',
        cast: ['Marcus Vance', 'Vikram Dev', 'Elena Rostova'],
        releaseYear: 2026,
        maturityRating: 'PG-13',
        thumbnailUrl:
          'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1200&q=85',
        videoFileName: 'for-bigger-meltdowns.mp4',
      },
    ];

    let moviesAdded = 0;
    const schemaPaths = Movie.schema?.paths || {};

    for (const item of realMovies) {
      const exists = await Movie.findOne({ title: item.title });
      if (exists) continue;

      const doc = {
        title: item.title,
        description: item.description,
        genre: item.genre,
        language: item.language || 'English',
        cast: item.cast || [],
        isFeatured: Boolean(item.isFeatured),
        releaseYear: item.releaseYear,
        maturityRating: item.maturityRating,
        thumbnailUrl: item.thumbnailUrl,
      };

      if (schemaPaths.videoFileName) doc.videoFileName = item.videoFileName;
      if (schemaPaths.videoUrl) doc.videoUrl = item.videoFileName;
      if (schemaPaths.fileName) doc.fileName = item.videoFileName;
      if (schemaPaths.videoPath) doc.videoPath = item.videoFileName;

      await Movie.create(doc);
      moviesAdded += 1;
    }

    const realSeriesCatalog = [
      {
        title: '9th Gate',
        description:
          'Beneath an abandoned radio observatory, a team of quantum physicists discovers a resonance frequency that opens brief windows into parallel timelines.',
        genres: ['Mystery', 'Sci-Fi', 'Thriller'],
        maturityRating: 'PG-13',
        language: 'English',
        releaseYear: 2026,
        cast: ['Ananya Rao', 'Vikram Dev', 'Elena Rostova', 'Marcus Vance'],
        posterUrl:
          'https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=900&q=85',
        bannerUrl:
          'https://images.unsplash.com/photo-1462331940025-496dfbfc7564?auto=format&fit=crop&w=1400&q=85',
        isFeatured: true,
        seasons: [
          {
            seasonNumber: 1,
            title: 'Season 1: The Frequency',
            episodes: [
              {
                episodeNumber: 1,
                title: 'Static at 03:09',
                description:
                  'An acoustic anomaly repeats every nine hours inside the sealed sub-basement chamber.',
                duration: 734,
                videoFileName: 'tears-of-steel.mp4',
                thumbnailUrl: IMG_MAP.tears,
              },
              {
                episodeNumber: 2,
                title: 'Mirror Coordinates',
                description:
                  'Thermal cameras capture footsteps crossing an empty vacuum vault.',
                duration: 653,
                videoFileName: 'elephants-dream.mp4',
                thumbnailUrl: IMG_MAP.dream,
              },
              {
                episodeNumber: 3,
                title: 'The Observer Effect',
                description:
                  'Dr. Rao decodes a telemetry packet transmitted from forty-eight hours in the future.',
                duration: 888,
                videoFileName: 'sintel.mp4',
                thumbnailUrl: IMG_MAP.sintel,
              },
            ],
          },
          {
            seasonNumber: 2,
            title: 'Season 2: Parallel Breach',
            episodes: [
              {
                episodeNumber: 1,
                title: 'Threshold',
                description:
                  'After the containment ring destabilizes, two versions of the research team make contact.',
                duration: 60,
                videoFileName: 'for-bigger-meltdowns.mp4',
                thumbnailUrl: IMG_MAP.tears,
              },
              {
                episodeNumber: 2,
                title: 'Zero Latency',
                description:
                  'With power failing across the grid, the crew has ninety minutes to close Gate 9.',
                duration: 60,
                videoFileName: 'for-bigger-blazes.mp4',
                thumbnailUrl: IMG_MAP.fire,
              },
            ],
          },
        ],
      },
      {
        title: 'Realm of Dragons',
        description:
          'Across ancient citadels and uncharted mountain passes, rival dragon-riders must unite before an obsidian storm consumes the valley.',
        genres: ['Fantasy', 'Adventure', 'Drama'],
        maturityRating: 'PG-13',
        language: 'English',
        releaseYear: 2025,
        cast: ['Kiran Verma', 'Freya Lindqvist', 'Tomasz Nowak'],
        posterUrl:
          'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=900&q=85',
        bannerUrl:
          'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1400&q=85',
        isFeatured: true,
        seasons: [
          {
            seasonNumber: 1,
            title: 'Season 1: Ember & Ash',
            episodes: [
              {
                episodeNumber: 1,
                title: 'The Last Hatchling',
                description:
                  'A wandering scout discovers an injured silver dragon hiding in the northern ruins.',
                duration: 888,
                videoFileName: 'sintel.mp4',
                thumbnailUrl: IMG_MAP.sintel,
              },
              {
                episodeNumber: 2,
                title: 'Citadel of Glass',
                description:
                  'The council refuses to believe the obsidian fleet has crossed the sea.',
                duration: 60,
                videoFileName: 'for-bigger-escapes.mp4',
                thumbnailUrl: IMG_MAP.escape,
              },
            ],
          },
        ],
      },
      {
        title: 'Meadow Tales',
        description:
          'Join Bunny, Pip the squirrel, and Rosie the robin on cheerful woodland adventures full of teamwork and inventions.',
        genres: ['Animation', 'Family', 'Comedy'],
        maturityRating: 'G',
        language: 'English',
        releaseYear: 2026,
        cast: ['Leo Vance', 'Maya Lin', 'Samir Patel'],
        posterUrl:
          'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?auto=format&fit=crop&w=900&q=85',
        bannerUrl:
          'https://images.unsplash.com/photo-1446776811953-b23d57bd21aa?auto=format&fit=crop&w=1400&q=85',
        isFeatured: false,
        seasons: [
          {
            seasonNumber: 1,
            title: 'Season 1: Forest Friends',
            episodes: [
              {
                episodeNumber: 1,
                title: 'The Acorn Express',
                description:
                  'Bunny builds a wooden glider to deliver winter berries across the river.',
                duration: 596,
                videoFileName: 'big-buck-bunny.mp4',
                thumbnailUrl: IMG_MAP.bunny,
              },
              {
                episodeNumber: 2,
                title: 'Cloud Picnic',
                description:
                  'A windy afternoon turns a simple picnic into a sky-high kite adventure.',
                duration: 60,
                videoFileName: 'for-bigger-fun.mp4',
                thumbnailUrl: IMG_MAP.fun,
              },
            ],
          },
        ],
      },
      {
        title: 'Redline Syndicate',
        description:
          'An undercover telemetry specialist infiltrates an international motorsport syndicate using high-speed street races to move encrypted drives.',
        genres: ['Action', 'Crime', 'Thriller'],
        maturityRating: 'R',
        language: 'English',
        releaseYear: 2026,
        cast: ['Rohan Kapoor', 'Claire Moreau', 'Dante Silva'],
        posterUrl:
          'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=900&q=85',
        bannerUrl:
          'https://images.unsplash.com/photo-1474487548417-781cb71495f3?auto=format&fit=crop&w=1400&q=85',
        isFeatured: false,
        seasons: [
          {
            seasonNumber: 1,
            title: 'Season 1: Night Circuit',
            episodes: [
              {
                episodeNumber: 1,
                title: 'Cold Ignition',
                description:
                  'A midnight handover in Frankfurt goes sideways when rival trackers hijack the convoy.',
                duration: 60,
                videoFileName: 'volkswagen-gti.mp4',
                thumbnailUrl: IMG_MAP.gti,
              },
              {
                episodeNumber: 2,
                title: 'Dirt & Asphalt',
                description:
                  'Forced off the highway, the crew cuts through mountain logging roads to evade surveillance.',
                duration: 60,
                videoFileName: 'subaru-outback.mp4',
                thumbnailUrl: IMG_MAP.ridge,
              },
              {
                episodeNumber: 3,
                title: 'Final Checkpoint',
                description:
                  'With fifty miles left to the border, the syndicate exposes the mole inside their garage.',
                duration: 60,
                videoFileName: 'bullrun-rally.mp4',
                thumbnailUrl: IMG_MAP.rally,
              },
            ],
          },
        ],
      },
      {
        title: 'Cyber Drift 2045',
        description:
          'In a sprawling smart-grid metropolis, a rogue systems architect uncovers a hidden consciousness operating inside the city traffic network.',
        genres: ['Sci-Fi', 'Action', 'Thriller'],
        maturityRating: 'PG-13',
        language: 'Japanese',
        releaseYear: 2026,
        cast: ['Kenji Takahashi', 'Elena Rostova', 'Vikram Dev'],
        posterUrl:
          'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=900&q=85',
        bannerUrl:
          'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=1400&q=85',
        isFeatured: true,
        seasons: [
          {
            seasonNumber: 1,
            title: 'Season 1: Ghost Firmware',
            episodes: [
              {
                episodeNumber: 1,
                title: 'Sector 4 Override',
                description:
                  'An autonomous transit loop reroutes itself toward a decommissioned AI data bunker.',
                duration: 653,
                videoFileName: 'neon-harbour.mp4',
                thumbnailUrl: IMG_MAP.dream,
              },
              {
                episodeNumber: 2,
                title: 'Signal Zero',
                description:
                  'Kenji traces the encrypted signature back to a project shut down ten years earlier.',
                duration: 734,
                videoFileName: 'orbit-zero.mp4',
                thumbnailUrl: IMG_MAP.tears,
              },
            ],
          },
        ],
      },
    ];

    let seriesAdded = 0;

    for (const sData of realSeriesCatalog) {
      const existingShow = await Series.findOne({ title: sData.title });
      if (existingShow) continue;

      const createdSeries = await Series.create({
        title: sData.title,
        description: sData.description,
        genres: sData.genres,
        maturityRating: sData.maturityRating,
        language: sData.language,
        releaseYear: sData.releaseYear,
        cast: sData.cast,
        posterUrl: sData.posterUrl,
        bannerUrl: sData.bannerUrl,
        isFeatured: sData.isFeatured,
      });

      for (const seasonBlock of sData.seasons) {
        const createdSeason = await Season.create({
          seriesId: createdSeries._id,
          seasonNumber: seasonBlock.seasonNumber,
          title: seasonBlock.title,
          releaseYear: sData.releaseYear,
          posterUrl: sData.posterUrl,
        });

        const epDocs = seasonBlock.episodes.map((ep) => ({
          seriesId: createdSeries._id,
          seasonId: createdSeason._id,
          seasonNumber: seasonBlock.seasonNumber,
          episodeNumber: ep.episodeNumber,
          title: ep.title,
          description: ep.description,
          duration: ep.duration,
          videoFileName: ep.videoFileName,
          thumbnailUrl: ep.thumbnailUrl || sData.bannerUrl || sData.posterUrl,
        }));

        await Episode.insertMany(epDocs);
      }

      seriesAdded += 1;
    }

    res.status(201).json({
      message: `Loaded ${moviesAdded} movies and ${seriesAdded} multi-season TV series with distinct real videos!`,
      moviesAdded,
      seriesAdded,
    });
  } catch (error) {
    console.error('Seed full catalog error:', error);
    res.status(500).json({ message: 'Failed to seed full catalog' });
  }
};