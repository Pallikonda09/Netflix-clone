import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import {UAParser} from 'ua-parser-js'; // This reads the browser/device info
import User from '../models/User.js';
import Session from '../models/Session.js';

// --- REGISTRATION (Already working!) ---
export const registerUser = async (req, res) => {
  try {
    const { email, password } = req.body;
    const existingUser = await User.findOne({ email });
    if (existingUser) return res.status(400).json({ message: 'User already exists' });

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const newUser = await User.create({ email, password: hashedPassword });
    res.status(201).json({ message: 'User registered successfully!' });
  } catch (error) {
    res.status(500).json({ message: 'Server error' });
  }
};

// --- LOGIN (New!) ---
export const loginUser = async (req, res) => {
  try {
    const { email, password } = req.body;

    // 1. Check if user exists
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    // 2. Check if password matches
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ message: 'Invalid email or password' });
    }

    // 3. Extract Device & OS Info (For Task 3)
    const parser = new UAParser(req.headers['user-agent']);
    const browser = parser.getBrowser().name || 'Unknown Browser';
    const os = parser.getOS().name || 'Unknown OS';
    const deviceType = parser.getDevice().type || 'Desktop'; 
    const ipAddress = req.headers['x-forwarded-for'] || req.socket.remoteAddress;

    // 4. Save this login session to MongoDB
    const session = await Session.create({
      userId: user._id,
      deviceType,
      browser,
      os,
      ipAddress
    });

    // 5. Generate the JWT (The VIP Pass)
    const token = jwt.sign(
      { userId: user._id, sessionId: session._id, role: user.role },
      process.env.JWT_SECRET || 'fallback_secret_key_123', 
      { expiresIn: '7d' } // Pass expires in 7 days
    );

    // 6. Send success response back to Thunder Client / Frontend
    res.status(200).json({
      message: 'Login successful!',
      token: token,
      user: { id: user._id, email: user.email }
    });

  } catch (error) {
    console.error('Login Error:', error);
    res.status(500).json({ message: 'Server error during login' });
  }
};