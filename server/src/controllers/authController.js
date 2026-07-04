const Business = require('../models/Business');
const jwt = require('jsonwebtoken');
const logger = require('../config/logger');

// Generate JWT Token
const generateToken = (id, email) => {
  return jwt.sign({ id, email }, process.env.JWT_SECRET || 'supersecretjwtkeyforqueuecraftproduction123!', {
    expiresIn: '30d',
  });
};

// @desc    Register a new business
// @route   POST /api/auth/register
// @access  Public
const registerBusiness = async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    const businessExists = await Business.findOne({ email });
    if (businessExists) {
      return res.status(400).json({ success: false, message: 'Business with this email already exists' });
    }

    const business = await Business.create({
      name,
      email,
      password,
    });

    if (business) {
      logger.info(`Business registered successfully: ${email}`);
      res.status(201).json({
        success: true,
        token: generateToken(business._id, business.email),
        business: {
          id: business._id,
          name: business.name,
          email: business.email,
        },
      });
    } else {
      res.status(400);
      throw new Error('Invalid business data');
    }
  } catch (error) {
    next(error);
  }
};

// @desc    Authenticate business & get token
// @route   POST /api/auth/login
// @access  Public
const loginBusiness = async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const business = await Business.findOne({ email });
    if (!business) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    const isMatch = await business.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password' });
    }

    logger.info(`Business logged in: ${email}`);
    res.status(200).json({
      success: true,
      token: generateToken(business._id, business.email),
      business: {
        id: business._id,
        name: business.name,
        email: business.email,
      },
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get current business profile
// @route   GET /api/auth/me
// @access  Private
const getMe = async (req, res, next) => {
  try {
    const business = await Business.findById(req.business.id).select('-password');
    if (!business) {
      return res.status(404).json({ success: false, message: 'Business not found' });
    }
    res.status(200).json({ success: true, business });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  registerBusiness,
  loginBusiness,
  getMe,
};
