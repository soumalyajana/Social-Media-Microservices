const mongoose = require("mongoose");

// Define Refresh Token schema
const refreshTokenSchema = new mongoose.Schema(
  {
    token: {
      type: String,
      required: true,
      unique: true, 
    },
    user: {
      type: mongoose.Schema.Types.ObjectId, // reference to User collection
      ref: "User",
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
  },
  { timestamps: true } // adds createdAt & updatedAt automatically
);

// TTL (Time-To-Live) index → auto delete expired tokens
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

// Create model
const RefreshToken = mongoose.model("RefreshToken", refreshTokenSchema);

module.exports = RefreshToken;
