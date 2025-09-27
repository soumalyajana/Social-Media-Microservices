const jwt = require("jsonwebtoken");
require("dotenv").config();
const crypto = require("crypto");
const RefreshToken = require("../models/refreshToken");

const generateTokens = async (user) => {
  // Create access token
  const accessToken = jwt.sign(
    {
      userId: user._id,
      username: user.username,
    },
    process.env.JWT_SECRET,
    { expiresIn: "60m" }
  );

  // Create refresh token
  const refreshToken = crypto.randomBytes(40).toString("hex");

  // Expiry date for refresh token
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + 7); // refresh token in 7 days

  // Save refresh token in DB
  await RefreshToken.create({
    token: refreshToken,
    user: user._id,
    expiresAt, // ✅ fixed typo
  });

  return { accessToken, refreshToken };
};

module.exports = generateTokens;
