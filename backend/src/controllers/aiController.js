import Progress from '../models/Progress.js';
import Movie from '../models/Movie.js';

// Personalized "Because You Watched" recommendations
export const getPersonalizedRecommendations = async (req, res) => {

  try {
    const userId = req.user.id;

    // 1. Fetch the user's watch history with full movie details
    const history = await Progress.find({ userId }).populate('videoId');

    // Filter out any deleted or invalid movie references
    const watchedMovies = history
      .map(item => item.videoId)
      .filter(movie => movie !== null);

    // If the user hasn't watched anything yet, return the newest movies as fallback
    if (watchedMovies.length === 0) {
      const fallbackMovies = await Movie.find().sort({ createdAt: -1 }).limit(5);
      return res.status(200).json({
        reason: 'Popular on the platform',
        recommendations: fallbackMovies
      });
         
      

      
    }

    

    // 2. Collect watched movie IDs and count favorite genres
    const watchedIds = watchedMovies.map(movie => movie._id);
    const genreCounts = {};

    watchedMovies.forEach(movie => {
      genreCounts[movie.genre] = (genreCounts[movie.genre] || 0) + 1;
    });

    // Sort genres from most watched to least watched
    const topGenres = Object.keys(genreCounts).sort(
      (a, b) => genreCounts[b] - genreCounts[a]
    );

    // 3. Find unwatched movies in those top genres
    const recommendations = await Movie.find({
      _id: { $nin: watchedIds },     // Exclude movies already watched
      genre: { $in: topGenres }      // Match user's favorite genres
    }).limit(10);

    res.status(200).json({
      favoriteGenre: topGenres[0],
      reason: `Because you watched ${topGenres[0]} movies`,
      count: recommendations.length,
      recommendations
    });
  } catch (error) {
    console.error('Error generating recommendations:', error);
    res.status(500).json({ message: 'Server error generating recommendations' });
  }
};


// AI Mood-Based Search using LLM
export const moodSearch = async (req, res) => {
  try {
    const { prompt } = req.body;

    if (!prompt || prompt.trim() === '') {
      return res.status(400).json({ message: 'Please provide a mood or search prompt' });
    }

    if (!process.env.GROQ_API_KEY) {
      return res.status(500).json({ message: 'GROQ_API_KEY is missing in .env' });
    }

    // 1. Fetch all available movies from MongoDB
    const movies = await Movie.find();
    if (movies.length === 0) {
      return res.status(200).json({ prompt, recommendations: [] });
    }

    // 2. Create a lightweight catalog summary for the LLM
    const catalogSummary = movies.map(m => ({
      id: m._id.toString(),
      title: m.title,
      genre: m.genre,
      releaseYear: m.releaseYear,
      description: m.description
    }));

    // 3. Ask the LLM to match movies to the user's mood and return strict JSON
    const response = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
        'Content-Type': 'application/json'
      },
       body: JSON.stringify({
        model: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
        response_format: { type: 'json_object' },
        messages: [
          {
            role: 'system',
            content: `You are a AdiCinemas movie recommender. Given a user's mood prompt and a JSON catalog of available movies, select ONLY the matching movies from the catalog. Return valid JSON in this exact format: { "matches": [ { "movieId": "exact_id_from_catalog", "reason": "Short 1-sentence reason why this fits their mood" } ] }. If nothing fits, return { "matches": [] }.`
          },
          {
            role: 'user',
            content: `User Mood: "${prompt}"\n\nMovie Catalog: ${JSON.stringify(catalogSummary)}`
          }
        ]
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('Groq API error:', data);
      return res.status(502).json({ message: 'AI service error', details: data.error?.message });
    }

    // 4. Parse AI JSON and attach full MongoDB movie objects (thumbnails, filenames, etc.)
    const parsed = JSON.parse(data.choices[0].message.content);
    const matches = parsed.matches || [];

    const recommendations = matches
      .map(match => {
        const movieDoc = movies.find(m => m._id.toString() === match.movieId);
        if (!movieDoc) return null;
        return {
          movie: movieDoc,
          aiReason: match.reason
        };
      })
      .filter(item => item !== null);

    res.status(200).json({
      prompt,
      count: recommendations.length,
      recommendations
    });
  } catch (error) {
    console.error('Error in AI mood search:', error);
    res.status(500).json({ message: 'Server error during AI mood search' });
  }
};

