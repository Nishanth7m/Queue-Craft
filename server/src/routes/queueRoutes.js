const express = require('express');
const { body } = require('express-validator');
const {
  createQueue,
  getMyQueues,
  getQueueById,
  updateQueue,
  deleteQueue,
} = require('../controllers/queueController');
const { handleValidationErrors } = require('../middleware/validation');
const { protect } = require('../middleware/auth');

const router = express.Router();

router.post(
  '/',
  protect,
  [
    body('name').notEmpty().withMessage('Queue name is required').trim(),
    body('serviceTypes').isArray().withMessage('Service types must be an array'),
    body('serviceTypes.*.name').notEmpty().withMessage('Service type name is required').trim(),
    body('serviceTypes.*.avgDuration').isInt({ min: 1 }).withMessage('Duration must be a positive integer in minutes'),
  ],
  handleValidationErrors,
  createQueue
);

router.get('/', protect, getMyQueues);

router.get('/:id', getQueueById);

router.put(
  '/:id',
  protect,
  [
    body('name').optional().notEmpty().withMessage('Queue name cannot be empty').trim(),
    body('serviceTypes').optional().isArray().withMessage('Service types must be an array'),
    body('serviceTypes.*.name').optional().notEmpty().withMessage('Service type name is required').trim(),
    body('serviceTypes.*.avgDuration').optional().isInt({ min: 1 }).withMessage('Duration must be a positive integer in minutes'),
  ],
  handleValidationErrors,
  updateQueue
);

router.delete('/:id', protect, deleteQueue);

module.exports = router;
