const { sequelize } = require("../config/database");

const {
  User,
  userRepository,
  userService,
  createUser,
  authenticateUser,
  updateUserProfile,
  getAllUsers,
} = require("./User");

const {
  Channel,
  channelRepository,
  channelService,
  initializeDependencies: initializeChannelDependencies,
  createChannel,
  getUserChannels,
  getPublicChannels,
  joinChannel,
  leaveChannel,
  hasAccess,
  isMember,
  getChannelMembers,
} = require("./Channel");

const {
  ChannelMember,
  channelMemberRepository,
  channelMemberService,
  initializeDependencies: initializeChannelMemberDependencies,
  createMembership,
  getMembersByChannel,
  getChannelsByUser,
  checkAccess,
  checkPermission,
  getStats,
} = require("./ChannelMember");

const {
  Message,
  messageRepository,
  messageService,
  initializeDependencies: initializeMessageDependencies,
  createMessage,
  getChannelMessages,
  deleteMessage,
  flagMessage,
  getFlaggedMessages,
} = require("./Message");

const setupAssociations = () => {
  // User associations
  User.hasMany(Channel, {
    foreignKey: "created_by",
    as: "created_channels",
  });

  User.belongsToMany(Channel, {
    through: ChannelMember,
    as: "channels",
    foreignKey: "user_id",
    otherKey: "channel_id",
  });

  User.hasMany(ChannelMember, {
    foreignKey: "user_id",
    as: "channel_memberships",
  });

  // Channel associations
  Channel.belongsTo(User, {
    foreignKey: "created_by",
    as: "creator",
  });

  Channel.belongsToMany(User, {
    through: ChannelMember,
    as: "members",
    foreignKey: "channel_id",
    otherKey: "user_id",
  });

  Channel.hasMany(ChannelMember, {
    foreignKey: "channel_id",
    as: "channel_members",
  });

  // ChannelMember associations
  ChannelMember.belongsTo(User, {
    foreignKey: "user_id",
    as: "user",
  });

  ChannelMember.belongsTo(Channel, {
    foreignKey: "channel_id",
    as: "channel",
  });
};

// Initialize associations
setupAssociations();

// initialize all cross-model dependencies
const initializeAllDependencies = () => {
  // channel dependencies
  initializeChannelDependencies({
    userRepository: { model: User, ...userRepository },
    channelMemberRepository,
    channelMemberService,
  });

  // channel member dependencies
  initializeChannelMemberDependencies({
    User,
    Channel,
    channelRepository,
    userRepository,
  });

  // message dependencies  
  initializeMessageDependencies({
    userRepository,
    channelMemberRepository,
  });
};

// initialize dependencies
initializeAllDependencies();

module.exports = {
  sequelize, // db connection
  User,
  Channel,
  ChannelMember,
  Message,

  userRepository,
  userService,
  createUser,
  authenticateUser,
  updateUserProfile,
  getAllUsers,

  channelRepository,
  channelService,
  createChannel,
  getUserChannels,
  getPublicChannels,
  joinChannel,
  leaveChannel,
  hasAccess,
  isMember,
  getChannelMembers,

  channelMemberRepository,
  channelMemberService,
  createMembership,
  getMembersByChannel,
  getChannelsByUser,
  checkAccess,
  checkPermission,
  getStats,

  messageRepository,
  messageService,
  createMessage,
  getChannelMessages,
  deleteMessage,
  flagMessage,
  getFlaggedMessages,

  setupAssociations,
};
