const { messageService } = require("../models");
const {
  created,
  success,
  paginated,
  logRequest,
} = require("../utils/response.util");

const getChannelMessages = async (req, res, next) => {
  try {
    const { id: channelId } = req.params;
    const { page, limit } = req.query;
    const { id: userId } = req.user;

    const result = await messageService.getChannelMessages(channelId, userId, {
      page: parseInt(page) || 1,
      limit: parseInt(limit) || 20,
    });

    return paginated(res, {
      data: result.messages,
      pagination: result.pagination,
      message: "Messages retrieved successfully",
    });
  } catch (error) {
    next(error);
  }
};

const sendMessage = async (req, res, next) => {
  try {
    const { id: channelId } = req.params;
    const { id: userId } = req.user;

    const message = await messageService.createMessage({
      channel_id: channelId,
      user_id: userId,
      content: req.body.content,
    });

    logRequest(
      req,
      "Message sent",
      `Channel: ${channelId}, Content length: ${req.body.content?.length || 0}`
    );
    return created(res, {
      message: "Message sent successfully",
      data: { message },
    });
  } catch (error) {
    next(error);
  }
};

const deleteMessage = async (req, res, next) => {
  try {
    const { id: messageId } = req.params;
    const { id: userId, role: userRole } = req.user;

    await messageService.deleteMessage(messageId, userId, userRole);

    logRequest(req, "Message deleted", `Message ID: ${messageId}`);
    return success(res, {
      message: "Message deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

const flagMessage = async (req, res, next) => {
  try {
    const { id: messageId } = req.params;
    const { reason } = req.body;
    const { id: userId } = req.user;

    const result = await messageService.flagMessage(messageId, userId, reason);

    logRequest(
      req,
      "Message flagged",
      `Message ID: ${messageId}, Reason: ${reason || "No reason"}`
    );
    return success(res, {
      message: "Message flagged for review",
      data: { flag: result },
    });
  } catch (error) {
    next(error);
  }
};

const getFlaggedMessages = async (req, res, next) => {
  try {
    const {page, limit, channel_id} = req.query;

    const result = await messageService.getFlaggedMessages({
      page: parseInt(page) || 1,
      limit: parseInt(limit) || 20,
      channel_id: channel_id ? parseInt(channel_id) : null,
    });

    return paginated(res, {
      data: result.messages || result,
      pagination: result.pagination,
      message: "Flagged messages retrieved successfully",
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getChannelMessages,
  sendMessage,
  deleteMessage,
  flagMessage,
  getFlaggedMessages,
};
