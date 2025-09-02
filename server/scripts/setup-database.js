const { initializeDatabases, syncModels } = require("../config/database");
require("dotenv").config();

async function setupDatabase() {
  try {
    await initializeDatabases();
    await syncModels(false);
    console.log("Database setup completed successfully");
  } catch (error) {
    console.error("Database setup failed:", error);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

if (require.main === module) {
  setupDatabase();
}

module.exports = setupDatabase;
