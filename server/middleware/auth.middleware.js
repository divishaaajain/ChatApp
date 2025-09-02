const jwt = require("jsonwebtoken");
const { userRepository, channelService } = require("../models");
const { error, internalError } = require("../utils/response.util");

// JWT Auth
const authenticateToken = async (req, res, next) => {
  try {
    const authHeader = req.headers["authorization"];
    const token = authHeader && authHeader.split(" ")[1]; // Bearer TOKEN

    if (!token) {
      return error(res, {
        statusCode: 401,
        error: "Access token required",
        code: "TOKEN_REQUIRED",
      });
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET 
    );
    const user = await userRepository.findById(decoded.userId);
    if (!user) {
      return error(res, {
        statusCode: 401,
        error: "Invalid token - user not found",
        code: "INVALID_TOKEN",
      });
    }

    if (user.banned_until && new Date() < new Date(user.banned_until)) {
      return error(res, {
        statusCode: 403,
        error: "User is temporarily banned",
        code: "USER_BANNED",
        details: { banned_until: user.banned_until },
      });
    }

    req.user = user;
    next();
  } catch (err) {
    console.error("Auth middleware error:", err);
    if (err.name === "JsonWebTokenError") {
      return error(res, {
        statusCode: 401,
        error: "Invalid token",
        code: "INVALID_TOKEN",
      });
    }
    if (err.name === "TokenExpiredError") {
      return error(res, {
        statusCode: 401,
        error: "Token expired",
        code: "TOKEN_EXPIRED",
      });
    }
    return internalError(res, "Authentication failed", "AUTH_ERROR");
  }
};

const authorize = (roles = []) => {
  return (req, res, next) => {
    if (!req.user) {
      return error(res, {
        statusCode: 401,
        error: "Authentication required",
        code: "AUTH_REQUIRED",
      });
    }

    if (roles.length > 0 && !roles.includes(req.user.role)) {
      return error(res, {
        statusCode: 403,
        error: "Insufficient permissions",
        code: "INSUFFICIENT_PERMISSIONS",
        details: {
          required_roles: roles,
          user_role: req.user.role,
        },
      });
    }

    next();
  };
};

const checkChannelAccess = async (req, res, next) => {
  try {
    const channelId = req.params.id || req.params.channelId;
    const { id: userId } = req.user;

    if (!channelId) {
      return error(res, {
        statusCode: 400,
        error: "Channel ID required",
        code: "CHANNEL_ID_REQUIRED",
      });
    }

    const hasAccess = await channelService.hasAccess(
      parseInt(channelId),
      userId
    );
    if (!hasAccess) {
      return error(res, {
        statusCode: 403,
        error: "Channel access denied",
        code: "CHANNEL_ACCESS_DENIED",
      });
    }

    req.channelId = parseInt(channelId);
    next();
  } catch (err) {
    console.error("Channel access middleware error:", err);
    return internalError(
      res,
      "Failed to verify channel access",
      "CHANNEL_ACCESS_ERROR"
    );
  }
};

// Socket authentication
const authenticateSocket = async (socket, next) => {
  try {
    const token = socket.handshake.auth.token;

    if (!token) {
      return next(new Error("Authentication token required"));
    }

    const decoded = jwt.verify(
      token,
      process.env.JWT_SECRET 
    );
    const user = await userRepository.findById(decoded.userId);

    if (!user) {
      return next(new Error("Invalid token - user not found"));
    }

    if (user.banned_until && new Date() < new Date(user.banned_until)) {
      return next(new Error("User is temporarily banned"));
    }

    socket.user = user;
    next();
  } catch (err) {
    console.error("Socket auth error:", err);
    if (err.name === "JsonWebTokenError") {
      return next(new Error("Invalid token"));
    }

    if (err.name === "TokenExpiredError") {
      return next(new Error("Token expired"));
    }
    return next(new Error("Authentication failed"));
  }
};

module.exports = {
  authenticateToken,
  authorize,
  checkChannelAccess,
  authenticateSocket,
};
