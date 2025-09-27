require("dotenv").config();
const express = require("express");
const cors = require("cors");
const Redis = require("ioredis");
const helmet = require("helmet");
const { rateLimit } = require("express-rate-limit");
const { RedisStore } = require("rate-limit-redis");
const logger = require("./utils/logger");
const proxy = require("express-http-proxy");
const errorHandler = require("./middleware/errorhandler");
const { validateToken } = require("./middleware/authMiddleware");

const app = express();
const PORT = process.env.PORT || 3000;

// ✅ Validate required environment variables
const requiredEnv = [
  "IDENTITY_SERVICE_URL",
  "POST_SERVICE_URL",
  "MEDIA_SERVICE_URL",
  "SEARCH_SERVICE_URL",
  "REDIS_URL",
  "JWT_SECRET",
];

requiredEnv.forEach((key) => {
  if (!process.env[key]) {
    throw new Error(`${key} is missing in .env`);
  }
});

// Redis client
const redisClient = new Redis(process.env.REDIS_URL);

// Middlewares
app.use(helmet());
app.use(cors());
app.use(express.json());

// Rate limiting
const ratelimitOptions = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res) => {
    logger.warn(`Rate limit exceeded for IP: ${req.ip}`);
    res.status(429).json({ success: false, message: "Too many requests" });
  },
  store: new RedisStore({
    sendCommand: (...args) => redisClient.call(...args),
  }),
});

app.use(ratelimitOptions);

// Request logging
app.use((req, res, next) => {
  logger.info(`Received ${req.method} request to ${req.url}`);
  if (req.body && Object.keys(req.body).length > 0) {
    logger.info(`Request body: ${JSON.stringify(req.body)}`);
  }
  next();
});

// Helper to create proxy error handlers with service name
const createProxyErrorHandler = (serviceName) => (err, res, next) => {
  logger.error(`Proxy error in ${serviceName}`, {
    code: err.code || "UNKNOWN",
    message: err.message || err,
    stack: err.stack || null,
    url: res.req?.url || "unknown",
  });

  res.status(500).json({
    success: false,
    message: `Internal server error in ${serviceName}`,
    error: {
      code: err.code || "UNKNOWN_ERROR",
      message: err.message || err,
    },
  });
};

// Proxy options
const proxyOptions = {
  proxyReqPathResolver: (req) => req.originalUrl.replace(/^\/v1/, "/api"),
};

// --- Identity Service Proxy ---
app.use(
  "/v1/auth",
  proxy(process.env.IDENTITY_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData) => {
      logger.info(`Response from Identity service: ${proxyRes.statusCode}`);
      return proxyResData;
    },
    proxyErrorHandler: createProxyErrorHandler("Identity Service"),
  })
);

// --- Post Service Proxy ---
app.use(
  "/v1/posts",
  validateToken,
  proxy(process.env.POST_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      proxyReqOpts.headers["x-user-id"] = srcReq.user.userId;
      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData) => {
      logger.info(`Response from Post service: ${proxyRes.statusCode}`);
      return proxyResData;
    },
    proxyErrorHandler: createProxyErrorHandler("Post Service"),
  })
);

// --- Media Service Proxy ---
app.use(
  "/v1/media",
  validateToken,
  proxy(process.env.MEDIA_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["x-user-id"] = srcReq.user.userId;
      if (!srcReq.headers["content-type"]?.startsWith("multipart/form-data")) {
        proxyReqOpts.headers["Content-Type"] = "application/json";
      }
      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData) => {
      logger.info(`Response from Media service: ${proxyRes.statusCode}`);
      return proxyResData;
    },
    parseReqBody: false,
    proxyErrorHandler: createProxyErrorHandler("Media Service"),
  })
);


//setting up proxy for our search service
app.use(
  "/v1/search",
  validateToken,
  proxy(process.env.SEARCH_SERVICE_URL, {
    ...proxyOptions,
    proxyReqOptDecorator: (proxyReqOpts, srcReq) => {
      proxyReqOpts.headers["Content-Type"] = "application/json";
      proxyReqOpts.headers["x-user-id"] = srcReq.user.userId;

      return proxyReqOpts;
    },
    userResDecorator: (proxyRes, proxyResData, userReq, userRes) => {
      logger.info(
        `Response received from Search service: ${proxyRes.statusCode}`
      );

      return proxyResData;
    },
  })
);

// --- Global Error Handler ---
app.use(errorHandler);

// --- Start Server ---
app.listen(PORT, () => {
  logger.info(`API Gateway running on port ${PORT}`);
  logger.info(`Identity service URL: ${process.env.IDENTITY_SERVICE_URL}`);
  logger.info(`Post service URL: ${process.env.POST_SERVICE_URL}`);
  logger.info(`Media service URL: ${process.env.MEDIA_SERVICE_URL}`);
  logger.info(`Search service URL: ${process.env.SEARCH_SERVICE_URL}`);
  logger.info(`Redis URL: ${process.env.REDIS_URL}`);
});

// --- Graceful shutdown ---
process.on("SIGINT", () => {
  redisClient.quit();
  logger.info("Redis disconnected. Shutting down API Gateway.");
  process.exit(0);
});

process.on("SIGTERM", () => {
  redisClient.quit();
  logger.info("Redis disconnected. Shutting down API Gateway.");
  process.exit(0);
});
