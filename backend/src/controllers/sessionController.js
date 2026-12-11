import Session from '../models/Session.js';
import User from '../models/User.js';

// GET /api/sessions - List active sessions and recent login history for the current user
export const getMySessions = async (req, res) => {
  try {
    const now = new Date();
    const [activeSessions, recentSessions] = await Promise.all([
      Session.find({
        userId: req.user._id,
        isActive: true,
        expiresAt: { $gt: now },
      })
        .select('-deviceFingerprint')
        .sort({ lastActivityAt: -1 }),
      Session.find({ userId: req.user._id })
        .select('-deviceFingerprint')
        .sort({ loginAt: -1 })
        .limit(15),
    ]);

    const formatSession = (s) => ({
      ...s.toObject(),
      isCurrent: req.sessionId === s._id.toString(),
    });

    res.json({
      sessions: activeSessions.map(formatSession),
      recentHistory: recentSessions.map(formatSession),
      securityAlertsEnabled: req.user?.securityAlertsEnabled !== false,
    });
  } catch (error) {
    console.error('Get sessions error:', error);
    res.status(500).json({ message: 'Failed to load active sessions' });
  }
};

// PATCH /api/sessions/alert-preference - Enable/disable new-device security alert emails
export const updateAlertPreference = async (req, res) => {
  try {
    const { securityAlertsEnabled } = req.body;
    if (typeof securityAlertsEnabled !== 'boolean') {
      return res.status(400).json({ message: 'securityAlertsEnabled boolean is required' });
    }

    const updated = await User.findByIdAndUpdate(
      req.user._id,
      { $set: { securityAlertsEnabled } },
      { new: true }
    ).select('securityAlertsEnabled');

    res.json({
      message: `Security alert emails ${updated.securityAlertsEnabled ? 'enabled' : 'disabled'}`,
      securityAlertsEnabled: updated.securityAlertsEnabled,
    });
  } catch (error) {
    console.error('Update alert preference error:', error);
    res.status(500).json({ message: 'Failed to update security alert preference' });
  }
};

// DELETE /api/sessions/:sessionId - Revoke a single device session
export const revokeSession = async (req, res) => {
  try {
    const { sessionId } = req.params;
    const session = await Session.findOne({ _id: sessionId, userId: req.user._id });

    if (!session) {
      return res.status(404).json({ message: 'Session not found' });
    }

    session.isActive = false;
    session.logoutAt = new Date();
    await session.save();

    res.json({
      message: 'Session revoked',
      revokedCurrent: req.sessionId === session._id.toString(),
    });
  } catch (error) {
    console.error('Revoke session error:', error);
    res.status(500).json({ message: 'Failed to revoke session' });
  }
};

// DELETE /api/sessions - Log out of all other devices (or all devices if ?includeCurrent=true)
export const revokeAllOtherSessions = async (req, res) => {
  try {
    const includeCurrent = req.query.includeCurrent === 'true';
    const filter = { userId: req.user._id, isActive: true };

    if (!includeCurrent && req.sessionId) {
      filter._id = { $ne: req.sessionId };
    }

    const result = await Session.updateMany(filter, {
      isActive: false,
      logoutAt: new Date(),
    });

    res.json({
      message: includeCurrent
        ? 'Logged out of all devices'
        : 'Logged out of all other devices',
      revokedCount: result.modifiedCount,
    });
  } catch (error) {
    console.error('Revoke all sessions error:', error);
    res.status(500).json({ message: 'Failed to revoke sessions' });
  }
};
