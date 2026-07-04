const express = require('express');
const { body, param } = require('express-validator');
const {
  joinQueue,
  getCustomerState,
  leaveQueue,
  getQueueLine,
  callNext,
  updateCustomerStatus,
  reorderQueue,
  getQueueHistory
} = require('../controllers/customerController');
const { handleValidationErrors } = require('../middleware/validation');
const { protect } = require('../middleware/auth');
const { joinQueueLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

// Public customer routes
router.post(
  '/join',
  joinQueueLimiter,
  [
    body('queueId').isMongoId().withMessage('Invalid Queue ID'),
    body('name').notEmpty().withMessage('Name is required').trim(),
    body('contact')
      .notEmpty().withMessage('Contact info (phone or email) is required')
      .trim()
      // Custom validation to accept both email and common phone number formats
      .custom((value) => {
        const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
        const isPhone = /^\+?[0-9]{7,15}$/.test(value.replace(/[-() ]/g, ''));
        if (!isEmail && !isPhone) {
          throw new Error('Contact must be a valid email or phone number');
        }
        return true;
      }),
    body('serviceType').notEmpty().withMessage('Service type is required').trim(),
  ],
  handleValidationErrors,
  joinQueue
);

router.get(
  '/session/:sessionToken',
  [param('sessionToken').isUUID().withMessage('Invalid session token format')],
  handleValidationErrors,
  getCustomerState
);

router.post(
  '/leave/:sessionToken',
  [param('sessionToken').isUUID().withMessage('Invalid session token format')],
  handleValidationErrors,
  leaveQueue
);

// Protected business dashboard routes
router.get('/queue/:queueId', protect, getQueueLine);
router.post('/queue/:queueId/next', protect, callNext);
router.put('/:entryId/status', protect, updateCustomerStatus);
router.put('/reorder', protect, reorderQueue);
router.get('/queue/:queueId/history', protect, getQueueHistory);

module.exports = router;
