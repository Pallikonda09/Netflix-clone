import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import jwt from 'jsonwebtoken';
import Series from '../models/Series.js';
import Season from '../models/Season.js';
import Episode from '../models/Episode.js';
import Progress from '../models/Progress.js';
import Profile from '../models/Profile.js';
import Session from '../models/Session.js';
import User from '../models/User.js';
import { verifyPlaybackEntitlement } from '../middleware/subscriptionMiddleware.js';
import { getFallbackVideoUrl } from '../utils/videoCatalogFallback.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const VIDEOS_DIR = path.join(__dirname, '../../videos');
const POSTERS_DIR = path.join(__dirname, '../../posters');

const getLocalVideoFiles = () => {
  const candidateDirs = [
    VIDEOS_DIR,
    path.join(__dirname, '../../uploads'),
    path.join(__dirname, '../../uploads/videos'),
    path.join(__dirname, '../../public/videos'),
  ];

  const files = [];
  const seenNames = new Set();

  for (const dir of candidateDirs) {
    if (fs.existsSync(dir)) {
      for (const entry of fs.readdirSync(dir)) {
        if (/\.(mp4|webm|mkv)$/i.test(entry) && !seenNames.has(entry)) {
          seenNames.add(entry);
          files.push({ name: entry, fullPath: path.join(dir, entry) });
        }
      }
    }
  }
  return files;
};

const resolveVideoPath = (fileName, idSeedStr = '') => {
  const localFiles = getLocalVideoFiles();
  if (localFiles.length === 0) return null;

  if (fileName && !/^https?:\/\//i.test(fileName)) {
    const safeName = path.basename(fileName.trim());
    const exactMatch = localFiles.find(
      (f) => f.name.toLowerCase() === safeName.toLowerCase()
    );
    if (exactMatch) return exactMatch.fullPath;
  }

  const hash = String(idSeedStr)
    .split('')
    .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);

  return localFiles[hash % localFiles.length]?.fullPath || localFiles[0].fullPath;
};

// GET /api/series - List TV series with optional genre, kids, search, drafts, and pagination
export const getAllSeries = async (req, res) => {
  try {
    const { genre, kids, search, includeDrafts, page, limit } = req.query;
    const filter = {};

    if (includeDrafts !== 'true' || req.user?.role !== 'admin') {
      filter.isPublished = { $ne: false };
    }
    if (genre && genre !== 'All') {
      filter.genres = genre;
    }
    if (kids === 'true') {
      filter.maturityRating = { $in: ['G', 'PG'] };
    }
    if (search && String(search).trim()) {
      filter.title = { $regex: String(search).trim(), $options: 'i' };
    }

    const totalItems = await Series.countDocuments(filter);

    if (page || limit) {
      const safePage = Math.max(1, parseInt(page, 10) || 1);
      const safeLimit = Math.min(50, Math.max(1, parseInt(limit, 10) || 12));
      const totalPages = Math.max(1, Math.ceil(totalItems / safeLimit));
      const boundedPage = Math.min(safePage, totalPages);

      const seriesList = await Series.find(filter)
        .sort({ createdAt: -1 })
        .skip((boundedPage - 1) * safeLimit)
        .limit(safeLimit)
        .lean();

      return res.json({
        series: seriesList,
        page: boundedPage,
        limit: safeLimit,
        totalItems,
        totalPages,
        hasMore: boundedPage < totalPages,
      });
    }

    const seriesList = await Series.find(filter).sort({ createdAt: -1 }).lean();
    res.json({ series: seriesList, totalItems });
  } catch (error) {
    console.error('Error fetching series list:', error);
    res.status(500).json({ message: 'Failed to load TV series' });
  }
};

