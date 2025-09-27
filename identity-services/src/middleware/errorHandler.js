// Import the custom Winston logger we created earlier
const logger = require("../utils/logger");

// Express error-handling middleware
// This function catches errors that occur in routes/middleware
const errorHandler = (err, req, res, next) => {
    // Log the error stack trace using Winston
    // Example: "Error: Database failed\n   at app.js:10:5 ..."
    logger.error(err.stack || err.message);

    // Send a JSON response back to the client
    res.status(err.status || 500).json({
        message: err.message || "Internal server error", // error message
    });
};

// Export the error handler so it can be used in app.js
module.exports = errorHandler;
