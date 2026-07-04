const QueueEntry = require('../models/QueueEntry');
const Queue = require('../models/Queue');
const AnalyticsEvent = require('../models/AnalyticsEvent');
const { v4: uuidv4 } = require('uuid');
const logger = require('../config/logger');

// Helper to broadcast socket events
const broadcastQueueUpdate = (req, queueId, businessId) => {
  if (req.io) {
    req.io.to(`queue:${queueId}`).emit('queue_updated', { queueId });
    req.io.to(`business:${businessId}`).emit('dashboard_updated', { queueId });
  }
};

// @desc    Customer joins the queue
// @route   POST /api/customers/join
// @access  Public (Rate limited)
const joinQueue = async (req, res, next) => {
  try {
    const { queueId, name, contact, serviceType } = req.body;

    // Verify queue exists and is open
    const queue = await Queue.findById(queueId);
    if (!queue) {
      return res.status(404).json({ success: false, message: 'Queue not found' });
    }

    if (!queue.settings.isOpen) {
      return res.status(400).json({ success: false, message: 'This queue is currently closed and not accepting entries.' });
    }

    // Check if the serviceType is offered
    const offeredService = queue.serviceTypes.find(s => s.name === serviceType);
    if (!offeredService) {
      return res.status(400).json({ success: false, message: `Service type "${serviceType}" is not offered by this business.` });
    }

    // Generate session token
    const sessionToken = uuidv4();

    // Check if customer already has an active entry for this queue (using contact to prevent spam/duplicates if session closed)
    const existingActiveEntry = await QueueEntry.findOne({
      queueId,
      contact,
      status: { $in: ['waiting', 'serving'] }
    });

    if (existingActiveEntry) {
      logger.info(`Customer ${name} (${contact}) tried to rejoin queue ${queueId} but already has an active entry.`);
      return res.status(200).json({
        success: true,
        message: 'You are already in the queue.',
        entry: existingActiveEntry,
        sessionToken: existingActiveEntry.sessionToken // Return their existing token
      });
    }

    // Safe Monotonically Increasing Sequence Number Generation with retries
    let joined = false;
    let retries = 5;
    let entry;

    while (!joined && retries > 0) {
      try {
        const lastEntry = await QueueEntry.findOne({ queueId }).sort({ sequenceNumber: -1 });
        const sequenceNumber = lastEntry ? lastEntry.sequenceNumber + 1 : 1;

        entry = await QueueEntry.create({
          queueId,
          businessId: queue.businessId,
          name,
          contact,
          serviceType,
          sequenceNumber,
          sessionToken,
        });
        joined = true;
      } catch (error) {
        // Handle MongoDB unique key conflict (11000) on sequenceNumber under heavy concurrency
        if (error.code === 11000) {
          retries--;
          logger.warn(`Sequence number conflict. Retrying join queue. Retries left: ${retries}`);
          if (retries === 0) {
            throw new Error('Server busy, could not join queue. Please try again.');
          }
          await new Promise(resolve => setTimeout(resolve, 50)); // Wait 50ms and retry
        } else {
          throw error;
        }
      }
    }

    // Log Analytics Event
    await AnalyticsEvent.create({
      businessId: queue.businessId,
      queueId,
      entryId: entry._id,
      eventType: 'joined',
    });

    logger.info(`Customer ${name} joined Queue ${queue.name} at sequence ${entry.sequenceNumber}`);
    
    // Broadcast live updates
    broadcastQueueUpdate(req, queueId, queue.businessId);

    res.status(201).json({
      success: true,
      message: 'Successfully joined the queue',
      entry,
      sessionToken,
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Get customer's active entry, position, and wait time details
// @route   GET /api/customers/session/:sessionToken
// @access  Public
const getCustomerState = async (req, res, next) => {
  try {
    const { sessionToken } = req.params;

    const entry = await QueueEntry.findOne({
      sessionToken,
      status: { $in: ['waiting', 'serving'] }
    });

    if (!entry) {
      return res.status(404).json({ success: false, message: 'No active waitlist entry found for this session.' });
    }

    // Calculate dynamic position (number of people waiting ahead of this customer)
    const position = await QueueEntry.countDocuments({
      queueId: entry.queueId,
      status: 'waiting',
      sequenceNumber: { $lt: entry.sequenceNumber }
    });

    // Calculate dynamic wait time by summing service durations of all waiting people ahead
    const entriesAhead = await QueueEntry.find({
      queueId: entry.queueId,
      status: 'waiting',
      sequenceNumber: { $lt: entry.sequenceNumber }
    });

    const queue = await Queue.findById(entry.queueId);
    if (!queue) {
      return res.status(404).json({ success: false, message: 'Queue not found' });
    }

    const durationMap = {};
    queue.serviceTypes.forEach(s => {
      durationMap[s.name] = s.avgDuration;
    });
    const defaultDuration = queue.serviceTypes[0]?.avgDuration || 15;

    let estWaitTime = 0;
    entriesAhead.forEach(e => {
      estWaitTime += durationMap[e.serviceType] || defaultDuration;
    });

    res.status(200).json({
      success: true,
      entry,
      position,
      estWaitTime, // in minutes
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Customer leaves queue voluntarily
// @route   POST /api/customers/leave/:sessionToken
// @access  Public
const leaveQueue = async (req, res, next) => {
  try {
    const { sessionToken } = req.params;

    const entry = await QueueEntry.findOne({
      sessionToken,
      status: 'waiting'
    });

    if (!entry) {
      return res.status(404).json({ success: false, message: 'Active waiting entry not found' });
    }

    entry.status = 'left';
    entry.completedAt = new Date();
    await entry.save();

    // Log Analytics Event
    await AnalyticsEvent.create({
      businessId: entry.businessId,
      queueId: entry.queueId,
      entryId: entry._id,
      eventType: 'left',
    });

    logger.info(`Customer ${entry.name} left queue voluntarily`);

    // Broadcast updates
    broadcastQueueUpdate(req, entry.queueId, entry.businessId);

    res.status(200).json({ success: true, message: 'You have left the queue.' });
  } catch (error) {
    next(error);
  }
};

// @desc    Get the active waiting/serving line for a queue (Business view)
// @route   GET /api/customers/queue/:queueId
// @access  Private (Business Owner)
const getQueueLine = async (req, res, next) => {
  try {
    const { queueId } = req.params;

    // Check ownership of the queue
    const queue = await Queue.findById(queueId);
    if (!queue) {
      return res.status(404).json({ success: false, message: 'Queue not found' });
    }
    if (queue.businessId.toString() !== req.business.id) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    const entries = await QueueEntry.find({
      queueId,
      status: { $in: ['waiting', 'serving'] }
    }).sort({ status: -1, sequenceNumber: 1 }); // serving first, then waiting by sequence

    res.status(200).json({ success: true, entries });
  } catch (error) {
    next(error);
  }
};

// @desc    Call next customer in line (Race-condition safe)
// @route   POST /api/customers/queue/:queueId/next
// @access  Private (Business Owner)
const callNext = async (req, res, next) => {
  try {
    const { queueId } = req.params;

    // Verify ownership
    const queue = await Queue.findById(queueId);
    if (!queue) {
      return res.status(404).json({ success: false, message: 'Queue not found' });
    }
    if (queue.businessId.toString() !== req.business.id) {
      return res.status(403).json({ success: false, message: 'Not authorized' });
    }

    // Atomic findOneAndUpdate to pull the first waiting customer
    const nextCustomer = await QueueEntry.findOneAndUpdate(
      {
        queueId,
        status: 'waiting'
      },
      {
        $set: {
          status: 'serving',
          calledAt: new Date()
        }
      },
      {
        sort: { sequenceNumber: 1 },
        new: true
      }
    );

    if (!nextCustomer) {
      return res.status(200).json({ success: true, message: 'No customers are currently waiting.', entry: null });
    }

    // Calculate wait time in seconds (joined to called)
    const waitTime = Math.round((nextCustomer.calledAt - nextCustomer.joinedAt) / 1000);

    // Create Called Event
    await AnalyticsEvent.create({
      businessId: req.business.id,
      queueId,
      entryId: nextCustomer._id,
      eventType: 'called',
      metadata: { waitTime }
    });

    logger.info(`Called customer: ${nextCustomer.name} (Seq: ${nextCustomer.sequenceNumber}) for Queue: ${queue.name}`);

    // Broadcast updates
    broadcastQueueUpdate(req, queueId, req.business.id);

    // Send direct call event to the specific customer socket room
    if (req.io) {
      req.io.to(`entry:${nextCustomer._id}`).emit('called', {
        name: nextCustomer.name,
        message: 'You are now being served! Please head over.'
      });
    }

    res.status(200).json({ success: true, entry: nextCustomer });
  } catch (error) {
    next(error);
  }
};

// @desc    Update a specific customer's status (complete or no-show)
// @route   PUT /api/customers/:entryId/status
// @access  Private (Business Owner)
const updateCustomerStatus = async (req, res, next) => {
  try {
    const { entryId } = req.params;
    const { status } = req.body; // 'completed', 'no-show'

    if (!['completed', 'no-show'].includes(status)) {
      return res.status(400).json({ success: false, message: 'Invalid status transition. Choose completed or no-show.' });
    }

    const entry = await QueueEntry.findById(entryId);
    if (!entry) {
      return res.status(404).json({ success: false, message: 'Queue entry not found' });
    }

    // Check ownership of the queue
    const queue = await Queue.findById(entry.queueId);
    if (!queue || queue.businessId.toString() !== req.business.id) {
      return res.status(403).json({ success: false, message: 'Not authorized to manage this entry' });
    }

    const previousStatus = entry.status;
    entry.status = status;
    entry.completedAt = new Date();
    await entry.save();

    // Log Analytics Event
    let serviceDuration = 0;
    if (previousStatus === 'serving' && status === 'completed') {
      serviceDuration = Math.round((entry.completedAt - entry.calledAt) / 1000);
    }

    await AnalyticsEvent.create({
      businessId: req.business.id,
      queueId: entry.queueId,
      entryId: entry._id,
      eventType: status,
      metadata: { serviceDuration }
    });

    logger.info(`Customer entry ${entry._id} (${entry.name}) marked as ${status}`);

    // Broadcast updates
    broadcastQueueUpdate(req, entry.queueId, req.business.id);

    // Send direct event to user to inform them they are done
    if (req.io) {
      req.io.to(`entry:${entry._id}`).emit('status_updated', { status });
    }

    res.status(200).json({ success: true, entry });
  } catch (error) {
    next(error);
  }
};

// @desc    Manual reordering of waiting customers (Drag & Drop)
// @route   PUT /api/customers/reorder
// @access  Private (Business Owner)
const reorderQueue = async (req, res, next) => {
  try {
    const { queueId, orderedIds } = req.body; // orderedIds is an array of Mongoose ObjectIds in waiting order

    if (!queueId || !Array.isArray(orderedIds)) {
      return res.status(400).json({ success: false, message: 'Queue ID and ordered IDs array are required.' });
    }

    // Verify ownership
    const queue = await Queue.findById(queueId);
    if (!queue || queue.businessId.toString() !== req.business.id) {
      return res.status(403).json({ success: false, message: 'Not authorized to manage this queue' });
    }

    // Find all waiting entries for this queue to make sure we're updating valid records
    const waitingEntries = await QueueEntry.find({
      queueId,
      status: 'waiting',
      _id: { $in: orderedIds }
    });

    // Update sequence numbers sequentially
    // Using a bulk operation or simple Promise.all of saves
    const updates = orderedIds.map((id, index) => {
      return QueueEntry.updateOne(
        { _id: id, queueId, status: 'waiting' },
        { $set: { sequenceNumber: index + 1 } }
      );
    });

    await Promise.all(updates);

    logger.info(`Queue ${queueId} manual reordering executed for ${orderedIds.length} entries`);

    // Broadcast updates
    broadcastQueueUpdate(req, queueId, req.business.id);

    res.status(200).json({ success: true, message: 'Waitlist reordered successfully' });
  } catch (error) {
    next(error);
  }
};

// @desc    Get queue history (past served / no-show entries, paginated)
// @route   GET /api/customers/queue/:queueId/history
// @access  Private (Business Owner)
const getQueueHistory = async (req, res, next) => {
  try {
    const { queueId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 10;
    const skip = (page - 1) * limit;

    // Verify ownership
    const queue = await Queue.findById(queueId);
    if (!queue || queue.businessId.toString() !== req.business.id) {
      return res.status(403).json({ success: false, message: 'Not authorized to view history' });
    }

    const total = await QueueEntry.countDocuments({
      queueId,
      status: { $in: ['completed', 'no-show', 'left'] }
    });

    const entries = await QueueEntry.find({
      queueId,
      status: { $in: ['completed', 'no-show', 'left'] }
    })
      .sort({ completedAt: -1 })
      .skip(skip)
      .limit(limit);

    res.status(200).json({
      success: true,
      entries,
      pagination: {
        page,
        limit,
        totalPages: Math.ceil(total / limit),
        total
      }
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  joinQueue,
  getCustomerState,
  leaveQueue,
  getQueueLine,
  callNext,
  updateCustomerStatus,
  reorderQueue,
  getQueueHistory
};