// GET /api/series/:seriesId - Get series details, grouped seasons/episodes, and optional profile progress
export const getSeriesById = async (req, res) => {
  try {
    const { seriesId } = req.params;
    const { profileId, includeDrafts } = req.query;
    const isAdminView = includeDrafts === 'true' && req.user?.role === 'admin';

    const series = await Series.findById(seriesId).lean();
    if (!series || (!isAdminView && series.isPublished === false)) {
      return res.status(404).json({ message: 'Series not found' });
    }

    let profile = null;
    if (profileId) {
      const userId = req.user?._id || req.user?.id;
      profile = await Profile.findOne({ _id: profileId, userId }).lean();
      if (!profile) {
        return res.status(403).json({ message: 'Unauthorized profile access' });
      }
      if (profile.isKidsProfile && !['G', 'PG'].includes(series.maturityRating)) {
        return res.status(403).json({ message: 'Restricted on Kids profiles' });
      }
    }

    const episodeFilter = isAdminView
      ? { seriesId }
      : { seriesId, isPublished: { $ne: false } };

    const [seasons, episodes] = await Promise.all([
      Season.find({ seriesId }).sort({ seasonNumber: 1 }).lean(),
      Episode.find(episodeFilter).sort({ seasonNumber: 1, episodeNumber: 1 }).lean(),
    ]);

    let progressMap = new Map();
    if (profile && episodes.length > 0) {
      const episodeIds = episodes.map((ep) => ep._id);
      const records = await Progress.find({
        profileId: profile._id,
        videoId: { $in: episodeIds },
      }).lean();
      progressMap = new Map(records.map((r) => [r.videoId.toString(), r]));
    }

    const enrichedEpisodes = episodes.map((ep) => ({
      ...ep,
      progress: progressMap.get(ep._id.toString()) || null,
    }));

    const seasonsWithEpisodes = seasons.map((season) => ({
      ...season,
      episodes: enrichedEpisodes.filter(
        (ep) => ep.seasonId.toString() === season._id.toString()
      ),
    }));

    res.json({
      series,
      seasons: seasonsWithEpisodes,
      totalEpisodes: enrichedEpisodes.length,
    });
  } catch (error) {
    console.error('Error fetching series details:', error);
    res.status(500).json({ message: 'Failed to load series details' });
  }
};

// GET /api/series/episodes/:episodeId/stream - HTTP 206 byte-range episode streaming
export const streamEpisode = async (req, res) => {
  try {
    const token =
      req.query?.token ||
      (req.headers.authorization?.startsWith('Bearer ')
        ? req.headers.authorization.split(' ')[1]
        : null);

    if (!token) {
      return res.status(401).json({ message: 'Not authorized, no token provided' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.sessionId) {
      const session = await Session.findById(decoded.sessionId);
      if (!session || !session.isActive || new Date(session.expiresAt) < new Date()) {
        return res.status(401).json({ message: 'Session expired or revoked' });
      }
    }

    const userId = decoded.userId || decoded.id || decoded._id;
    const streamUser = userId ? await User.findById(userId).select('-password') : null;
    if (!streamUser) {
      return res.status(401).json({ message: 'User account not found' });
    }

    const episode = await Episode.findById(req.params.episodeId);
    if (!episode) {
      return res.status(404).json({ message: 'Episode not found' });
    }

    const parentSeries = await Series.findById(episode.seriesId).select('isFeatured').lean();
    const entitlement = await verifyPlaybackEntitlement({
      user: streamUser,
      isPremiumContent: Boolean(parentSeries?.isFeatured),
    });
    if (!entitlement.allowed) {
      return res.status(entitlement.status).json({
        code: entitlement.code,
        message: entitlement.message,
      });
    }
    res.setHeader('X-Stream-Max-Quality', entitlement.maxQuality || '720p');

    if (req.query.fallback !== 'true' && /^https?:\/\//i.test(episode.videoFileName)) {
      return res.redirect(302, episode.videoFileName.trim());
    }

    const videoPath = resolveVideoPath(episode.videoFileName, episode._id);
    if (!videoPath || !fs.existsSync(videoPath)) {
      // Cloud/Render deployment without backend/videos/: redirect to public HTTPS MP4 fallback
      return res.redirect(302, getFallbackVideoUrl(episode.videoFileName, episode._id));
    }

    const stat = fs.statSync(videoPath);
    const fileSize = stat.size;
    const range = req.headers.range;

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const requestedEnd = parts[1] ? parseInt(parts[1], 10) : NaN;
      const end = !Number.isNaN(requestedEnd)
        ? Math.min(requestedEnd, fileSize - 1)
        : Math.min(start + 10 ** 6, fileSize - 1);

      if (Number.isNaN(start) || start < 0 || start >= fileSize || end < start) {
        return res
          .status(416)
          .set('Content-Range', `bytes */${fileSize}`)
          .json({ message: 'Requested range not satisfiable' });
      }

      const chunkSize = end - start + 1;
      const file = fs.createReadStream(videoPath, { start, end });
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunkSize,
        'Content-Type': 'video/mp4',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      });
      file.pipe(res);
    } else {
      res.writeHead(200, {
        'Accept-Ranges': 'bytes',
        'Content-Length': fileSize,
        'Content-Type': 'video/mp4',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      });
      fs.createReadStream(videoPath).pipe(res);
    }
  } catch (error) {
    console.error('Episode stream error:', error.message);
    res.status(401).json({ message: 'Unauthorized or failed to stream episode' });
  }
};

