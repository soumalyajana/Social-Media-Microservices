require("dotenv").config();
const mongoose = require("mongoose");
const express = require("express");
const helmet = require("helmet");
const cors = require("cors");
const { RateLimiterRedis } = require("rate-limiter-flexible");
const Redis = require("ioredis");
const { rateLimit } = require("express-rate-limit");
const { RedisStore } = require("rate-limit-redis");
const routes = require("./routes/identity-service");
const logger = require("./utils/logger");

const app = express();
const PORT = process.env.PORT || 3001;

// ✅ MongoDB connection
mongoose
  .connect(process.env.MONGODB_URI)
  .then(() => logger.info("Connected to MongoDB"))
  .catch((e) => logger.error("MongoDB connection error", e));

// ✅ Redis client
const redisClient = new Redis(process.env.REDIS_URL);

// ✅ Middleware
app.use(helmet());
app.use(cors());
app.use(express.json());

// ✅ Log every request
app.use((req, res, next) => {
  logger.info(`Received ${req.method} request to ${req.url}`);
  logger.info(`Request body: ${JSON.stringify(req.body)}`);
  next();
});

// ✅ DDoS protection with rate-limiter-flexible (10 requests/sec/IP)
const rateLimiterRedis = new RateLimiterRedis({
  storeClient: redisClient,
  keyPrefix: "middleware",
  points: 10, // max requests
  duration: 1, // per second
});

// Apply DDoS protection globally
app.use((req, res, next) => {
  rateLimiterRedis
    .consume(req.ip)
    .then(() => next())
    .catch(() => {
      logger.warn(`Rate limit exceeded for IP: ${req.ip}`);
      res
        .status(429)
        .json({ success: false, message: "Too many requests, slow down." });
    });
});

// ✅ Sensitive endpoint limiter (50 requests / 15 minutes)
const sensitiveEndpointsLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 50, // limit each IP---> express-rate-limit:192.168.1.10:/api/auth/register = 50
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn(`Sensitive endpoint rate limit exceeded for IP: ${req.ip}`);
    res.status(429).json({
      success: false,
      message: "Too many requests to this endpoint, try later.",
    });
  },
  // Data is stored in Redis, so it works across multiple servers.
  store: new RedisStore({
    sendCommand: (...args) => redisClient.call(...args),
  }),
});

// ✅ Apply sensitive limiter only to register route
app.use("/api/auth/register", sensitiveEndpointsLimiter);

// ✅ Routes
app.use("/api/auth", routes);

// ✅ Start server
app.listen(PORT, () => {
  logger.info(`Identity service running on port ${PORT}`);
});

// ✅ Handle unhandled promise rejections
process.on("unhandledRejection", (reason, promise) => {
  logger.error("Unhandled Rejection at", promise, "reason:", reason);
});
