const logger = require('../config/logger');

const errorHandler = (err, req, res, next) => {
  const statusCode = res.statusCode === 200 ? 500 : res.statusCode;
  
  // Log error stack internally
  logger.error(`${err.message} - ${req.method} ${req.originalUrl} - ${req.ip} \nStack: ${err.stack}`);

  const response = {
    success: false,
    message: err.message || 'Server Error',
  };

  // Only expose stack trace in development
  if (process.env.NODE_ENV === 'development') {
    response.stack = err.stack;
  }

  res.status(statusCode).json(response);
};

module.exports = { errorHandler };
