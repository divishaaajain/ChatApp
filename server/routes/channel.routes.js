const express = require("express");
const router = express.Router();
const {
  createChannel,
  getUserChannels,
  getPublicChannels,
  getChannelDetails,
  getChannelMembers,
  joinChannel,
  leaveChannel,
} = require("../controllers/channel.controller");
const { getChannelMessages, sendMessage } = require("../controllers/message.controller");
const {
  authenticateToken,
  checkChannelAccess,
} = require("../middleware/auth.middleware");
const {
  channelLimiter,
  apiLimiter,
  messageLimiter,
} = require("../middleware/rate-limiter.middleware");
const {
  validateChannelCreation,
  validateId,
  validatePagination,
  validateMessageSending,
  handleValidationErrors,
} = require("../middleware/validation.middleware");

// All routes require authentication
router.use(authenticateToken);

router.post(
  "/",
  channelLimiter,
  validateChannelCreation,
  handleValidationErrors,
  createChannel
);
router.get("/", apiLimiter, getUserChannels);
router.get(
  "/public",
  apiLimiter,
  validatePagination,
  handleValidationErrors,
  getPublicChannels
);
router.get("/:id", validateId, handleValidationErrors, getChannelDetails);
router.post("/:id/join", validateId, handleValidationErrors, joinChannel);
router.delete("/:id/leave", validateId, handleValidationErrors, leaveChannel);
router.get(
  "/:id/members",
  validateId,
  handleValidationErrors,
  checkChannelAccess,
  getChannelMembers
);
router.get(
  "/:id/messages",
  validateId,
  validatePagination,
  handleValidationErrors,
  checkChannelAccess,
  getChannelMessages
);
router.post(
  "/:id/messages",
  validateId,
  validateMessageSending,
  handleValidationErrors,
  checkChannelAccess,
  messageLimiter,
  sendMessage
);

module.exports = router;
