const mongoose = require("mongoose");
const { createError } = require("../utils/errors.util");
const moderationService = require("../services/moderation.service");

const messageSchema = new mongoose.Schema(
  {
    channel_id: {
      type: Number,
      required: [true, "Channel ID is required"],
      index: true,
      validate: {
        validator: Number.isInteger,
        message: "Channel ID must be an integer",
      },
    },
    user_id: {
      type: Number,
      required: [true, "User ID is required"],
      index: true,
      validate: {
        validator: Number.isInteger,
        message: "User ID must be an integer",
      },
    },
    content: {
      type: String,
      required: [true, "Message content is required"],
      maxlength: [2000, "Message content cannot exceed 2000 characters"],
      minlength: [1, "Message content cannot be empty"],
      trim: true,
    },
    is_flagged: {
      type: Boolean,
      default: false,
      index: true,
    },
  },
  {
    timestamps: { createdAt: "created_at", updatedAt: "updated_at" },
    collection: "messages",
  }
);

messageSchema.index({ channel_id: 1, created_at: -1 });
messageSchema.index({ user_id: 1, created_at: -1 });
messageSchema.index({ is_flagged: 1, created_at: -1 });

const Message = mongoose.model("Message", messageSchema);

const messageRepository = {
  async create(messageData) {
    try {
      const message = new Message(messageData);
      await message.save();
      return message;
    } catch (error) {
      if (error.name === "ValidationError") {
        const fieldErrors = Object.keys(error.errors).map(
          (key) => error.errors[key].message
        );
        throw createError.validation(
          `Validation failed: ${fieldErrors.join(", ")}`,
          "create message"
        );
      }
      throw error;
    }
  },

  async findById(messageId) {
    return await Message.findById(messageId);
  },

  async delete(messageId) {
    return await Message.findByIdAndDelete(messageId);
  },

  async findByChannel(channelId, { page = 1, limit = 20 } = {}) {
    const skip = (page - 1) * limit;
    // Ensure channelId is converted to number for consistent matching
    const numericChannelId = parseInt(channelId);
    const filter = { channel_id: numericChannelId };

    const pipeline = [
      { $match: filter },
      {
        $facet: {
          messages: [
            { $sort: { created_at: -1 } },
            { $skip: skip },
            { $limit: limit },
          ],
          totalCount: [{ $count: "count" }],
        },
      },
    ];

    const [result] = await Message.aggregate(pipeline);
    const messages = result.messages || [];
    const total = result.totalCount[0]?.count || 0;

    const finalResult = {
      messages: messages.reverse(),
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
        hasMore: page * limit < total,
      },
    };

    return finalResult;
  },

  async findRecent(channelId, since) {
    const filter = {
      channel_id: channelId,
      created_at: { $gt: since },
    };

    return await Message.find(filter).sort({ created_at: 1 }).lean().exec();
  },

  async findFlagged({ page = 1, limit = 20, channel_id = null } = {}) {
    const skip = (page - 1) * limit;

    const matchQuery = { is_flagged: true };
    if (channel_id) {
      matchQuery.channel_id = channel_id;
    }
    const pipeline = [
      { $match: matchQuery },
      {
        $facet: {
          messages: [
            { $sort: { created_at: -1 } },
            { $skip: skip },
            { $limit: limit },
          ],
          totalCount: [{ $count: "count" }],
        },
      },
    ];

    const [result] = await Message.aggregate(pipeline);
    const messages = result.messages || [];
    const total = result.totalCount[0]?.count || 0;

    return {
      messages,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
        hasMore: page * limit < total,
      },
    };
  },

  async findByUser(userId, { page = 1, limit = 20 } = {}) {
    const skip = (page - 1) * limit;
    const filter = { user_id: userId };

    const pipeline = [
      { $match: filter },
      {
        $facet: {
          messages: [
            { $sort: { created_at: -1 } },
            { $skip: skip },
            { $limit: limit },
          ],
          totalCount: [{ $count: "count" }],
        },
      },
    ];

    const [result] = await Message.aggregate(pipeline);
    const messages = result.messages || [];
    const total = result.totalCount[0]?.count || 0;

    return {
      messages,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
        hasMore: page * limit < total,
      },
    };
  },

  async flagMessage(messageId) {
    const message = await this.findById(messageId);
    if (!message) throw createError.notFound("Message", messageId);

    message.is_flagged = true;
    await message.save();
    return message;
  },
};

