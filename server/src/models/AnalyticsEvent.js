const mongoose = require('mongoose');

const AnalyticsEventSchema = new mongoose.Schema({
  businessId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Business',
    required: true,
  },
  queueId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Queue',
    required: true,
  },
  entryId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'QueueEntry',
  },
  eventType: {
    type: String,
    enum: ['joined', 'called', 'completed', 'no-show', 'left', 'paused', 'resumed'],
    required: true,
  },
  timestamp: {
    type: Date,
    default: Date.now,
    index: true,
  },
  metadata: {
    waitTime: { type: Number }, // wait time in seconds (joined to called)
    serviceDuration: { type: Number }, // service duration in seconds (called to completed)
  },
});

AnalyticsEventSchema.index({ businessId: 1, timestamp: 1 });
AnalyticsEventSchema.index({ queueId: 1, eventType: 1, timestamp: 1 });

module.exports = mongoose.model('AnalyticsEvent', AnalyticsEventSchema);
