const express = require('express');
const { body } = require('express-validator');
const { registerBusiness, loginBusiness, getMe } = require('../controllers/authController');
const { handleValidationErrors } = require('../middleware/validation');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.post(
  '/register',
  [
    body('name').notEmpty().withMessage('Business name is required').trim(),
    body('email').isEmail().withMessage('Please provide a valid email').normalizeEmail(),
    body('password').isLength({ min: 6 }).withMessage('Password must be at least 6 characters long'),
  ],
  handleValidationErrors,
  registerBusiness
);

router.post(
  '/login',
  [
    body('email').isEmail().withMessage('Please provide a valid email').normalizeEmail(),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  handleValidationErrors,
  loginBusiness
);

router.get('/me', protect, getMe);

module.exports = router;
