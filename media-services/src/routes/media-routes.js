const express = require("express");
const multer = require("multer");

const {
  uploadMedia,
  getAllMedias,
} = require("../controllers/media-controller");
const { authenticateRequest } = require("../middleware/authMiddleware");
const logger = require("../utils/logger");

const router = express.Router();

// Multer config: memory storage, max 5MB per file
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
}).any(); // accept any field name

// Upload route
router.post(
  "/upload",
  authenticateRequest,
  (req, res, next) => {
    upload(req, res, function (err) {
      if (err instanceof multer.MulterError) {
        logger.error("Multer error:", err);
        return res.status(400).json({
          message: "Multer error",
          error: err.message,
        });
      } else if (err) {
        logger.error("Unknown upload error:", err);
        return res.status(500).json({
          message: "Unknown upload error",
          error: err.message,
        });
      }

      // Debug logs
      logger.info("Incoming files:", req.files);
      logger.info("Incoming body:", req.body);

      if (!req.files || req.files.length === 0) {
        return res.status(400).json({
          success: false,
          message: "No file found. Please add a file and try again!",
        });
      }

      // For backward compatibility with uploadMedia controller
      req.file = req.files[0];

      next();
    });
  },
  uploadMedia
);

router.get("/get", authenticateRequest, getAllMedias);

module.exports = router;
