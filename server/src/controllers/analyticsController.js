const mongoose = require('mongoose');
const AnalyticsEvent = require('../models/AnalyticsEvent');
const QueueEntry = require('../models/QueueEntry');
const logger = require('../config/logger');

// @desc    Get dashboard analytics metrics
// @route   GET /api/analytics
// @access  Private (Business Owner)
const getAnalytics = async (req, res, next) => {
  try {
    const businessId = new mongoose.Types.ObjectId(req.business.id);
    
    // Default timeframe: last 30 days
    const days = parseInt(req.query.days) || 30;
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    // 1. General counts (joined, completed, no-show)
    const counts = await AnalyticsEvent.aggregate([
      {
        $match: {
          businessId,
          timestamp: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: '$eventType',
          count: { $sum: 1 },
        },
      },
    ]);

    const countMap = {
      joined: 0,
      called: 0,
      completed: 0,
      'no-show': 0,
      left: 0,
    };
    counts.forEach((c) => {
      countMap[c._id] = c.count;
    });

    const totalActions = countMap.completed + countMap['no-show'];
    const noShowRate = totalActions > 0 ? Math.round((countMap['no-show'] / totalActions) * 100) : 0;

    // 2. Average wait time calculation (from 'called' events)
    const waitTimeData = await AnalyticsEvent.aggregate([
      {
        $match: {
          businessId,
          eventType: 'called',
          timestamp: { $gte: startDate },
          'metadata.waitTime': { $exists: true },
        },
      },
      {
        $group: {
          _id: null,
          avgWaitTime: { $avg: '$metadata.waitTime' },
        },
      },
    ]);

    // Average wait time in minutes (or 0 if no data)
    const avgWaitTimeSeconds = waitTimeData.length > 0 ? waitTimeData[0].avgWaitTime : 0;
    const avgWaitTimeMinutes = Math.round(avgWaitTimeSeconds / 60);

    // 3. Hourly join distribution (for busy times)
    const hourlyData = await AnalyticsEvent.aggregate([
      {
        $match: {
          businessId,
          eventType: 'joined',
          timestamp: { $gte: startDate },
        },
      },
      {
        $project: {
          hour: { $hour: '$timestamp' },
        },
      },
      {
        $group: {
          _id: '$hour',
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    // Fill missing hours with 0
    const hourlyDistribution = Array.from({ length: 24 }, (_, i) => ({
      hour: `${i.toString().padStart(2, '0')}:00`,
      count: 0,
    }));
    hourlyData.forEach((item) => {
      if (item._id >= 0 && item._id < 24) {
        hourlyDistribution[item._id].count = item.count;
      }
    });

    // 4. Daily traffic (joins per day)
    const dailyData = await AnalyticsEvent.aggregate([
      {
        $match: {
          businessId,
          eventType: 'joined',
          timestamp: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: { $dateToString: { format: '%Y-%m-%d', date: '$timestamp' } },
          count: { $sum: 1 },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    // 5. Popular Service Types (grouped from QueueEntry joins)
    const serviceData = await QueueEntry.aggregate([
      {
        $match: {
          businessId,
          joinedAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: '$serviceType',
          count: { $sum: 1 },
        },
      },
      { $sort: { count: -1 } },
    ]);

    const serviceDistribution = serviceData.map((item) => ({
      serviceType: item._id,
      count: item.count,
    }));

    res.status(200).json({
      success: true,
      summary: {
        totalJoined: countMap.joined,
        totalCompleted: countMap.completed,
        totalNoShows: countMap['no-show'],
        totalLeft: countMap.left,
        avgWaitTime: avgWaitTimeMinutes, // in minutes
        noShowRate, // percentage
      },
      hourlyDistribution,
      dailyTraffic: dailyData.map((d) => ({ date: d._id, count: d.count })),
      serviceDistribution,
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAnalytics,
};
