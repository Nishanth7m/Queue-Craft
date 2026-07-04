const jwt = require('jsonwebtoken');
const logger = require('../config/logger');

const protect = (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      token = req.headers.authorization.split(' ')[1];
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'supersecretjwtkeyforqueuecraftproduction123!');
      
      // Inject business info into request
      req.business = {
        id: decoded.id,
        email: decoded.email
      };
      
      return next();
    } catch (error) {
      logger.warn(`JWT verification failed: ${error.message}`);
      return res.status(401).json({ success: false, message: 'Not authorized, token failed' });
    }
  }

  if (!token) {
    return res.status(401).json({ success: false, message: 'Not authorized, no token provided' });
  }
};

module.exports = { protect };
