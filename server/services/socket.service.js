const socketIo = require("socket.io");
const jwt = require("jsonwebtoken");
const {
  userRepository,
  channelService,
  messageService,
  channelMemberService,
} = require("../models");
const moderationService = require("./moderation.service");
const {
  checkSocketRateLimit,
} = require("../middleware/rate-limiter.middleware");

let io = null;
const connectedUsers = new Map(); // userId -> { socketId, status, channels, lastSeen }
const userSockets = new Map(); // socketId -> userId
const typingUsers = new Map(); // channelId -> Set of userIds

// Initialize Socket.IO server
const initialize = (server) => {
  io = socketIo(server, {
    cors: {
      origin: [
        "http://localhost:3000", // Same server
        "http://127.0.0.1:5500", // Live Server
        "http://localhost:5500", // Live Server alternate
        "file://", // Direct file opening
        null, // Allow null origin for file:// protocol
      ],
      methods: ["GET", "POST"],
      credentials: true,
    },
    transports: ["websocket", "polling"],
  });

  setupMiddleware();
  setupEventHandlers();

  console.log("Socket.IO initialized");
  return io;
};

const setupMiddleware = () => {
  io.use(async (socket, next) => {
    try {
      const token =
        socket.handshake.auth.token ||
        socket.handshake.headers.authorization?.replace("Bearer ", "");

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
    } catch (error) {
      console.error("Socket authentication error:", error.message);
      return next(new Error("Authentication failed"));
    }
  });
};

const setupEventHandlers = () => {
  io.on("connection", (socket) => {
    handleConnection(socket);
  });
};

// new socket connection
const handleConnection = async (socket) => {
  const user = socket.user;

  // user connection info
  connectedUsers.set(user.id, {
    socketId: socket.id,
    status: "online",
    channels: new Set(),
    lastSeen: new Date(),
  });
  userSockets.set(socket.id, user.id);

  socket.emit("user_status_self", {
    status: "online",
    user_id: user.id,
  });

  await joinUserChannels(socket, user.id);

  broadcastUserStatus(user.id, "online");

  // event handlers for socket
  setupSocketEvents(socket);

  socket.on("disconnect", () => {
    handleDisconnection(socket);
  });
};

const joinUserChannels = async (socket, userId) => {
  try {
    const userChannels = await channelService.getUserChannels(userId);
    const userConnection = connectedUsers.get(userId);

    for (const channel of userChannels) {
      const roomName = `channel_${channel.id}`;
      socket.join(roomName);
      userConnection.channels.add(channel.id);

      socket.to(roomName).emit("user_online", {
        user_id: userId,
        username: socket.user.username,
      });

      const channelMembers = await getChannelMembersWithStatus(channel.id);
      socket.to(roomName).emit("channel_members_update", {
        channel_id: channel.id,
        members: channelMembers,
      });
    }
  } catch (error) {
    console.error("Error joining user channels:", error);
  }
};

const setupSocketEvents = (socket) => {
  const user = socket.user;
  // typing indicators
  socket.on("typing_start", (data) => {
    try {
      const { channel_id } = data;

      if (!typingUsers.has(channel_id)) {
        typingUsers.set(channel_id, new Set());
      }

      typingUsers.get(channel_id).add(user.id);

      const roomName = `channel_${channel_id}`;
      socket.to(roomName).emit("user_typing", {
        user_id: user.id,
        username: user.username,
        channel_id,
      });
    } catch (error) {
      console.error("Typing start error:", error);
    }
  });

  socket.on("typing_stop", (data) => {
    try {
      const { channel_id } = data;

      if (typingUsers.has(channel_id)) {
        typingUsers.get(channel_id).delete(user.id);

        if (typingUsers.get(channel_id).size === 0) {
          typingUsers.delete(channel_id);
        }
      }

      const roomName = `channel_${channel_id}`;
      socket.to(roomName).emit("user_stop_typing", {
        user_id: user.id,
        username: user.username,
        channel_id,
      });
    } catch (error) {
      console.error("Typing stop error:", error);
    }
  });
};

const broadcastNewMessage = async (message) => {
  try {
    const user = await userRepository.findById(message.user_id);
    const plainMessage = message.toObject ? message.toObject() : message;
    const messageWithUser = {
      ...plainMessage,
      user: user ? user.toJSON() : null,
    };

    const roomName = `channel_${plainMessage.channel_id}`;

    io.to(roomName).emit("new_message", messageWithUser);

    const senderConnection = connectedUsers.get(plainMessage.user_id);
    if (senderConnection) {
      io.to(senderConnection.socketId).emit("message_delivered", {
        message_id: plainMessage._id,
        channel_id: plainMessage.channel_id,
        delivered_at: new Date(),
      });
    } else {
      console.log("Sender not found for delivery confirmation");
    }
  } catch (error) {
    console.error("Error broadcasting new message:", error);
  }
};

const broadcastMessageDeleted = (data) => {
  try {
    const roomName = `channel_${data.channel_id}`;
    io.to(roomName).emit("message_deleted", data);
  } catch (error) {
    console.error("Error broadcasting message deletion:", error);
  }
};

