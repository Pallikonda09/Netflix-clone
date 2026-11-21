import Session from '../models/Session.js';

export const getMySessions = async (req, res) => {
  try {
    // Search the database for all sessions belonging to this specific user
    const activeSessions = await Session.find({ userId: req.user.id });

    // Send the list back to the user
    res.status(200).json({
      message: 'Sessions retrieved successfully',
      count: activeSessions.length,
      sessions: activeSessions
    });
  } catch (error) {
    console.error('Error fetching sessions:', error);
    res.status(500).json({ message: 'Server error while fetching sessions' });
  }
};

export const revokeSession = async (req, res) => {
  try {
    // 1. Get the specific session ID from the URL (e.g., /api/sessions/12345)
    const { sessionId } = req.params;

    // 2. Find the session in the database
    // We also check req.user.id to ensure a user can only delete THEIR OWN sessions!
    const session = await Session.findOne({ _id: sessionId, userId: req.user.id });

    if (!session) {
      return res.status(404).json({ message: 'Session not found or not yours' });
    }

    // 3. Mark it as invalid (Remote Logout)
    session.isValid = false;
    await session.save();

    res.status(200).json({ message: 'Session revoked successfully!' });

  } catch (error) {
    console.error('Error revoking session:', error);
    res.status(500).json({ message: 'Server error while revoking session' });
  }
};