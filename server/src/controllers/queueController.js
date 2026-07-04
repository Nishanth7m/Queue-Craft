const Queue = require('../models/Queue');
const AnalyticsEvent = require('../models/AnalyticsEvent');
const logger = require('../config/logger');

// @desc    Create a new queue
// @route   POST /api/queues
// @access  Private (Business Owner)
const createQueue = async (req, res, next) => {
  try {
    const { name, serviceTypes, settings } = req.body;

    const queue = await Queue.create({
      businessId: req.business.id,
      name,
      serviceTypes: serviceTypes || [],
      settings: settings || { isOpen: true },
    });

    logger.info(`Queue created: ${queue.name} by Business: ${req.business.id}`);
    res.status(201).json({ success: true, queue });
  } catch (error) {
    next(error);
  }
};

// @desc    Get all queues for a business
// @route   GET /api/queues
// @access  Private (Business Owner)
const getMyQueues = async (req, res, next) => {
  try {
    const queues = await Queue.find({ businessId: req.business.id });
    res.status(200).json({ success: true, queues });
  } catch (error) {
    next(error);
  }
};

// @desc    Get a single queue (Public for customer view)
// @route   GET /api/queues/:id
// @access  Public
const getQueueById = async (req, res, next) => {
  try {
    const queue = await Queue.findById(req.params.id);
    if (!queue) {
      return res.status(404).json({ success: false, message: 'Queue not found' });
    }
    res.status(200).json({ success: true, queue });
  } catch (error) {
    next(error);
  }
};

// @desc    Update a queue configuration
// @route   PUT /api/queues/:id
// @access  Private (Business Owner)
const updateQueue = async (req, res, next) => {
  try {
    const queue = await Queue.findById(req.params.id);
    if (!queue) {
      return res.status(404).json({ success: false, message: 'Queue not found' });
    }

    // Verify ownership
    if (queue.businessId.toString() !== req.business.id) {
      return res.status(403).json({ success: false, message: 'Not authorized to edit this queue' });
    }

    const { name, serviceTypes, settings } = req.body;
    
    // Check if open state is changed to log event
    const oldIsOpen = queue.settings.isOpen;
    if (settings && settings.isOpen !== undefined && settings.isOpen !== oldIsOpen) {
      const eventType = settings.isOpen ? 'resumed' : 'paused';
      await AnalyticsEvent.create({
        businessId: req.business.id,
        queueId: queue._id,
        eventType,
      });
      logger.info(`Queue: ${queue.name} was ${eventType} by Business: ${req.business.id}`);
    }

    queue.name = name || queue.name;
    if (serviceTypes) queue.serviceTypes = serviceTypes;
    if (settings) queue.settings = { ...queue.settings, ...settings };

    await queue.save();

    res.status(200).json({ success: true, queue });
  } catch (error) {
    next(error);
  }
};

// @desc    Delete a queue
// @route   DELETE /api/queues/:id
// @access  Private (Business Owner)
const deleteQueue = async (req, res, next) => {
  try {
    const queue = await Queue.findById(req.params.id);
    if (!queue) {
      return res.status(404).json({ success: false, message: 'Queue not found' });
    }

    // Verify ownership
    if (queue.businessId.toString() !== req.business.id) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this queue' });
    }

    await Queue.deleteOne({ _id: req.params.id });
    logger.info(`Queue deleted: ${queue.name} by Business: ${req.business.id}`);

    res.status(200).json({ success: true, message: 'Queue deleted successfully' });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createQueue,
  getMyQueues,
  getQueueById,
  updateQueue,
  deleteQueue,
};
