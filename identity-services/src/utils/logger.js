// Import the Winston logging library
const winston = require("winston");

// Create a new logger instance
const logger = winston.createLogger({
  // Set log level based on environment
  // In production -> only "info", "warn", "error"
  // In development -> also include "debug"
  level: process.env.NODE_ENV === "production" ? "info" : "debug",

  // Define the format for logs (how logs look when stored in files)
  format: winston.format.combine(
    winston.format.timestamp(),               // Add timestamp to logs
    winston.format.errors({ stack: true }),   // Include stack trace for errors
    winston.format.splat(),                   // Support string interpolation (e.g., %s, %o)
    winston.format.json()                     // Store logs in JSON format (structured)
  ),

  // Add default metadata to every log (extra info about the service)
  defaultMeta: { service: "identity-service" },

  // Define transports (where the logs will be written)
  transports: [
    // Log to the console (for development visibility)
    new winston.transports.Console({
      format: winston.format.combine(
        winston.format.colorize(),   // Colorize log levels (info=blue, error=red, etc.)
        winston.format.simple()      // Use a simple human-readable log format
      ),
    }),

    // Log only "error" level messages to error.log file
    new winston.transports.File({ filename: 'error.log', level: 'error' }),

    // Log all messages (debug, info, warn, error) to combine.log file
    new winston.transports.File({ filename: 'combine.log' }),
  ],
});

// Export the logger so it can be used in other files
module.exports = logger;