// socket disconnection
const handleDisconnection = async (socket) => {
  const userId = userSockets.get(socket.id);

  if (userId) {
    const userConnection = connectedUsers.get(userId);
    const userChannels = userConnection
      ? Array.from(userConnection.channels)
      : [];

    for (const [channelId, typingSet] of typingUsers.entries()) {
      if (typingSet.has(userId)) {
        typingSet.delete(userId);
        socket.to(`channel_${channelId}`).emit("user_stop_typing", {
          user_id: userId,
          username: socket.user.username,
          channel_id: channelId,
        });
      }
    }

    connectedUsers.delete(userId);
    userSockets.delete(socket.id);
    socket.emit("user_status_self", {
      status: "offline",
      user_id: userId,
    });

    broadcastUserStatus(userId, "offline");

    for (const channelId of userChannels) {
      try {
        const channelMembers = await getChannelMembersWithStatus(channelId);
        socket.to(`channel_${channelId}`).emit("channel_members_update", {
          channel_id: channelId,
          members: channelMembers,
        });
      } catch (error) {
        console.error(
          `Error updating channel members for channel ${channelId}:`,
          error
        );
      }
    }
  }
};

const broadcastUserStatus = (userId, status) => {
  const userConnection = connectedUsers.get(userId);
  if (userConnection) {
    for (const channelId of userConnection.channels) {
      io.to(`channel_${channelId}`).emit("user_status", {
        user_id: userId,
        status,
      });
    }
  }
};

const getChannelOnlineUsers = async (channelId) => {
  const onlineUsers = [];

  for (const [userId, connection] of connectedUsers.entries()) {
    if (connection.channels.has(channelId)) {
      try {
        const user = await userRepository.findById(userId);
        onlineUsers.push({
          user_id: userId,
          username: user ? user.username : "Unknown User",
          status: connection.status,
          last_seen: connection.lastSeen,
        });
      } catch (error) {
        console.error("Error fetching user for online list:", error);
        onlineUsers.push({
          user_id: userId,
          username: "Unknown User",
          status: connection.status,
          last_seen: connection.lastSeen,
        });
      }
    }
  }

  return onlineUsers;
};

const getChannelMembersWithStatus = async (channelId, currentUserId = null) => {
  try {
    const result = await channelMemberService.getChannelMembers(channelId);
    const members = result.members || [];

    const membersWithStatus = await Promise.all(
      members.map(async (member) => {
        try {
          // Get user info
          const user = await userRepository.findById(member.user_id);

          const connection = connectedUsers.get(member.user_id);
          const isOnline = !!connection;

          return {
            user_id: member.user_id,
            username: user ? user.username : "Unknown User",
            role: member.role || "member",
            status: isOnline ? connection.status : "offline",
            joined_at: member.joined_at,
            last_seen: connection ? connection.lastSeen : null,
          };
        } catch (error) {
          console.error("Error fetching member info:", error);
          return {
            user_id: member.user_id,
            username: "Unknown User",
            role: member.role || "member",
            status: "offline",
            joined_at: member.joined_at,
            last_seen: null,
          };
        }
      })
    );

    membersWithStatus.sort((a, b) => {
      // current user first
      if (currentUserId) {
        if (a.user_id === currentUserId) return -1;
        if (b.user_id === currentUserId) return 1;
      }

      if (a.status === "online" && b.status !== "online") return -1;
      if (b.status === "online" && a.status !== "online") return 1;

      // alphabetically by username
      return (a.username || "").localeCompare(b.username || "");
    });

    return membersWithStatus;
  } catch (error) {
    console.error("Error getting channel members with status:", error);
    return [];
  }
};

const getIO = () => {
  return io;
};

const getConnectedUsersCount = () => {
  return connectedUsers.size;
};

const getUserStatus = (userId) => {
  const connection = connectedUsers.get(userId);
  return connection ? connection.status : "offline";
};

const emitToChannel = (channelId, event, data) => {
  if (io) {
    io.to(`channel_${channelId}`).emit(event, data);
  }
};

const emitToUser = (userId, event, data) => {
  const connection = connectedUsers.get(userId);
  if (connection && io) {
    io.to(connection.socketId).emit(event, data);
  }
};

const getSocketStats = () => {
  return {
    connectedUsers: connectedUsers.size,
    totalSockets: userSockets.size,
    activeTypingChannels: typingUsers.size,
    typingUsers: Array.from(typingUsers.entries()).reduce(
      (acc, [channelId, users]) => {
        acc[channelId] = users.size;
        return acc;
      },
      {}
    ),
  };
};

const shutdown = () => {
  if (io) {
    io.close();
    connectedUsers.clear();
    userSockets.clear();
    typingUsers.clear();
    console.log("Socket.IO shutdown complete");
  }
};

// Join user to channel room when they join via API
const joinUserToChannel = (userId, channelId) => {
  const userConnection = connectedUsers.get(userId);

  if (userConnection && io) {
    const socket = io.sockets.sockets.get(userConnection.socketId);

    if (socket) {
      const roomName = `channel_${channelId}`;

      socket.join(roomName);
      userConnection.channels.add(channelId);

      // Notify other users in the channel
      socket.to(roomName).emit("user_joined_channel", {
        user_id: userId,
        username: socket.user?.username || "Unknown User",
        channel_id: channelId,
      });
    } else {
      console.log(`Socket not found for user ${userId}`);
    }
  } else {
    console.log(`User ${userId} not connected or IO not available`);
    console.log(`Connected users:`, Array.from(connectedUsers.keys()));
  }
};

module.exports = {
  initialize,
  shutdown,
  getIO,
  getConnectedUsersCount,
  getUserStatus,
  getSocketStats,
  emitToChannel,
  emitToUser,
  broadcastUserStatus,
  getChannelOnlineUsers,
  setupMiddleware,
  setupEventHandlers,
  handleConnection,
  handleDisconnection,
  broadcastNewMessage,
  broadcastMessageDeleted,
  joinUserToChannel,
};
