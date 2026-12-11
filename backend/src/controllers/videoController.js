import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Progress from '../models/Progress.js';
import Movie from '../models/Movie.js';
import { verifyPlaybackEntitlement } from '../middleware/subscriptionMiddleware.js';
import { getFallbackVideoUrl } from '../utils/videoCatalogFallback.js';

// ES Module trick to get the current directory
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const streamVideo = async (req, res) => {
  try {
    // 1. Get the movieId from the URL and find the movie in MongoDB
    const { movieId } = req.params;
    const movie = await Movie.findById(movieId);

    if (!movie) {
      return res.status(404).json({ message: 'Movie not found in catalog' });
    }

    const entitlement = await verifyPlaybackEntitlement({
      user: req.user,
      isPremiumContent: Boolean(movie.isFeatured),
    });
    if (!entitlement.allowed) {
      return res.status(entitlement.status).json({
        code: entitlement.code,
        message: entitlement.message,
      });
    }
    res.setHeader('X-Stream-Max-Quality', entitlement.maxQuality || '720p');

    const rawVideoRef = movie.videoFileName || movie.fileName || movie.videoUrl || '';

    // 2. Redirect to external CDN only when fallback=true is NOT requested
    if (req.query.fallback !== 'true' && /^https?:\/\//i.test(rawVideoRef)) {
      return res.redirect(302, rawVideoRef.trim());
    }

    // 3. Scan backend/videos for available local video files
    const videosDir = path.join(__dirname, '../../videos');
    const localVideoFiles = fs.existsSync(videosDir)
      ? fs.readdirSync(videosDir).filter((file) => /\.(mp4|webm|mkv)$/i.test(file))
      : [];

    if (localVideoFiles.length === 0) {
      // Cloud/Render deployment without backend/videos/: redirect to public HTTPS MP4 fallback
      return res.redirect(302, getFallbackVideoUrl(rawVideoRef, movieId));
    }

    // 4. Use exact local filename if present, otherwise alternate across available local files
    let videoPath = '';
    if (rawVideoRef && !/^https?:\/\//i.test(rawVideoRef)) {
      const safeName = path.basename(rawVideoRef);
      const exactPath = path.join(videosDir, safeName);
      if (fs.existsSync(exactPath)) {
        videoPath = exactPath;
      }
    }

    if (!videoPath) {
      const idSeed = String(movieId)
        .split('')
        .reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      const chosenFile = localVideoFiles[idSeed % localVideoFiles.length];
      videoPath = path.join(videosDir, chosenFile);
    }

    // 5. Get file size and handle HTTP 206 Range streaming
    const videoStat = fs.statSync(videoPath);
    const fileSize = videoStat.size;
    const videoRange = req.headers.range;

    if (videoRange) {
      const parts = videoRange.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const CHUNK_SIZE = 10 ** 6; // 1MB
      const requestedEnd = parts[1] ? parseInt(parts[1], 10) : NaN;
      const end = !Number.isNaN(requestedEnd)
        ? Math.min(requestedEnd, fileSize - 1)
        : Math.min(start + CHUNK_SIZE, fileSize - 1);

      if (Number.isNaN(start) || start < 0 || start >= fileSize || end < start) {
        return res
          .status(416)
          .set('Content-Range', `bytes */${fileSize}`)
          .json({ message: 'Requested range not satisfiable' });
      }

      const contentLength = end - start + 1;

      const headers = {
        'Content-Range': `bytes ${start}-${end}/${fileSize}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': contentLength,
        'Content-Type': 'video/mp4',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      };

      res.writeHead(206, headers);
      fs.createReadStream(videoPath, { start, end }).pipe(res);
    } else {
      const headers = {
        'Accept-Ranges': 'bytes',
        'Content-Length': fileSize,
        'Content-Type': 'video/mp4',
        'Cross-Origin-Resource-Policy': 'cross-origin',
      };

      res.writeHead(200, headers);
      fs.createReadStream(videoPath).pipe(res);
    }
  } catch (error) {
    console.error('Error streaming video:', error);
    res.status(500).json({ message: 'Invalid movie ID or server error' });
  }
};

export const saveProgress = async (req, res) => {
  try {
    const { videoId, timestamp } = req.body;
    const userId = req.user.id;

    let progress = await Progress.findOne({ userId, videoId });

    if (progress) {
      progress.timestamp = timestamp;
      await progress.save();
    } else {
      progress = await Progress.create({ userId, videoId, timestamp });
    }

    res.status(200).json({ message: 'Progress saved!', timestamp: progress.timestamp });
  } catch (error) {
    console.error('Error saving progress:', error);
    res.status(500).json({ message: 'Server error saving progress' });
  }
};

export const getProgress = async (req, res) => {
  try {
    const { videoId } = req.params;
    const userId = req.user.id;

    const progress = await Progress.findOne({ userId, videoId });
    const timestamp = progress ? progress.timestamp : 0;

    res.status(200).json({ timestamp });
  } catch (error) {
    console.error('Error fetching progress:', error);
    res.status(500).json({ message: 'Server error fetching progress' });
  }
};

export const getContinueWatching = async (req, res) => {
  try {
    const userId = req.user.id;

    const continueWatching = await Progress.find({ userId })
      .populate('videoId')
      .sort({ updatedAt: -1 });

    const validMovies = continueWatching.filter((item) => item.videoId !== null);

    res.status(200).json({
      count: validMovies.length,
      continueWatching: validMovies,
    });
  } catch (error) {
    console.error('Error fetching continue watching:', error);
    res.status(500).json({ message: 'Server error fetching continue watching' });
  }
};