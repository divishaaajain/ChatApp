const { DataTypes, Op } = require('sequelize');
const { sequelize } = require('../config/database');
const { createError } = require('../utils/errors.util');

let User, Channel, channelRepository, userRepository;

const ChannelMember = sequelize.define('ChannelMember', {
  channel_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'channels',
      key: 'id'
    }
  },
  user_id: {
    type: DataTypes.INTEGER,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  joined_at: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    allowNull: false
  },
  role: {
    type: DataTypes.ENUM('member', 'admin'),
    defaultValue: 'member',
    allowNull: false
  }
}, {
  tableName: 'channel_members',
  timestamps: false,
  underscored: true,
  
  indexes: [
    { fields: ['channel_id', 'user_id'], unique: true },
    { fields: ['channel_id'] },
    { fields: ['user_id'] },
    { fields: ['role'] },
    { fields: ['joined_at'] }
  ]
});

const channelMemberRepository = { 
  async create(membershipData, transaction = null) {
    try {
      const existingMember = await this.findActive(membershipData.channel_id, membershipData.user_id, { transaction });
      if (existingMember) {
        throw createError.conflict('User is already a member of this channel');
      }
      
      return await ChannelMember.create(membershipData, { transaction });
    } catch (error) {
      console.error('Repository: Create membership error:', error);
      throw error;
    }
  },

  async findActive(channelId, userId, options = {}) {
    const { transaction = null } = options;
    return await ChannelMember.findOne({
      where: {
        channel_id: channelId,
        user_id: userId
      },
      transaction
    });
  },

  async findById(membershipId) {
    return await ChannelMember.findByPk(membershipId);
  },

  async findByChannel(channelId, options = {}) {
    const { page = 1, limit = 50, role = null } = options;
    const offset = (page - 1) * limit;
    
    const whereClause = { channel_id: channelId };
    if (role) whereClause.role = role;
    
    return await ChannelMember.findAndCountAll({
      where: whereClause,
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'username', 'email', 'role']
        }
      ],
      limit,
      offset,
      order: [['joined_at', 'ASC']]
    });
  },

  async findByUser(userId, options = {}) {
    const { page = 1, limit = 50 } = options;
    const offset = (page - 1) * limit;
    
    const whereClause = { user_id: userId };
    
    return await ChannelMember.findAndCountAll({
      where: whereClause,
      include: [
        {
          model: Channel,
          as: 'channel',
          attributes: ['id', 'name', 'description', 'is_private']
        }
      ],
      limit,
      offset,
      order: [['joined_at', 'DESC']]
    });
  },

  async leave(channelId, userId, transaction = null) {
    const membership = await this.findActive(channelId, userId);
    if (!membership) {
      throw createError.notFound('Channel membership', `${userId} in channel ${channelId}`);
    }
    
    return await membership.destroy({ transaction });
  },

  async countByChannel(channelId, options = {}) {
    const { transaction = null } = options;
    const whereClause = { channel_id: channelId };
    
    return await ChannelMember.count({ 
      where: whereClause,
      transaction 
    });
  },

  async findAdmins(channelId) {
    return await ChannelMember.findAll({
      where: {
        channel_id: channelId,
        role: 'admin'
      },
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'username', 'email']
        }
      ]
    });
  },

};

const channelMemberService = {
  async addMember(channelId, userId, options = {}) {
    const { role = 'member', transaction = null } = options;
    
    if (!channelRepository) {
      throw createError.notFound('Channel repository');
    }
    const channel = await channelRepository.findById(channelId, { transaction });
    if (!channel) {
      throw createError.notFound('Channel', channelId);
    }
    
    const membershipData = {
      channel_id: channelId,
      user_id: userId,
      role
    };
    
    return await channelMemberRepository.create(membershipData, transaction);
  },

  async _handleAdminRemoval(channelId, leavingUserId) {
    const remainingAdmins = await ChannelMember.count({
      where: {
        channel_id: channelId,
        user_id: { [Op.ne]: leavingUserId },
        role: 'admin'
      }
    });

    // Only promote if no other admins remain
    if (remainingAdmins === 0) {
      await this._promoteNextAdmin(channelId, leavingUserId);
    }
  },

  async _promoteNextAdmin(channelId, leavingUserId) {
    const nextMember = await ChannelMember.findOne({
      where: {
        channel_id: channelId,
        user_id: { [Op.ne]: leavingUserId },
        role: 'member' // only promote regular members, not other admins
      },
      order: [['joined_at', 'ASC']] // Earliest joiner gets promoted
    });

    if (nextMember) {
      await nextMember.update({
        role: 'admin'
      });
    }
  },

  async hasAccess(channelId, userId) {
    const membership = await channelMemberRepository.findActive(channelId, userId);
    return !!membership;
  },

  async hasPermission(channelId, userId, permission) {
    const membership = await channelMemberRepository.findActive(channelId, userId);
    if (!membership) return false;
    
    switch (permission) {
      case 'admin':
        return membership.role === 'admin';
      default:
        return true;
    }
  },

  async getChannelMembers(channelId, options = {}) {
    const result = await channelMemberRepository.findByChannel(channelId, options);
    
    // Fetch user details for each member
    const membersWithUserData = await Promise.all(
      result.rows.map(async (member) => {
        try {
          const user = await userRepository.findById(member.user_id);
          return {
            user_id: member.user_id,
            username: user ? user.username : "Unknown User", 
            role: member.role,
            joined_at: member.joined_at,
            status: "offline"
          };
        } catch (error) {
          console.error("Error fetching user for member:", error);
          return {
            user_id: member.user_id,
            username: "Unknown User",
            role: member.role,
            joined_at: member.joined_at,
            status: "offline"
          };
        }
      })
    );
    
    return {
      members: membersWithUserData,
      pagination: {
        page: options.page || 1,
        limit: options.limit || 50,
        total: result.count,
        pages: Math.ceil(result.count / (options.limit || 50)),
        hasMore: ((options.page || 1) * (options.limit || 50)) < result.count
      }
    };
  },

  async getUserChannels(userId, options = {}) {
    const result = await channelMemberRepository.findByUser(userId, options);
    
    return {
      channels: result.rows,
      pagination: {
        page: options.page || 1,
        limit: options.limit || 50,
        total: result.count,
        pages: Math.ceil(result.count / (options.limit || 50)),
        hasMore: ((options.page || 1) * (options.limit || 50)) < result.count
      }
    };
  },

  async getMemberStats(channelId) {
    const [total, admins] = await Promise.all([
      channelMemberRepository.countByChannel(channelId),
      ChannelMember.count({
        where: { channel_id: channelId, role: 'admin' }
      })
    ]);
    
    return {
      total_members: total,
      admins,
      regular_members: total - admins
    };
  },

  async leave(channelId, userId, transaction = null) {
    return await channelMemberRepository.leave(channelId, userId, transaction);
  }
};

function initializeDependencies(dependencies) {
  User = dependencies.User;
  Channel = dependencies.Channel;
  channelRepository = dependencies.channelRepository;
  userRepository = dependencies.userRepository;
}

module.exports = {
  ChannelMember,
  channelMemberRepository,
  channelMemberService,
  initializeDependencies,

  createMembership: channelMemberService.addMember,
  getMembersByChannel: channelMemberService.getChannelMembers,
  getChannelsByUser: channelMemberService.getUserChannels,
  checkAccess: channelMemberService.hasAccess,
  checkPermission: channelMemberService.hasPermission,
  getStats: channelMemberService.getMemberStats,
  leave: channelMemberService.leave
};
