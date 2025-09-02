const rateLimit = require("express-rate-limit");

// General API rate limiting
const apiLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS),
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS), // limit each IP to 100 requests per windowMs
  message: {
    error: "Too many requests from this IP, please try again later",
    code: "RATE_LIMIT_EXCEEDED",
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    return req.user ? `user_${req.user.id}` : req.ip; // user id or id
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  message: {
    error: "Too many authentication attempts, please try again later",
    code: "AUTH_RATE_LIMIT_EXCEEDED",
  },
  standardHeaders: true,
  legacyHeaders: false,
  skipSuccessfulRequests: true,
});

const messageLimiter = rateLimit({
  windowMs: parseInt(process.env.MESSAGE_RATE_LIMIT_WINDOW_MS),
  max: parseInt(process.env.MESSAGE_RATE_LIMIT_MAX),
  message: {
    error: "You are sending messages too quickly. Please slow down",
    code: "MESSAGE_RATE_LIMIT_EXCEEDED",
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    return req.user ? `user_${req.user.id}` : req.ip;
  },
});

const channelLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  max: 5,
  message: {
    error:
      "You are creating channels too quickly. Please wait before creating another",
    code: "CHANNEL_RATE_LIMIT_EXCEEDED",
  },
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    return req.user ? `user_${req.user.id}` : req.ip;
  },
});

const userLimits = new Map();
let cleanupInterval = null;

// Initialize
const initializeSocketRateLimiter = () => {
  if (!cleanupInterval) {
    cleanupInterval = setInterval(() => cleanupSocketLimits(), 60000); // Cleanup every minute
  }
};

const cleanupSocketLimits = () => {
  const now = Date.now();
  for (const [userId, limit] of userLimits.entries()) {
    if (now > limit.resetTime) {
      userLimits.delete(userId);
    }
  }
};

const checkSocketLimit = (userId, maxMessages = 30, windowMs = 60000) => {
  const now = Date.now();
  const userLimit = userLimits.get(userId);

  if (!userLimit || now > userLimit.resetTime) {
    // Reset or create new limit
    userLimits.set(userId, {
      count: 1,
      resetTime: now + windowMs,
    });
    return true;
  }

  if (userLimit.count >= maxMessages) {
    return false; // Rate limit exceeded
  }

  userLimit.count++;
  return true;
};

// current rate limit status for user
const getSocketLimitStatus = (userId) => {
  const userLimit = userLimits.get(userId);
  if (!userLimit) {
    return { count: 0, remaining: 30, resetTime: null };
  }

  const now = Date.now();
  if (now > userLimit.resetTime) {
    return { count: 0, remaining: 30, resetTime: null };
  }

  return {
    count: userLimit.count,
    remaining: Math.max(0, 30 - userLimit.count),
    resetTime: userLimit.resetTime,
  };
};

const resetSocketLimitForUser = (userId) => {
  userLimits.delete(userId);
};

// Middleware to check socket rate limits
const checkSocketRateLimit = (socket, userId) => {
  const isAllowed = checkSocketLimit(userId);

  if (!isAllowed) {
    socket.emit("error", {
      error: "You are sending messages too quickly. Please slow down",
      code: "SOCKET_RATE_LIMIT_EXCEEDED",
      limitStatus: getSocketLimitStatus(userId),
    });
    return false;
  }

  return true;
};

const destroySocketRateLimiter = () => {
  if (cleanupInterval) {
    clearInterval(cleanupInterval);
    cleanupInterval = null;
  }
  userLimits.clear();
};

initializeSocketRateLimiter();

module.exports = {
  apiLimiter,
  authLimiter,
  messageLimiter,
  channelLimiter,
  checkSocketRateLimit,
  checkSocketLimit,
  getSocketLimitStatus,
  resetSocketLimitForUser,
  cleanupSocketLimits,
  initializeSocketRateLimiter,
  destroySocketRateLimiter,
};
