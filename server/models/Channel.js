const { DataTypes, Op } = require("sequelize");
const { sequelize } = require("../config/database");
const { createError } = require("../utils/errors.util");

// Dependencies will be injected through index.js to avoid circular imports
let userRepository, channelMemberRepository, channelMemberService;

const Channel = sequelize.define(
  "Channel",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
      validate: {
        len: [1, 100],
        notEmpty: true,
      },
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    is_private: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      allowNull: false,
    },
    created_by: {
      type: DataTypes.INTEGER,
      allowNull: false,
      references: {
        model: "users",
        key: "id",
      },
    },
  },
  {
    tableName: "channels",
    timestamps: true,
    underscored: true,

    indexes: [
      { fields: ["name"] },
      { fields: ["is_private"] },
      { fields: ["created_by"] },
    ],
  }
);

const channelRepository = {
  async create(channelData, transaction = null) {
    try {
      return await Channel.create(channelData, { transaction });
    } catch (error) {
      if (error.name === "SequelizeUniqueConstraintError") {
        const field = error.errors[0].path;
        throw createError.conflict(`${field} already exists`);
      }
      throw error;
    }
  },

  async findById(id, options = {}) {
    return await Channel.findByPk(id, options);
  },

  async findByName(name, options = {}) {
    return await Channel.findOne({
      where: { name },
      ...options,
    });
  },

  async findWithPagination({ page = 1, limit = 20, filters = {} }) {
    const offset = (page - 1) * limit;
    const whereClause = this._buildWhereClause(filters);

    const result = await Channel.findAndCountAll({
      where: whereClause,
      limit,
      offset,
      order: [["updated_at", "DESC"]],
    });

    return {
      channels: result.rows,
      pagination: {
        page,
        limit,
        total: result.count,
        pages: Math.ceil(result.count / limit),
        hasMore: page * limit < result.count,
      },
    };
  },

  async findUserChannels(userId) {
    if (!userRepository) {
      throw createError.notFound("User repository");
    }

    return await Channel.findAll({
      include: [
        {
          model: userRepository.model,
          as: "members",
          where: { id: userId },
          through: {
            attributes: ["role", "joined_at"],
          },
        },
      ],
      order: [["updated_at", "DESC"]],
    });
  },

  _buildWhereClause(filters) {
    const whereClause = {};

    if (filters.is_private !== undefined)
      whereClause.is_private = filters.is_private;
    if (filters.created_by) whereClause.created_by = filters.created_by;
    if (filters.search) {
      whereClause[Op.or] = [
        { name: { [Op.iLike]: `%${filters.search}%` } },
        { description: { [Op.iLike]: `%${filters.search}%` } },
      ];
    }

    return whereClause;
  },
};

