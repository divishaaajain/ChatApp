const { initializeDatabases } = require("../config/database");
const { syncModels } = require("../config/postgresql");
require("dotenv").config();

async function resetDatabase() {
  try {
    await initializeDatabases();
    await syncModels(true);
  } catch (error) {
    console.error("Database reset failed:", error);
    process.exit(1);
  } finally {
    process.exit(0);
  }
}

if (require.main === module) {
  setTimeout(() => {
    resetDatabase();
  }, 3000);
}

module.exports = resetDatabase;
