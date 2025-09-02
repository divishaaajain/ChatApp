// Central route configuration - Pure API Server
const express = require('express');

const authRoutes = require('./auth.routes');
const channelRoutes = require('./channel.routes');
const messageRoutes = require('./message.routes');

const setupAPIRoutes = (app) => {
  app.use('/api/auth', authRoutes);
  app.use('/api/channels', channelRoutes);
  app.use('/api/messages', messageRoutes);
};

const setupRoutes = (app) => {
  // Only setup API routes - no frontend serving
  setupAPIRoutes(app);
  
  // 404 handler for unknown API routes
  app.use('/api/*', (req, res) => {
    res.status(404).json({
      error: 'API endpoint not found',
      code: 'ENDPOINT_NOT_FOUND',
      path: req.path
    });
  });
};

module.exports = {
  setupRoutes,
  setupAPIRoutes
};
