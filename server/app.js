const express = require("express");
const http = require("http");
require("dotenv").config();

const { initializeDatabases, databaseManager } = require("./config/database");
const {
  setupMiddleware,
  setupEnvironmentSpecific,
} = require("./config/server");
const { setupRoutes } = require("./routes");
const socketService = require("./services/socket.service");
const {
  initializeDependencies: initializeMessageDependencies,
} = require("./models/Message");
const {
  userRepository,
  channelMemberRepository,
  channelService,
} = require("./models");

const app = express();
const server = http.createServer(app);
const port = process.env.PORT;

const { handleError } = require("./utils/errors.util");

const setupErrorHandling = () => {
  app.use("/api/*", (req, res) => {
    res.status(404).json({
      success: false,
      error: {
        code: "ENDPOINT_NOT_FOUND",
        message: "API endpoint not found",
        timestamp: new Date().toISOString(),
      },
    });
  });

  // Use centralized error handler
  app.use(handleError);
};

const setupProcessHandlers = () => {
  process.on("unhandledRejection", (reason, promise) => {
    console.error("Unhandled Rejection at:", promise, "reason:", reason);
  });

  process.on("uncaughtException", (error) => {
    console.error("Uncaught Exception:", error);
    process.exit(1);
  });

  const gracefulShutdown = async (signal) => {
    console.log(`${signal} received, shutting down gracefully`);

    server.close(async () => {
      try {
        await databaseManager.shutdown();
        console.log("Process terminated gracefully");
        process.exit(0);
      } catch (error) {
        console.error("Error during shutdown:", error);
        process.exit(1);
      }
    });

    // force exit after 30 seconds
    setTimeout(() => {
      console.error(
        "Could not close connections in time, forcefully shutting down"
      );
      process.exit(1);
    }, 30000);
  };

  process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
  process.on("SIGINT", () => gracefulShutdown("SIGINT"));
};

const initializeApp = async () => {
  try {
    console.log("Initializing Chat Application");

    await initializeDatabases();
    console.log("Databases initialized");

    setupMiddleware(app);
    setupEnvironmentSpecific(app);
    console.log("Middleware configured");

    setupRoutes(app);
    console.log("Routes configured");

    // initialize web socket
    const io = socketService.initialize(server);
    app.set("io", io);
    console.log("WebSocket initialized");

    // inject socket service into message service
    initializeMessageDependencies({
      userRepository,
      channelMemberRepository,
      socketService,
    });

    // Inject socket service methods into channel service
    channelService._getOnlineStatus = socketService.getUserStatus;
    channelService._joinUserToChannel = socketService.joinUserToChannel;

    setupErrorHandling();
    setupProcessHandlers();

    console.log("Application initialized successfully");
  } catch (error) {
    console.error("Application initialization failed:", error);
    process.exit(1);
  }
};

const startServer = async () => {
  try {
    await initializeApp();

    server.listen(port, () => {
      console.log("Chat Application Server Started");
      console.log(`Server running on: http://localhost:${port}`);
      console.log(`Environment: ${process.env.NODE_ENV}`);
      console.log("WebSocket connection: ws://localhost:" + port);
    });
  } catch (error) {
    console.error("Failed to start server:", error);
    process.exit(1);
  }
};

module.exports = {
  app,
  server,
  startServer,
  initializeApp,
};

if (require.main === module) {
  startServer();
}