// POST /api/series - Create a new TV Series (Admin)
export const createSeries = async (req, res) => {
  try {
    const {
      title,
      description,
      genres = [],
      maturityRating = 'PG-13',
      language = 'English',
      releaseYear,
      posterUrl = '',
      bannerUrl = '',
      cast = [],
      isFeatured = false,
      isPublished = true,
    } = req.body;

    if (!title?.trim() || !description?.trim()) {
      return res.status(400).json({ message: 'Series title and description are required' });
    }

    const series = await Series.create({
      title: title.trim(),
      description: description.trim(),
      genres: Array.isArray(genres) ? genres : [],
      maturityRating,
      language,
      releaseYear: releaseYear || new Date().getFullYear(),
      posterUrl,
      bannerUrl,
      cast: Array.isArray(cast) ? cast : [],
      isFeatured: Boolean(isFeatured),
      isPublished: Boolean(isPublished),
    });

    res.status(201).json({ series });
  } catch (error) {
    console.error('Create series error:', error);
    res.status(500).json({ message: 'Failed to create series' });
  }
};

// PUT /api/series/:seriesId - Edit series metadata or publish status (Admin)
export const updateSeries = async (req, res) => {
  try {
    const { seriesId } = req.params;
    const allowed = [
      'title',
      'description',
      'genres',
      'maturityRating',
      'language',
      'releaseYear',
      'posterUrl',
      'bannerUrl',
      'cast',
      'isFeatured',
      'isPublished',
    ];

    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }
    if (updates.title !== undefined && !String(updates.title).trim()) {
      return res.status(400).json({ message: 'Series title cannot be empty' });
    }

    const series = await Series.findByIdAndUpdate(
      seriesId,
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!series) {
      return res.status(404).json({ message: 'Series not found' });
    }

    res.json({ message: 'Series updated', series });
  } catch (error) {
    console.error('Update series error:', error);
    res.status(500).json({ message: 'Failed to update series' });
  }
};

// POST /api/series/:seriesId/seasons - Add a Season to a Series (Admin)
export const createSeason = async (req, res) => {
  try {
    const { seriesId } = req.params;
    const { seasonNumber, title, description = '', releaseYear, posterUrl = '' } = req.body;

    const series = await Series.findById(seriesId);
    if (!series) {
      return res.status(404).json({ message: 'Series not found' });
    }

    if (!seasonNumber || Number(seasonNumber) < 1) {
      return res.status(400).json({ message: 'Valid seasonNumber (1 or greater) is required' });
    }

    const season = await Season.create({
      seriesId,
      seasonNumber: Number(seasonNumber),
      title: title?.trim() || `Season ${seasonNumber}`,
      description,
      releaseYear: releaseYear || series.releaseYear,
      posterUrl: posterUrl || series.posterUrl,
    });

    res.status(201).json({ season });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: 'This season number already exists for the series' });
    }
    console.error('Create season error:', error);
    res.status(500).json({ message: 'Failed to create season' });
  }
};

