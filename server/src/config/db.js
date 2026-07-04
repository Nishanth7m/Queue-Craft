const mongoose = require('mongoose');
const logger = require('./logger');

const connectDB = async () => {
  try {
    const connString = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/queuecraft';
    
    // In Mongoose 6+, default options are already optimal (no need for useNewUrlParser or useUnifiedTopology)
    const conn = await mongoose.connect(connString);
    
    logger.info(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    logger.error(`MongoDB Connection Error: ${error.message}`);
    process.exit(1);
  }
};

module.exports = connectDB;
