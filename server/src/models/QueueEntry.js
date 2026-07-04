const mongoose = require('mongoose');

const QueueEntrySchema = new mongoose.Schema({
  queueId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Queue',
    required: true,
  },
  businessId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Business',
    required: true,
  },
  name: {
    type: String,
    required: [true, 'Customer name is required'],
    trim: true,
  },
  contact: {
    type: String,
    required: [true, 'Contact details are required'],
    trim: true,
  },
  serviceType: {
    type: String,
    required: [true, 'Service type is required'],
  },
  status: {
    type: String,
    enum: ['waiting', 'serving', 'completed', 'no-show', 'left'],
    default: 'waiting',
  },
  sequenceNumber: {
    type: Number,
    required: true,
  },
  joinedAt: {
    type: Date,
    default: Date.now,
  },
  calledAt: {
    type: Date,
  },
  completedAt: {
    type: Date,
  },
  sessionToken: {
    type: String,
    required: true,
    index: true,
  },
}, {
  timestamps: true,
});

// Compound indexes for ordering, querying, and reporting
QueueEntrySchema.index({ queueId: 1, status: 1, sequenceNumber: 1 });
QueueEntrySchema.index({ businessId: 1, status: 1, joinedAt: 1 });
QueueEntrySchema.index({ queueId: 1, sequenceNumber: 1 }, { unique: true });

module.exports = mongoose.model('QueueEntry', QueueEntrySchema);