// PUT /api/series/:seriesId/seasons/:seasonId - Edit season details (Admin)
export const updateSeason = async (req, res) => {
  try {
    const { seriesId, seasonId } = req.params;
    const updates = {};
    if (req.body.title !== undefined) updates.title = String(req.body.title).trim();
    if (req.body.description !== undefined) updates.description = String(req.body.description);
    if (req.body.releaseYear !== undefined) updates.releaseYear = Number(req.body.releaseYear);
    if (req.body.posterUrl !== undefined) updates.posterUrl = String(req.body.posterUrl);

    const season = await Season.findOneAndUpdate(
      { _id: seasonId, seriesId },
      { $set: updates },
      { new: true }
    );
    if (!season) {
      return res.status(404).json({ message: 'Season not found' });
    }
    res.json({ message: 'Season updated', season });
  } catch (error) {
    console.error('Update season error:', error);
    res.status(500).json({ message: 'Failed to update season' });
  }
};

// DELETE /api/series/:seriesId/seasons/:seasonId - Safely delete a season and its episodes (Admin)
export const deleteSeason = async (req, res) => {
  try {
    const { seriesId, seasonId } = req.params;
    const season = await Season.findOne({ _id: seasonId, seriesId });
    if (!season) {
      return res.status(404).json({ message: 'Season not found' });
    }

    const episodes = await Episode.find({ seasonId }).select('_id').lean();
    const episodeIds = episodes.map((ep) => ep._id);

    await Promise.all([
      episodeIds.length ? Progress.deleteMany({ videoId: { $in: episodeIds } }) : Promise.resolve(),
      Episode.deleteMany({ seasonId }),
      Season.findByIdAndDelete(seasonId),
    ]);

    res.json({ message: 'Season and its episodes deleted' });
  } catch (error) {
    console.error('Delete season error:', error);
    res.status(500).json({ message: 'Failed to delete season' });
  }
};

// POST /api/series/:seriesId/seasons/:seasonId/episodes - Add an Episode to a Season (Admin)
export const createEpisode = async (req, res) => {
  try {
    const { seriesId, seasonId } = req.params;
    const {
      episodeNumber,
      title,
      description = '',
      duration = 0,
      videoFileName,
      thumbnailUrl = '',
      introStart = 0,
      introEnd = 15,
      isPublished = true,
    } = req.body;

    const season = await Season.findOne({ _id: seasonId, seriesId });
    if (!season) {
      return res.status(404).json({ message: 'Season not found for this series' });
    }

    if (!episodeNumber || !title?.trim() || !videoFileName?.trim()) {
      return res
        .status(400)
        .json({ message: 'episodeNumber, title, and videoFileName are required' });
    }

    const episode = await Episode.create({
      seriesId,
      seasonId,
      seasonNumber: season.seasonNumber,
      episodeNumber: Number(episodeNumber),
      title: title.trim(),
      description,
      duration: Number(duration) || 0,
      videoFileName: videoFileName.trim(),
      thumbnailUrl: thumbnailUrl || season.posterUrl,
      introStart: Math.max(0, Number(introStart) || 0),
      introEnd: Math.max(0, Number(introEnd) || 15),
      isPublished: Boolean(isPublished),
    });

    res.status(201).json({ episode });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Episode number already exists in this season' });
    }
    console.error('Create episode error:', error);
    res.status(500).json({ message: 'Failed to create episode' });
  }
};