const messageService = {
  async createMessage(messageData) {
    if (!messageData.content || !messageData.content.trim()) {
      throw createError.validation(
        "Message content is required",
        "create message"
      );
    }

    if (messageData.content.length > 2000) {
      throw createError.validation(
        "Message content cannot exceed 2000 characters",
        "create message"
      );
    }

    if (!messageData.channel_id) {
      throw createError.validation("Channel ID is required", "create message");
    }

    if (!messageData.user_id) {
      throw createError.validation("User ID is required", "create message");
    }

    // profanity filter
    const moderationResult = moderationService.moderateContent(
      messageData.content.trim(),
      messageData.user_id
    );

    const message = await messageRepository.create({
      channel_id: messageData.channel_id,
      user_id: messageData.user_id,
      content: moderationResult.moderated_content,
      is_flagged: moderationResult.automated_flag,
    });

    // socket event for real-time delivery
    this._emitNewMessage(message);

    const safeMessage = this._getSafeMessageData(message);
    return safeMessage;
  },

  async getChannelMessages(channelId, userId, params = {}) {
    if (!channelId)
      throw createError.validation(
        "Channel ID is required",
        "get channel messages"
      );
    if (!userId)
      throw createError.validation(
        "User ID is required",
        "get channel messages"
      );

    const result = await messageRepository.findByChannel(channelId, params);

    if (!userRepository) {
      throw createError.notFound("User repository");
    }

    const messagesWithUsers = await Promise.all(
      result.messages.map(async (message) => {
        const messageUser = await userRepository.findById(message.user_id);
        const safeMessage = this._getSafeMessageData(message);
        return {
          ...safeMessage,
          user: messageUser ? messageUser.toJSON() : null,
        };
      })
    );

    return {
      ...result,
      messages: messagesWithUsers,
    };
  },

  async deleteMessage(messageId, userId, userRole) {
    const message = await messageRepository.findById(messageId);
    if (!message) throw createError.notFound("Message", messageId);

    const canDeleteGlobal =
      message.user_id === userId ||
      userRole === "moderator" ||
      userRole === "admin";

    let canDeleteChannel = false;
    if (!canDeleteGlobal && channelMemberRepository) {
      const membership = await channelMemberRepository.findActive(
        message.channel_id,
        userId
      );
      canDeleteChannel = membership && membership.role === "admin";
    }

    if (!canDeleteGlobal && !canDeleteChannel) {
      throw createError.forbidden("Permission denied", "delete message");
    }

    const messageForSocket = await messageRepository.findById(messageId);
    await messageRepository.delete(messageId);

    // Emit socket event for real-time deletion
    if (messageForSocket) {
      this._emitMessageDeleted(messageForSocket);
    }

    return true;
  },

  async flagMessage(messageId, userId, reason) {
    if (!reason || reason.trim().length === 0) {
      throw createError.validation("Flag reason is required", "flag message");
    }

    if (reason.length > 200) {
      throw createError.validation(
        "Flag reason cannot exceed 200 characters",
        "flag message"
      );
    }

    const message = await messageRepository.flagMessage(messageId);
    return this._getSafeMessageData(message);
  },

  async getFlaggedMessages(params = {}) {
    const result = await messageRepository.findFlagged(params);

    // Add user information to each flagged message
    const messagesWithUsers = await Promise.all(
      result.messages.map(async (msg) => {
        try {
          const user = await userRepository.findById(msg.user_id);
          return {
            ...this._getSafeMessageData(msg),
            user: user
              ? {
                  id: user.id,
                  username: user.username,
                }
              : {
                  id: msg.user_id,
                  username: "Unknown User",
                },
          };
        } catch (error) {
          console.error("Error fetching user for flagged message:", error);
          return {
            ...this._getSafeMessageData(msg),
            user: {
              id: msg.user_id,
              username: "Unknown User",
            },
          };
        }
      })
    );

    return {
      ...result,
      messages: messagesWithUsers,
    };
  },

  _getSafeMessageData(message) {
    const messageData = message.toObject ? message.toObject() : message;

    return messageData;
  },

  _emitNewMessage(message) {
    if (socketService && socketService.broadcastNewMessage) {
      socketService.broadcastNewMessage(message);
    } else {
      console.log("Socket service not available for broadcasting");
    }
  },

  _emitMessageDeleted(message) {
    if (socketService && socketService.broadcastMessageDeleted) {
      socketService.broadcastMessageDeleted({
        message_id: message._id,
        channel_id: message.channel_id,
      });
    }
  },
};

let userRepository = null;
let channelMemberRepository = null;
let socketService = null;

function initializeDependencies(dependencies) {
  userRepository = dependencies.userRepository;
  channelMemberRepository = dependencies.channelMemberRepository;
  socketService = dependencies.socketService;
}

module.exports = {
  Message,
  messageRepository,
  messageService,
  initializeDependencies,

  createMessage: messageService.createMessage,
  getChannelMessages: messageService.getChannelMessages,
  deleteMessage: messageService.deleteMessage,
  flagMessage: messageService.flagMessage,
  getFlaggedMessages: messageService.getFlaggedMessages,
};
