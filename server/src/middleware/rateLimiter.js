const rateLimit = require('express-rate-limit');

const isTest = process.env.NODE_ENV === 'test';

// General API Rate Limiting (e.g. for general requests)
const apiLimiter = isTest 
  ? (req, res, next) => next()
  : rateLimit({
      windowMs: 15 * 60 * 1000, // 15 minutes
      max: 300, // Limit each IP to 300 requests per 15 minutes
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        message: 'Too many requests from this IP, please try again after 15 minutes.'
      }
    });

// Stricter Rate Limiting for customer join queue actions
const joinQueueLimiter = isTest
  ? (req, res, next) => next()
  : rateLimit({
      windowMs: 5 * 60 * 1000, // 5 minutes
      max: 10, // Limit each IP to 10 joins per 5 minutes
      standardHeaders: true,
      legacyHeaders: false,
      message: {
        success: false,
        message: 'Too many queue entries created. Please wait 5 minutes before trying again.'
      }
    });

module.exports = { apiLimiter, joinQueueLimiter };