const channelService = {
  async createChannel(channelData, creatorId) {
    if (!channelData.name) {
      throw createError.validation("Channel name is required");
    }

    if (channelData.name.length < 1 || channelData.name.length > 100) {
      throw createError.validation("Channel name must be between 1 and 100 characters");
    }

    // Check if channel with this name already exists
    const existingChannel = await channelRepository.findByName(
      channelData.name
    );
    if (existingChannel) {
      throw createError.conflict(`Channel with name '${channelData.name}' already exists`);
    }

    // Start transaction
    const result = await sequelize.transaction(async (transaction) => {
      const channel = await channelRepository.create(
        {
          name: channelData.name,
          description: channelData.description,
          is_private: channelData.is_private || false,
          created_by: creatorId,
        },
        transaction
      );
      if (!channelMemberService) {
        throw createError.notFound("ChannelMember service");
      }
      await channelMemberService.addMember(channel.id, creatorId, {
        role: "admin",
        transaction,
      });

      // Add channel creator to socket room
      if (this._joinUserToChannel) {
        this._joinUserToChannel(creatorId, channel.id);
      }

      return channel;
    });

    return this._getSafeChannelData(result);
  },

  async getUserChannels(userId, userRole = "member") {
    let channels = [];
    if (userRole === "admin" || userRole === "moderator") {
      channels = await channelRepository.findAll();
    }
    channels = await channelRepository.findUserChannels(userId);
    return channels.map((channel) => this._getSafeChannelData(channel));
  },

  async getPublicChannels(page = 1, limit = 20, search = null, userId = null) {
    const filters = { is_private: false };
    if (search) filters.search = search;

    const result = await channelRepository.findWithPagination({
      page,
      limit,
      filters,
    });

    if (!channelMemberRepository) {
      throw createError.notFound("ChannelMember repository");
    }
    const channelsWithExtras = await Promise.all(
      result.channels.map(async (channel) => {
        const memberCount = await channelMemberRepository.countByChannel(
          channel.id
        );
        let isMember = false;

        if (userId) {
          const membership = await channelMemberRepository.findActive(
            channel.id,
            userId
          );
          isMember = !!membership;
        }

        return {
          ...this._getSafeChannelData(channel),
          member_count: memberCount,
          is_member: isMember,
        };
      })
    );

    return {
      ...result,
      channels: channelsWithExtras,
    };
  },

  async joinChannel(channelId, userId, invitedBy = null) {
    const channel = await channelRepository.findById(channelId);
    if (!channel) throw createError.notFound("Channel", channelId);

    if (!channelMemberService) {
      throw createError.notFound("ChannelMember service");
    }
    await channelMemberService.addMember(channelId, userId, {
      role: "member",
    });

    // Add user to socket room when joining channel
    if (this._joinUserToChannel) {
      this._joinUserToChannel(userId, channelId);
    }

    return this._getSafeChannelData(channel);
  },

  async leaveChannel(channelId, userId) {
    const channel = await channelRepository.findById(channelId);
    if (!channel) throw createError.notFound("Channel", channelId);

    if (channel.created_by === userId) {
      throw createError.forbidden(
        "Channel creator cannot leave."
      );
    }

    if (!channelMemberService) {
      throw createError.notFound("ChannelMember service");
    }

    await channelMemberService.leave(channelId, userId);

    return true;
  },

  async hasAccess(channelId, userId) {
    const channel = await channelRepository.findById(channelId);
    if (!channel) return false;
    if (!channel.is_private) return true;
    if (!channelMemberService) {
      throw createError.notFound("ChannelMember service");
    }
    return await channelMemberService.hasAccess(channelId, userId);
  },

  async isMember(channelId, userId) {
    if (!channelMemberService) {
      throw createError.notFound("ChannelMember service");
    }
    return await channelMemberService.hasAccess(channelId, userId);
  },

  async getChannelMembers(channelId, page = 1, limit = 50) {
    if (!channelMemberService) {
      throw createError.notFound("ChannelMember service");
    }
    return await channelMemberService.getChannelMembers(channelId, {
      page,
      limit,
    });
  },

  async getChannelMembersWithStatus(
    channelId,
    currentUserId,
    page = 1,
    limit = 50
  ) {
    if (!channelMemberService) {
      throw createError.notFound(
        "ChannelMember service not injected."
      );
    }

    // Get basic member data
    const result = await channelMemberService.getChannelMembers(channelId, {
      page,
      limit,
    });

    // Add online status via injected socket service callback
    if (this._getOnlineStatus) {
      const membersWithStatus = result.members.map((member) => ({
        ...member,
        status: this._getOnlineStatus(member.user_id),
      }));

      return {
        ...result,
        members: membersWithStatus,
      };
    }

    return result;
  },

  _getSafeChannelData(channel) {
    const channelData = channel.toJSON();
    return channelData;
  },

  _filterAllowedUpdates(updates) {
    const allowedFields = ["name", "description"];
    const filtered = {};

    for (const field of allowedFields) {
      if (updates[field] !== undefined) {
        filtered[field] = updates[field];
      }
    }

    return filtered;
  },
};
// initialize dependencies to avoid circular imports
function initializeDependencies(dependencies) {
  userRepository = dependencies.userRepository;
  channelMemberRepository = dependencies.channelMemberRepository;
  channelMemberService = dependencies.channelMemberService;
}

module.exports = {
  Channel,
  channelRepository,
  channelService,
  initializeDependencies,

  createChannel: channelService.createChannel,
  getUserChannels: channelService.getUserChannels,
  getPublicChannels: channelService.getPublicChannels,
  joinChannel: channelService.joinChannel,
  leaveChannel: channelService.leaveChannel,
  hasAccess: channelService.hasAccess,
  isMember: channelService.isMember,
  getChannelMembers: channelService.getChannelMembers,
  getChannelMembersWithStatus: channelService.getChannelMembersWithStatus,
};
