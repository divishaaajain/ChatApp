const { Sequelize } = require("sequelize");
// require("dotenv").config();

// sequelize instance
const sequelize = new Sequelize(
  process.env.PG_DATABASE,
  process.env.PG_USERNAME,
  process.env.PG_PASSWORD,
  {
    host: process.env.PG_HOST,
    port: parseInt(process.env.PG_PORT),
    dialect: "postgres",
    logging: process.env.NODE_ENV === "development" ? console.log : false,
    pool: {
      max: 20,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
    define: {
      timestamps: true,
      underscored: false,
      freezeTableName: false,
    },

    dialectOptions:
      process.env.NODE_ENV === "production"
        ? {
            ssl: {
              require: true,
              rejectUnauthorized: false,
            },
          }
        : {},
  }
);

let isConnected = false;
const connectPostgreSQL = async () => {
  try {
    await sequelize.authenticate();
    console.log("PostgreSQL connected successfully");
    isConnected = true;
    return sequelize;
  } catch (error) {
    console.error("PostgreSQL connection error:", error.message);

    if (process.env.NODE_ENV === "production") {
      throw error;
    }
    isConnected = false;
    return null;
  }
};

const syncModels = async (force = false) => {
  if (!sequelize) {
    throw new Error("PostgreSQL not connected.");
  }

  try {
    await sequelize.sync(); // {alter : true} - run this to sync the models with the database
    console.log(`PostgreSQL models synchronized successfully`);
  } catch (error) {
    console.error("Error synchronizing PostgreSQL models:", error.message);
    if (process.env.NODE_ENV === "production") {
      throw error;
    }
  }
};

const isHealthy = () => {
  return isConnected;
};

const disconnect = async () => {
  if (sequelize) {
    await sequelize.close();
    isConnected = false;
    console.log("PostgreSQL connection closed");
  }
};

const query = async (sql, replacements = {}) => {
  if (!sequelize) {
    throw new Error("PostgreSQL not connected");
  }
  return await sequelize.query(sql, { replacements });
};

module.exports = {
  sequelize,
  connectPostgreSQL,
  syncModels,
  isHealthy,
  disconnect,
  query,
};
