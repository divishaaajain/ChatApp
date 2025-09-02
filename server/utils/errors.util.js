// App class error
class AppError extends Error {
  constructor(message, statusCode, errorCode = null, isOperational = true) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.isOperational = isOperational;
    this.timestamp = new Date().toISOString();

    Error.captureStackTrace(this, this.constructor);
  }
}

const createError = {
  validation: (message, details) => {
    const error = new AppError(message, 400, "VALIDATION_ERROR");
    error.details = details;
    return error;
  },
  notFound: (resource, id) => {
    const message = id ? `${resource} with ID '${id}' not found` : `${resource} not found`;
    const error = new AppError(message, 404, "NOT_FOUND");
    error.resource = resource;
    error.identifier = id;
    return error;
  },
  conflict: (message, type) => {
    const error = new AppError(message, 409, "CONFLICT");
    error.conflictType = type;
    return error;
  },
  unauthorized: (message = "Authentication required") => {
    return new AppError(message, 401, "UNAUTHORIZED");
  },
  forbidden: (message = "Access denied", action) => {
    const error = new AppError(message, 403, "FORBIDDEN");
    error.action = action;
    return error;
  },
  businessLogic: (message, rule) => {
    const error = new AppError(message, 422, "BUSINESS_LOGIC_ERROR");
    error.businessRule = rule;
    return error;
  },
  rateLimit: (message = "Too many requests", retryAfter) => {
    const error = new AppError(message, 429, "RATE_LIMIT_EXCEEDED");
    error.retryAfter = retryAfter;
    return error;
  },
};

const handleError = (error, req, res, next) => {
  console.error("Error occurred:", {
    name: error.name,
    message: error.message,
    statusCode: error.statusCode,
    errorCode: error.errorCode,
    stack: process.env.NODE_ENV === "development" ? error.stack : undefined,
    url: req.originalUrl,
    method: req.method,
    ip: req.ip,
    timestamp: new Date().toISOString(),
  });

  if (error instanceof AppError) {
    return res.status(error.statusCode).json({
      success: false,
      error: {
        code: error.errorCode,
        message: error.message,
        details: error.details || undefined,
        timestamp: error.timestamp,
      },
    });
  }

  if (error.name === "SequelizeValidationError") {
    const details = error.errors.map((err) => ({
      field: err.path,
      message: err.message,
      value: err.value,
    }));

    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Validation failed",
        details,
        timestamp: new Date().toISOString(),
      },
    });
  }

  if (error.name === "SequelizeUniqueConstraintError") {
    return res.status(409).json({
      success: false,
      error: {
        code: "CONFLICT",
        message: "Resource already exists",
        details: error.errors?.map((err) => ({
          field: err.path,
          message: err.message,
        })),
        timestamp: new Date().toISOString(),
      },
    });
  }

  return res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message:
        process.env.NODE_ENV === "production"
          ? "Something went wrong"
          : error.message,
      timestamp: new Date().toISOString(),
    },
  });
};

module.exports = {
  AppError,
  createError,
  handleError,
};