// PUT /api/series/:seriesId/episodes/:episodeId - Edit episode metadata, intro markers, or publish state (Admin)
export const updateEpisode = async (req, res) => {
  try {
    const { seriesId, episodeId } = req.params;
    const allowed = [
      'episodeNumber',
      'title',
      'description',
      'duration',
      'videoFileName',
      'thumbnailUrl',
      'introStart',
      'introEnd',
      'isPublished',
    ];
    const updates = {};
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        updates[key] = req.body[key];
      }
    }

    const episode = await Episode.findOneAndUpdate(
      { _id: episodeId, seriesId },
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!episode) {
      return res.status(404).json({ message: 'Episode not found' });
    }

    res.json({ message: 'Episode updated', episode });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ message: 'Episode number already exists in this season' });
    }
    console.error('Update episode error:', error);
    res.status(500).json({ message: 'Failed to update episode' });
  }
};

// POST /api/series/seed - Quick sample TV Series
export const seedSampleSeries = async (req, res) => {
  try {
    const existing = await Series.findOne({ title: 'AI Future: 2045' });
    if (existing) {
      return res.json({ message: 'Sample series already exists', series: existing });
    }

    const localFiles = getLocalVideoFiles();
    const vid1 = localFiles[0]?.name || 'tears-of-steel.mp4';
    const vid2 = localFiles[1]?.name || vid1;
    const vid3 = localFiles[2]?.name || vid1;

    const series = await Series.create({
      title: 'AI Future: 2045',
      description:
        'In a hyper-connected metropolis, a rogue neural network uncovers hidden memories inside every citizen’s personal assistant.',
      genres: ['Sci-Fi', 'Thriller', 'Drama'],
      maturityRating: 'PG-13',
      language: 'English',
      releaseYear: 2026,
      posterUrl:
        'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=900&q=85',
      bannerUrl:
        'https://images.unsplash.com/photo-1550751827-4bd374c3f58b?auto=format&fit=crop&w=1400&q=85',
      isFeatured: true,
    });

    const [s1, s2] = await Season.create([
      { seriesId: series._id, seasonNumber: 1, title: 'Season 1: Awakening' },
      { seriesId: series._id, seasonNumber: 2, title: 'Season 2: Override' },
    ]);

    await Episode.create([
      {
        seriesId: series._id,
        seasonId: s1._id,
        seasonNumber: 1,
        episodeNumber: 1,
        title: 'The 9th Gate Protocol',
        description: 'An engineer detects an unauthorized signal echoing across the city grid.',
        duration: 120,
        videoFileName: vid1,
      },
      {
        seriesId: series._id,
        seasonId: s1._id,
        seasonNumber: 1,
        episodeNumber: 2,
        title: 'Ghost in the Cache',
        description: 'Deleted memory logs resurface inside offline home terminals.',
        duration: 120,
        videoFileName: vid2,
      },
      {
        seriesId: series._id,
        seasonId: s2._id,
        seasonNumber: 2,
        episodeNumber: 1,
        title: 'Zero Latency',
        description: 'The system begins predicting human decisions three minutes early.',
        duration: 120,
        videoFileName: vid3,
      },
    ]);

    res.status(201).json({ message: 'Sample series seeded successfully', series });
  } catch (error) {
    console.error('Seed series error:', error);
    res.status(500).json({ message: 'Failed to seed sample series' });
  }
};

// DELETE /api/series/:seriesId - Delete a series along with its seasons, episodes, and progress (Admin)
export const deleteSeries = async (req, res) => {
  try {
    const { seriesId } = req.params;
    const series = await Series.findById(seriesId);
    if (!series) {
      return res.status(404).json({ message: 'Series not found' });
    }

    const episodes = await Episode.find({ seriesId }).select('_id').lean();
    const episodeIds = episodes.map((ep) => ep._id);

    await Promise.all([
      episodeIds.length ? Progress.deleteMany({ videoId: { $in: episodeIds } }) : Promise.resolve(),
      Episode.deleteMany({ seriesId }),
      Season.deleteMany({ seriesId }),
      Series.findByIdAndDelete(seriesId),
    ]);

    res.json({ message: 'Series and all associated seasons/episodes deleted' });
  } catch (error) {
    console.error('Delete series error:', error);
    res.status(500).json({ message: 'Failed to delete series' });
  }
};

