const mongoose = require('mongoose');
// require('dotenv').config();

let isConnected = false;
const connectMongoDB = async () => {
  try {
    const mongoURI = `${process.env.MONGODB_URI}`;
    
    if (!mongoURI) {
      throw new Error('MONGODB_URI environment variable is not set');
    }

    const options = {
      useNewUrlParser: true,
      useUnifiedTopology: true,
      maxPoolSize: 50,
      minPoolSize: 5,
      connectTimeoutMS: 10000,
      socketTimeoutMS: 45000,
      serverSelectionTimeoutMS: 10000,
      compressors: ['zlib'],
      zlibCompressionLevel: 6,
    };

    await mongoose.connect(mongoURI, options);
    console.log('MongoDB connected successfully');

    isConnected = true;
    setupEventListeners();
    
    return mongoose;
  } catch (error) {
    console.error('MongoDB connection error:', error.message);
    isConnected = false;
    
    if (`${process.env.NODE_ENV}` === 'production') {
      throw error;
    }
    return null;
  }
};

const setupEventListeners = () => {
  mongoose.connection.on('connected', () => {
    console.log('MongoDB connection established');
    isConnected = true;
  });

  mongoose.connection.on('error', (err) => {
    console.error('MongoDB connection error:', err);
    isConnected = false;
  });

  mongoose.connection.on('disconnected', () => {
    console.log('MongoDB disconnected');
    isConnected = false;
  });

  process.on('SIGINT', async () => {
    await disconnect();
    process.exit(0);
  });
};

const isHealthy = () => {
  return isConnected && mongoose.connection.readyState === 1;
};

const disconnect = async () => {
  if (mongoose.connection) {
    await mongoose.connection.close();
    isConnected = false;
    console.log('MongoDB connection closed');
  }
};

const getStats = async () => {
  if (!isHealthy()) {
    throw new Error('MongoDB not connected');
  }
  
  return await mongoose.connection.db.stats();
};

const createIndexes = async () => {
  if (!isHealthy()) {
    throw new Error('MongoDB not connected');
  }

  try {
    const messageCollection = mongoose.connection.db.collection('messages');
    
    await messageCollection.createIndex({ channel_id: 1, created_at: -1 });
    await messageCollection.createIndex({ user_id: 1, created_at: -1 });
    await messageCollection.createIndex({ is_flagged: 1, created_at: -1 });
  } catch (error) {
    console.error('Error creating MongoDB indexes:', error.message);
  }
};

// health check
const healthCheck = async () => {
  try {
    await mongoose.connection.db.admin().ping();
    return {
      status: 'healthy',
      readyState: mongoose.connection.readyState,
      host: mongoose.connection.host,
      port: mongoose.connection.port,
      name: mongoose.connection.name
    };
  } catch (error) {
    return {
      status: 'unhealthy',
      error: error.message
    };
  }
};

module.exports = {
  mongoose,
  connectMongoDB,
  isHealthy,
  disconnect,
  getStats,
  createIndexes,
  healthCheck
};