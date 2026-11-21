import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import Progress from '../models/Progress.js';
import Movie from '../models/Movie.js';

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

    // 2. Build the path dynamically using the filename stored in MongoDB
    const videoPath = path.join(__dirname, '../../videos', movie.videoFileName);

    // 3. Check if the physical video file exists on disk
    if (!fs.existsSync(videoPath)) {
      return res.status(404).json({ message: 'Video file not found on server' });
    }

    // 4. Get file size and handle HTTP Range streaming
    const videoStat = fs.statSync(videoPath);
    const fileSize = videoStat.size;
    const videoRange = req.headers.range;

    if (videoRange) {
      const parts = videoRange.replace(/bytes=/, "").split("-");
      const start = parseInt(parts[0], 10);
      const CHUNK_SIZE = 10 ** 6; // 1MB
      const end = Math.min(start + CHUNK_SIZE, fileSize - 1);
      const contentLength = end - start + 1;

      const headers = {
        "Content-Range": `bytes ${start}-${end}/${fileSize}`,
        "Accept-Ranges": "bytes",
        "Content-Length": contentLength,
        "Content-Type": "video/mp4",
      };

      res.writeHead(206, headers);
      fs.createReadStream(videoPath, { start, end }).pipe(res);
    } else {
      const headers = {
        "Content-Length": fileSize,
        "Content-Type": "video/mp4",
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
    const userId = req.user.id; // Our bouncer gives us this!

    // Look to see if they already started watching this movie before
    let progress = await Progress.findOne({ userId, videoId });

    if (progress) {
      // If yes, just update the time
      progress.timestamp = timestamp;
      await progress.save();
    } else {
      // If no, create a new record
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
    // Get the videoId from the URL (e.g., /api/video/progress/test-movie-123)
    const { videoId } = req.params; 
    const userId = req.user.id;

    // Search for their saved progress
    const progress = await Progress.findOne({ userId, videoId });

    // If they have watched it before, send their timestamp. If not, send 0 (start from beginning).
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

    // Fetch all progress for this user, attach full movie details, newest first
    const continueWatching = await Progress.find({ userId })
      .populate('videoId')
      .sort({ updatedAt: -1 });

    // Filter out any old test records (like "test-movie-123") that don't match a real movie
    const validMovies = continueWatching.filter(item => item.videoId !== null);

    res.status(200).json({
      count: validMovies.length,
      continueWatching: validMovies
    });
  } catch (error) {
    console.error('Error fetching continue watching:', error);
    res.status(500).json({ message: 'Server error fetching continue watching' });
  }
};