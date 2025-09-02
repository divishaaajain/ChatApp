const {
  sequelize,
  connectPostgreSQL,
  syncModels: syncPgModels,
  isHealthy: isPgHealthy,
  disconnect: disconnectPg,
} = require("./postgresql");
const {
  mongoose,
  connectMongoDB,
  isHealthy: isMongoHealthy,
  disconnect: disconnectMongo,
  createIndexes,
  getStats,
  healthCheck,
} = require("./mongodb");

const initializeDatabases = async () => {
  try {
    const [pgResult, mongoResult] = await Promise.allSettled([
      connectPostgreSQL(),
      connectMongoDB(),
    ]);

    if (pgResult.status === "fulfilled" && pgResult.value) {
      await syncPgModels();
    } else {
      console.warn(
        "PostgreSQL connection failed, continuing with MongoDB only"
      );
    }

    if (mongoResult.status === "fulfilled" && mongoResult.value) {
      await createIndexes();
    } else {
      console.warn("MongoDB connection failed");
      if (process.env.NODE_ENV === "production") {
        throw new Error("MongoDB connection required in production");
      }
    }

    console.log("Database initialization completed");
  } catch (error) {
    console.error("Database initialization failed:", error);
    throw error;
  }
};

const syncModels = async (force = false) => {
  return await syncPgModels(force);
};

const databaseHealthCheck = async () => {
  const health = {
    postgres: {
      connected: isPgHealthy(),
      details: null,
    },
    mongo: {
      connected: isMongoHealthy(),
      details: null,
    },
    overall: "healthy",
  };

  try {
    if (isMongoHealthy()) {
      health.mongo.details = await healthCheck();
    }
  } catch (error) {
    health.mongo.details = { error: error.message };
  }

  if (!health.postgres.connected && !health.mongo.connected) {
    health.overall = "critical";
  } else if (!health.postgres.connected || !health.mongo.connected) {
    health.overall = "degraded";
  }

  return health;
};

const shutdown = async () => {
  await Promise.allSettled([disconnectPg(), disconnectMongo()]);

  console.log("All database connections closed");
};

const getDatabaseStats = async () => {
  const stats = {
    postgres: null,
    mongo: null,
  };

  try {
    if (isMongoHealthy()) {
      stats.mongo = await getStats();
    }
  } catch (error) {
    console.error("Error getting MongoDB stats:", error);
  }

  return stats;
};

module.exports = {
  sequelize,
  mongoose,
  initializeDatabases,
  syncModels,

  databaseManager: {
    healthCheck: databaseHealthCheck,
    shutdown,
    getStats: getDatabaseStats,
  },
};
