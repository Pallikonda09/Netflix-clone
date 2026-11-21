import Movie from '../models/Movie.js';

// 1. Add a new movie to the database
export const addMovie = async (req, res) => {
  try {
    const newMovie = await Movie.create(req.body);
    res.status(201).json({
      message: 'Movie added to catalog!',
      movie: newMovie
    });
  } catch (error) {
    console.error('Error adding movie:', error);
    res.status(500).json({ message: 'Server error adding movie' });
  }
};

// 2. Get all movies OR filter by search/genre
export const getMovies = async (req, res) => {
  try {
    // Grab optional query parameters from the URL (e.g., ?search=dark&genre=Action)
    const { search, genre } = req.query;
    
    // Build a dynamic MongoDB filter object
    let query = {};

    if (search) {
      // $regex matches partial words; 'i' makes it case-insensitive
      query.title = { $regex: search, $options: 'i' };
    }

    if (genre) {
      query.genre = { $regex: genre, $options: 'i' };
    }

    const movies = await Movie.find(query);
    res.status(200).json({
      count: movies.length,
      movies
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


// 4. Delete a movie by ID (Admin only)
export const deleteMovie = async (req, res) => {
  try {
    const movie = await Movie.findByIdAndDelete(req.params.id);

    if (!movie) {
      return res.status(404).json({ message: 'Movie not found' });
    }

    res.status(200).json({ message: 'Movie deleted successfully!' });
  } catch (error) {
    console.error('Error deleting movie:', error);
    res.status(500).json({ message: 'Server error deleting movie' });
  }
};