// DELETE /api/series/:seriesId/episodes/:episodeId - Delete a single episode (Admin)
export const deleteEpisode = async (req, res) => {
  try {
    const { seriesId, episodeId } = req.params;
    const episode = await Episode.findOneAndDelete({ _id: episodeId, seriesId });

    if (!episode) {
      return res.status(404).json({ message: 'Episode not found' });
    }

    await Progress.deleteMany({ videoId: episodeId });
    res.json({ message: 'Episode deleted' });
  } catch (error) {
    console.error('Delete episode error:', error);
    res.status(500).json({ message: 'Failed to delete episode' });
  }
};

// GET /api/series/local-videos - List all .mp4/.webm/.mkv files in backend/videos (Admin)
export const listLocalVideos = async (req, res) => {
  try {
    if (!fs.existsSync(VIDEOS_DIR)) {
      fs.mkdirSync(VIDEOS_DIR, { recursive: true });
    }
    const videos = fs
      .readdirSync(VIDEOS_DIR)
      .filter((entry) => /\.(mp4|webm|mkv)$/i.test(entry));

    res.json({ videos });
  } catch (error) {
    console.error('List local videos error:', error);
    res.status(500).json({ message: 'Failed to list video files' });
  }
};

// POST /api/series/upload-video?fileName=my-video.mp4 - Upload a video file into backend/videos (Admin)
export const uploadLocalVideo = async (req, res) => {
  try {
    if (!fs.existsSync(VIDEOS_DIR)) {
      fs.mkdirSync(VIDEOS_DIR, { recursive: true });
    }

    const rawName = String(req.query.fileName || `video-${Date.now()}.mp4`);
    const cleanedName = path
      .basename(rawName)
      .replace(/[^a-zA-Z0-9._-]/g, '-');

    const finalName = /\.(mp4|webm|mkv)$/i.test(cleanedName)
      ? cleanedName
      : `${cleanedName}.mp4`;

    const destPath = path.join(VIDEOS_DIR, finalName);
    const writeStream = fs.createWriteStream(destPath);

    req.pipe(writeStream);

    writeStream.on('finish', () => {
      res.status(201).json({
        message: 'Video uploaded successfully',
        fileName: finalName,
      });
    });

    writeStream.on('error', (err) => {
      console.error('Video write error:', err);
      res.status(500).json({ message: 'Failed to save uploaded video' });
    });
  } catch (error) {
    console.error('Upload local video error:', error);
    res.status(500).json({ message: 'Video upload failed' });
  }
};

// POST /api/series/upload-poster?fileName=poster.jpg - Upload a thumbnail/poster image into backend/posters (Admin)
export const uploadLocalPoster = async (req, res) => {
  try {
    if (!fs.existsSync(POSTERS_DIR)) {
      fs.mkdirSync(POSTERS_DIR, { recursive: true });
    }

    const rawName = String(req.query.fileName || `poster-${Date.now()}.jpg`);
    const cleanedName = path
      .basename(rawName)
      .replace(/[^a-zA-Z0-9._-]/g, '-');

    if (!/\.(jpg|jpeg|png|webp|gif|avif)$/i.test(cleanedName)) {
      return res.status(400).json({
        message: 'Invalid image format. Use .jpg, .jpeg, .png, .webp, .gif, or .avif',
      });
    }

    const finalName = `${Date.now()}-${cleanedName}`;
    const destPath = path.join(POSTERS_DIR, finalName);
    const writeStream = fs.createWriteStream(destPath);

    req.pipe(writeStream);

    writeStream.on('finish', () => {
      res.status(201).json({
        message: 'Thumbnail uploaded successfully',
        fileName: finalName,
        url: `/posters/${finalName}`,
      });
    });

    writeStream.on('error', (err) => {
      console.error('Poster write error:', err);
      res.status(500).json({ message: 'Failed to save uploaded thumbnail' });
    });
  } catch (error) {
    console.error('Upload local poster error:', error);
    res.status(500).json({ message: 'Thumbnail upload failed' });
  }
};
