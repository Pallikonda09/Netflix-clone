// // import jwt from 'jsonwebtoken';
// // import User from '../models/User.js';

// // export const protect = async (req, res, next) => {
// //   let token;

// //   // 1. Check if they handed the bouncer a pass (in the headers)
// //   if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
// //     try {
// //       // 2. Extract just the token part (remove the word "Bearer ")
// //       token = req.headers.authorization.split(' ')[1];

// //       // 3. Verify the token signature (is it a real VIP pass?)
// //       const decoded = jwt.verify(token, process.env.JWT_SECRET || 'fallback_secret_key_123');

// //       // 4. Attach the user's ID to the request so the next function knows who they are
// //       req.user = { id: decoded.userId };

// //       // 5. Let them in! (Move to the next function)
// //       next();
// //     } catch (error) {
// //       return res.status(401).json({ message: 'Not authorized, token failed or expired' });
// //     }
// //   } else {
// //     // No token provided at all
// //     return res.status(401).json({ message: 'Not authorized, no token provided' });
// //   }
// // };


// // // Add at the bottom of src/middleware/authMiddleware.js
// // export const adminOnly = async (req, res, next) => {
// //   try {
// //     const user = await User.findById(req.user.id);

// //     if (user && user.role === 'admin') {
// //       next(); // User is an admin, let them through
// //     } else {
// //       res.status(403).json({ message: 'Access denied: Admins only' });
// //     }
// //   } catch (error) {
// //     console.error('Admin check error:', error);
// //     res.status(500).json({ message: 'Server error checking permissions' });
// //   }
// // };




// import jwt from 'jsonwebtoken';
// import User from '../models/User.js';
// import Session from '../models/Session.js';

// export const protect = async (req, res, next) => {
//   try {
//     let token = null;

//     if (req.headers.authorization?.startsWith('Bearer ')) {
//       token = req.headers.authorization.split(' ')[1];
//     } else if (req.query?.token) {
//       token = req.query.token;
//     }

//     if (!token) {
//       return res.status(401).json({ message: 'Not authorized, no token provided' });
//     }

//     const decoded = jwt.verify(token, process.env.JWT_SECRET);
//     const userId = decoded.userId || decoded.id || decoded._id;

//     // Verify the device session has not been revoked
//     if (decoded.sessionId) {
//       const session = await Session.findById(decoded.sessionId);
//       if (!session || !session.isActive || new Date(session.expiresAt) < new Date()) {
//         return res.status(401).json({ message: 'Session expired or revoked. Please log in again.' });
//       }

//       // Throttle lastActivityAt updates to at most once every 60 seconds
//       if (Date.now() - new Date(session.lastActivityAt).getTime() > 60_000) {
//         session.lastActivityAt = new Date();
//         await session.save();
//       }

//       req.sessionId = session._id.toString();
//     }

//     const user = await User.findById(userId).select('-password');
//     if (!user) {
//       return res.status(401).json({ message: 'User account not found' });
//     }

//     req.user = user;
//     next();
//   } catch (error) {
//     console.error('Auth middleware error:', error.message);
//     return res.status(401).json({ message: 'Not authorized, invalid token' });
//   }
// };

// export const adminOnly = (req, res, next) => {
//   if (req.user && req.user.role === 'admin') {
//     return next();
//   }
//   return res.status(403).json({ message: 'Admin access required' });
// };



import jwt from 'jsonwebtoken';
import User from '../models/User.js';
import Session from '../models/Session.js';

export const protect = async (req, res, next) => {
  try {
    let token = null;

    if (req.headers.authorization?.startsWith('Bearer ')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.query?.token) {
      token = req.query.token;
    }

    if (!token) {
      return res.status(401).json({ message: 'Not authorized, no token provided' });
    }

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const userId = decoded.userId || decoded.id || decoded._id;

    // Verify the device session has not been revoked
    if (decoded.sessionId) {
      const session = await Session.findById(decoded.sessionId);
      if (!session || !session.isActive || new Date(session.expiresAt) < new Date()) {
        return res.status(401).json({ message: 'Session expired or revoked. Please log in again.' });
      }

      // Throttle lastActivityAt updates to at most once every 60 seconds
      if (Date.now() - new Date(session.lastActivityAt).getTime() > 60_000) {
        session.lastActivityAt = new Date();
        await session.save();
      }

      req.sessionId = session._id.toString();
    }

    const user = await User.findById(userId).select('-password');
    if (!user) {
      return res.status(401).json({ message: 'User account not found' });
    }

    req.user = user;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error.message);
    return res.status(401).json({ message: 'Not authorized, invalid token' });
  }
};

export const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    return next();
  }
  return res.status(403).json({ message: 'Admin access required' });
};