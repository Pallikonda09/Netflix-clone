import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Session from '../models/Session.js';
import LoginAttempt from '../models/LoginAttempt.js';
import { extractDeviceContext } from '../utils/deviceHelper.js';
import {
  sendWelcomeEmail,
  sendNewDeviceAlertEmail,
  sendPasswordChangedEmail,
} from '../services/emailService.js';

const SESSION_DAYS = 7;

const signAuthToken = (user, sessionId) =>
  jwt.sign(
    {
      userId: user._id,
      sessionId,
      role: user.role || 'user',
    },
    process.env.JWT_SECRET,
    { expiresIn: `${SESSION_DAYS}d` }
  );

// Check if User model already has a pre-save password hash hook to avoid double hashing
const hasPreSavePasswordHook = () =>
  Boolean(User.schema?.s?.hooks?._pres?.get('save')?.length);

// POST /api/auth/register
export const registerUser = async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name?.trim() || !email?.trim() || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(400).json({ message: 'Email is already registered' });
    }

    const passwordToSave = hasPreSavePasswordHook()
      ? password
      : await bcrypt.hash(password, 10);

    const user = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: passwordToSave,
    });

    const device = extractDeviceContext(req);
    const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);

    const session = await Session.create({
      userId: user._id,
      ...device,
      expiresAt,
      isActive: true,
    });

    const token = signAuthToken(user, session._id);

    // Send Welcome Email asynchronously (duplicate-safe)
    sendWelcomeEmail(user).catch((err) =>
      console.error('Welcome email background error:', err.message)
    );

    res.status(201).json({
      token,
      sessionId: session._id,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role || 'user',
        securityAlertsEnabled: user.securityAlertsEnabled !== false,
      },
    });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ message: 'Registration failed' });
  }
};

// POST /api/auth/login
export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ message: 'Email and password are required' });
    }

    const normalizedEmail = email.toLowerCase().trim();
    const device = extractDeviceContext(req);

    // Check failed login attempts in the last 15 minutes
    const recentFailures = await LoginAttempt.countDocuments({ email: normalizedEmail });
    if (recentFailures >= 8) {
      return res.status(429).json({
        message: 'Too many failed login attempts. Please wait 15 minutes and try again.',
      });
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      await LoginAttempt.create({ email: normalizedEmail, ipAddress: device.ipAddress });
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    const isMatch =
      typeof user.matchPassword === 'function'
        ? await user.matchPassword(password)
        : await bcrypt.compare(password, user.password);

    if (!isMatch) {
      await LoginAttempt.create({ email: normalizedEmail, ipAddress: device.ipAddress });
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    // Clear failed attempts on successful authentication
    await LoginAttempt.deleteMany({ email: normalizedEmail });

    // Determine if this device/browser/OS fingerprint is new or followed failed bursts
    const knownDevice = await Session.findOne({
      userId: user._id,
      deviceFingerprint: device.deviceFingerprint,
    });

    const isNewDevice = !knownDevice;
    const hadFailedBurst = recentFailures >= 3;
    const isSuspicious = isNewDevice || hadFailedBurst;
    const suspiciousReason = hadFailedBurst
      ? `Successful login after ${recentFailures} failed attempts`
      : isNewDevice
        ? `First sign-in from ${device.browser} on ${device.os}`
        : '';

    const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
    const session = await Session.create({
      userId: user._id,
      ...device,
      expiresAt,
      isActive: true,
      isSuspicious,
      suspiciousReason,
    });

    const token = signAuthToken(user, session._id);

    // Send security alert email only on new device or failed-attempt burst (VPN-safe)
    if (isSuspicious && user.securityAlertsEnabled !== false) {
      sendNewDeviceAlertEmail(user, session).catch((err) =>
        console.error('New device alert email error:', err.message)
      );
    }

    res.json({
      token,
      sessionId: session._id,
      user: {
        _id: user._id,
        name: user.name,
        email: user.email,
        role: user.role || 'user',
        securityAlertsEnabled: user.securityAlertsEnabled !== false,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ message: 'Login failed' });
  }
};

// POST /api/auth/logout
export const logoutUser = async (req, res) => {
  try {
    if (req.sessionId) {
      await Session.findByIdAndUpdate(req.sessionId, {
        isActive: false,
        logoutAt: new Date(),
      });
    }
    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    console.error('Logout error:', error);
    res.status(500).json({ message: 'Failed to log out' });
  }
};

// PUT /api/auth/change-password
export const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword || newPassword.length < 6) {
      return res.status(400).json({
        message: 'Current password and a new password (min 6 characters) are required',
      });
    }

    const user = await User.findById(req.user._id);
    const isMatch =
      typeof user.matchPassword === 'function'
        ? await user.matchPassword(currentPassword)
        : await bcrypt.compare(currentPassword, user.password);

    if (!isMatch) {
      return res.status(401).json({ message: 'Current password is incorrect' });
    }

    user.password = hasPreSavePasswordHook()
      ? newPassword
      : await bcrypt.hash(newPassword, 10);
    await user.save();

    // Revoke all other active sessions for account safety
    if (req.sessionId) {
      await Session.updateMany(
        { userId: user._id, _id: { $ne: req.sessionId }, isActive: true },
        { isActive: false, logoutAt: new Date() }
      );
    }

    const device = extractDeviceContext(req);
    sendPasswordChangedEmail(user, device).catch((err) =>
      console.error('Password changed email error:', err.message)
    );

    res.json({ message: 'Password updated and other sessions logged out' });
  } catch (error) {
    console.error('Change password error:', error);
    res.status(500).json({ message: 'Failed to update password' });
  }
};