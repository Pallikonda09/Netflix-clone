import Profile from '../models/Profile.js';

const getAuthUserId = (req) => req.user?._id || req.user?.id || req.user?.userId;

// GET /api/profiles - Load all profiles for the logged-in user
export const getProfiles = async (req, res) => {
  try {
    const userId = getAuthUserId(req);
    let profiles = await Profile.find({ userId }).sort({ createdAt: 1 });

    // Auto-create a default profile if this account has none yet
    if (profiles.length === 0) {
      const defaultProfile = await Profile.create({
        userId,
        name: req.user?.name || 'Main Profile',
        isKidsProfile: false,
        maturityLevel: 'R',
      });
      profiles = [defaultProfile];
    }

    res.json({ profiles });
  } catch (error) {
    console.error('Error fetching profiles:', error);
    res.status(500).json({ message: 'Failed to load profiles' });
  }
};

// POST /api/profiles - Create a new Regular or Kids profile
export const createProfile = async (req, res) => {
  try {
    const userId = getAuthUserId(req);
    const {
      name,
      avatarUrl = '',
      isKidsProfile = false,
      maturityLevel,
      preferredLanguage = 'English',
      genrePreferences = [],
    } = req.body;

    if (!name || !name.trim()) {
      return res.status(400).json({ message: 'Profile name is required' });
    }

    const profileCount = await Profile.countDocuments({ userId });
    if (profileCount >= 5) {
      return res.status(400).json({ message: 'Maximum of 5 profiles allowed per account' });
    }

    const safeMaturity = isKidsProfile
      ? 'PG'
      : ['G', 'PG', 'PG-13', 'R', 'NC-17'].includes(maturityLevel)
        ? maturityLevel
        : 'R';

    const profile = await Profile.create({
      userId,
      name: name.trim(),
      avatarUrl,
      isKidsProfile: Boolean(isKidsProfile),
      maturityLevel: safeMaturity,
      preferredLanguage,
      genrePreferences,
    });

    res.status(201).json({ profile });
  } catch (error) {
    console.error('Error creating profile:', error);
    res.status(500).json({ message: 'Failed to create profile' });
  }
};