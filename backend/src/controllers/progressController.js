import Progress from '../models/Progress.js';
import Profile from '../models/Profile.js';
import Movie from '../models/Movie.js';
import Episode from '../models/Episode.js';
import Series from '../models/Series.js';
import { invalidateProfileRecommendationCache } from '../services/recommendationService.js';

const COMPLETION_THRESHOLD = Math.min(
  99,
  Math.max(50, Number(process.env.COMPLETION_THRESHOLD_PERCENT) || 90)
);

const verifyProfileOwnership = async (profileId, userId) => {
  if (!profileId || !userId) return null;
  try {
    return await Profile.findOne({ _id: profileId, userId }).lean();
  } catch {
    return null;
  }
};

// POST /api/progress/sync - Save or update playback progress for a profile
export const syncProgress = async (req, res) => {
  try {
    const {
      profileId,
      videoId,
      contentType = 'movie',
      seriesId = null,
      timestamp = 0,
      duration = 0,
    } = req.body;

    if (!profileId || !videoId) {
      return res.status(400).json({ message: 'profileId and videoId are required' });
    }

    const userId = req.user?._id || req.user?.id;
    const ownedProfile = await verifyProfileOwnership(profileId, userId);
    if (!ownedProfile) {
      return res.status(403).json({ message: 'Unauthorized profile access' });
    }

    const safeDuration = Math.max(1, Number(duration) || 1);
    const safeTimestamp = Math.min(safeDuration, Math.max(0, Number(timestamp) || 0));
    const completionPercentage = Math.min(
      100,
      Math.round((safeTimestamp / safeDuration) * 100)
    );
    const isCompleted = completionPercentage >= COMPLETION_THRESHOLD;

    const normalizedType =
      String(contentType).toLowerCase() === 'episode' ? 'episode' : 'movie';

    const updateFields = {
      userId,
      profileId,
      videoId,
      contentType: normalizedType,
      seriesId: normalizedType === 'episode' ? seriesId || null : null,
      timestamp: safeTimestamp,
      duration: safeDuration,
      completionPercentage,
      isCompleted,
      lastPlayedAt: new Date(),
    };

    const progress = await Progress.findOneAndUpdate(
      { profileId, videoId },
      { $set: updateFields },
      { new: true, upsert: true, setDefaultsOnInsert: true }
    );

    invalidateProfileRecommendationCache(profileId);

    res.status(200).json({
      message: 'Progress synced',
      completionThreshold: COMPLETION_THRESHOLD,
      progress,
    });
  } catch (error) {
    console.error('Error syncing progress:', error);
    res.status(500).json({ message: 'Failed to sync playback progress' });
  }
};

// GET /api/progress/:profileId/:videoId - Fetch saved timestamp for a single movie or episode
export const getVideoProgress = async (req, res) => {
  try {
    const { profileId, videoId } = req.params;
    const userId = req.user?._id || req.user?.id;
    const ownedProfile = await verifyProfileOwnership(profileId, userId);
    if (!ownedProfile) {
      return res.status(403).json({ message: 'Unauthorized profile access' });
    }

    const progress = await Progress.findOne({ profileId, videoId }).lean();
    res.status(200).json({ progress: progress || null });
  } catch (error) {
    console.error('Error fetching video progress:', error);
    res.status(500).json({ message: 'Failed to fetch video progress' });
  }
};

// GET /api/progress/continue-watching/:profileId - Fetch active Continue Watching items
export const getContinueWatching = async (req, res) => {
  try {
    const { profileId } = req.params;
    const userId = req.user?._id || req.user?.id;
    const ownedProfile = await verifyProfileOwnership(profileId, userId);
    if (!ownedProfile) {
      return res.status(403).json({ message: 'Unauthorized profile access' });
    }

    const records = await Progress.find({
      profileId,
      isCompleted: { $ne: true },
      timestamp: { $gt: 2 },
    })
      .sort({ lastPlayedAt: -1, updatedAt: -1 })
      .limit(20)
      .lean();

    if (records.length === 0) {
      return res.status(200).json({ count: 0, items: [], continueWatching: [] });
    }

    const movieIds = [];
    const episodeIds = [];

    for (const rec of records) {
      if (!rec.videoId) continue;
      if (String(rec.contentType).toLowerCase() === 'episode') {
        episodeIds.push(rec.videoId);
      } else {
        movieIds.push(rec.videoId);
      }
    }

    const [movies, episodes] = await Promise.all([
      movieIds.length ? Movie.find({ _id: { $in: movieIds } }).lean() : [],
      episodeIds.length ? Episode.find({ _id: { $in: episodeIds } }).lean() : [],
    ]);

    const seriesIds = [
      ...new Set(episodes.map((ep) => ep.seriesId?.toString()).filter(Boolean)),
    ];
    const seriesDocs = seriesIds.length
      ? await Series.find({ _id: { $in: seriesIds } }).lean()
      : [];

    const movieMap = new Map(movies.map((m) => [m._id.toString(), m]));
    const episodeMap = new Map(episodes.map((ep) => [ep._id.toString(), ep]));
    const seriesMap = new Map(seriesDocs.map((s) => [s._id.toString(), s]));

    const items = [];

    for (const rec of records) {
      const idStr = rec.videoId?.toString();
      if (!idStr) continue;

      const isEpisode = String(rec.contentType).toLowerCase() === 'episode';

      if (isEpisode) {
        const ep = episodeMap.get(idStr);
        if (!ep) continue;

        const parentSeries = seriesMap.get(ep.seriesId?.toString());
        const enrichedMedia = {
          ...ep,
          title: parentSeries
            ? `${parentSeries.title} • S${ep.seasonNumber}:E${ep.episodeNumber} — ${ep.title}`
            : `S${ep.seasonNumber}:E${ep.episodeNumber} — ${ep.title}`,
          thumbnailUrl:
            ep.thumbnailUrl || parentSeries?.bannerUrl || parentSeries?.posterUrl || '',
        };

        items.push({
          ...rec,
          contentType: 'episode',
          seriesId: ep.seriesId,
          media: enrichedMedia,
          videoId: enrichedMedia,
        });
      } else {
        const movie = movieMap.get(idStr);
        if (!movie) continue;

        items.push({
          ...rec,
          contentType: 'movie',
          media: movie,
          videoId: movie,
        });
      }
    }

    res.status(200).json({
      count: items.length,
      items,
      continueWatching: items,
    });
  } catch (error) {
    console.error('Error fetching continue watching:', error);
    res.status(500).json({ message: 'Failed to load Continue Watching' });
  }
};

export const saveProgress = syncProgress;
export const getProgress = getVideoProgress;
