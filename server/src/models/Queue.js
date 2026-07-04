const mongoose = require('mongoose');

const ServiceTypeSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Service type name is required'],
    trim: true,
  },
  avgDuration: {
    type: Number,
    required: [true, 'Average duration is required in minutes'],
    min: [1, 'Average duration must be at least 1 minute'],
  },
});

const QueueSchema = new mongoose.Schema({
  businessId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Business',
    required: true,
    index: true,
  },
  name: {
    type: String,
    required: [true, 'Queue name is required'],
    trim: true,
  },
  serviceTypes: [ServiceTypeSchema],
  settings: {
    isOpen: {
      type: Boolean,
      default: true,
    },
    openTime: {
      type: String,
      default: '09:00', // HH:MM
    },
    closeTime: {
      type: String,
      default: '18:00', // HH:MM
    },
    timezone: {
      type: String,
      default: 'UTC',
    },
  },
}, {
  timestamps: true,
});

module.exports = mongoose.model('Queue', QueueSchema);
