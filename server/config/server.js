const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const compression = require("compression");
const morgan = require("morgan");

const { apiLimiter } = require("../middleware/rate-limiter.middleware");

const setupSecurity = (app) => {
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginEmbedderPolicy: false,
      hsts: {
        maxAge: 31536000,
        includeSubDomains: true,
        preload: true,
      },
      frameguard: { action: "deny" },
      xssFilter: true,
      noSniff: true,
    })
  );
};

const setupCORS = (app) => {
  app.use(
    cors({
      origin: [
        "http://localhost:3000",   // Same server
        "http://127.0.0.1:5500",   // Live Server
        "http://localhost:5500",   // Live Server alternate
        "file://",                 // Direct file opening
        null                       // Allow null origin for file:// protocol
      ],
      credentials: true,
      methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    })
  );
};

const setupBasicMiddleware = (app) => {
  app.use(compression());

  if (process.env.NODE_ENV !== "production") {
    app.use(morgan("dev"));
  } else {
    app.use(morgan("combined"));
  }

  app.use(
    express.json({
      limit: "10mb",
      strict: true,
    })
  );
  app.use(
    express.urlencoded({
      extended: true,
      limit: "10mb",
      parameterLimit: 1000,
    })
  );

  // api rate limiting
  app.use("/api", apiLimiter);
};

const setupMiddleware = (app) => {
  setupSecurity(app);
  setupCORS(app);
  setupBasicMiddleware(app);
};

const setupEnvironmentSpecific = (app) => {
  // for prod
  if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);

    app.use((req, res, next) => {
      res.setHeader("X-Powered-By", "Chat App");
      next();
    });
  } else {
    // for dev
    app.use((req, res, next) => {
      res.setHeader("X-Development-Mode", "true");
      next();
    });
  }
};

module.exports = {
  setupMiddleware,
  setupSecurity,
  setupCORS,
  setupBasicMiddleware,
  setupEnvironmentSpecific,
};
