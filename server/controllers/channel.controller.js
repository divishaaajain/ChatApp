const {
  channelService,
  channelRepository,
  channelMemberService,
} = require("../models");
const {
  created,
  success,
  paginated,
  logRequest,
} = require("../utils/response.util");

const createChannel = async (req, res, next) => {
  try {
    const { id: userId } = req.user;
    const channel = await channelService.createChannel(req.body, userId);

    logRequest(req, "Channel created", `Name: ${channel.name}`);

    return created(res, {
      message: "Channel created successfully",
      data: { channel },
    });
  } catch (error) {
    next(error);
  }
};

const getUserChannels = async (req, res, next) => {
  try {
    const { user } = req;

    const channels = await channelService.getUserChannels(user.id, user.role);

    return success(res, {
      message: "User channels retrieved successfully",
      data: { channels },
    });
  } catch (error) {
    next(error);
  }
};

const getPublicChannels = async (req, res, next) => {
  try {
    const { page, limit, search } = req.query;
    const { id: userId } = req.user;

    const result = await channelService.getPublicChannels(
      parseInt(page) || 1,
      parseInt(limit) || 20,
      search || null,
      userId
    );

    return paginated(res, {
      data: result.channels,
      pagination: result.pagination,
      message: "Public channels retrieved successfully",
    });
  } catch (error) {
    next(error);
  }
};

const joinChannel = async (req, res, next) => {
  try {
    const { id: channelId } = req.params;
    const { id: userId } = req.user;

    const channel = await channelService.joinChannel(channelId, userId);

    logRequest(req, "Joined channel", `Channel: ${channel.name}`);

    return success(res, {
      message: "Successfully joined channel",
      data: { channel },
    });
  } catch (error) {
    next(error);
  }
};

const leaveChannel = async (req, res, next) => {
  try {
    const { id: channelId } = req.params;
    const { id: userId } = req.user;

    await channelService.leaveChannel(channelId, userId);

    logRequest(req, "Left channel", `Channel ID: ${channelId}`);
    return success(res, {
      message: "Successfully left channel",
    });
  } catch (error) {
    next(error);
  }
};

const getChannelMembers = async (req, res, next) => {
  try {
    const { id: channelId } = req.params;
    const { page, limit } = req.query;
    const { id: userId } = req.user;

    const result = await channelService.getChannelMembersWithStatus(
      channelId,
      userId,
      parseInt(page) || 1,
      parseInt(limit) || 50
    );

    return paginated(res, {
      data: result.members || result,
      pagination: result.pagination,
      message: "Channel members retrieved successfully",
    });
  } catch (error) {
    next(error);
  }
};

const getChannelDetails = async (req, res, next) => {
  try {
    const { id: channelId } = req.params;
    const { id: userId } = req.user;

    const hasAccess = await channelService.hasAccess(channelId, userId);
    if (!hasAccess) {
      const error = new Error("Access denied to this channel");
      error.statusCode = 403;
      error.errorCode = "ACCESS_DENIED";
      throw error;
    }

    const channel = await channelRepository.findById(channelId);
    if (!channel) {
      const error = new Error("Channel not found");
      error.statusCode = 404;
      error.errorCode = "CHANNEL_NOT_FOUND";
      throw error;
    }

    return success(res, {
      message: "Channel details retrieved successfully",
      data: { channel },
    });
  } catch (error) {
    next(error);
  }
};

const checkAccess = async (req, res, next) => {
  try {
    const { id: channelId } = req.params;
    const { id: userId } = req.user;

    const hasAccess = await channelService.hasAccess(channelId, userId);

    return success(res, {
      message: "Access check completed",
      data: { hasAccess, channelId },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createChannel,
  getUserChannels,
  getPublicChannels,
  joinChannel,
  leaveChannel,
  getChannelMembers,
  getChannelDetails,
  checkAccess,
};
