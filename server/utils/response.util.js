const success = (
  res,
  { statusCode = 200, message, data = null, meta = null } = {}
) => {
  const response = {
    success: true,
    message,
    ...(data && { data }),
    ...(meta && { meta }),
  };

  return res.status(statusCode).json(response);
};

const created = (res, { message, data = null } = {}) => {
  return success(res, { statusCode: 201, message, data });
};

const paginated = (
  res,
  { data, pagination, message = "Data retrieved successfully" } = {}
) => {
  const normalizedData = Array.isArray(data) ? data : [];

  return success(res, {
    message,
    data: normalizedData,
    meta: { pagination },
  });
};

const error = (res, { statusCode = 500, error, code, details = null } = {}) => {
  const response = {
    error,
    code,
    ...(details && { details }),
  };

  return res.status(statusCode).json(response);
};

const validationError = (res, details = null) => {
  let formattedMessage = "Validation failed";
  if (details && Array.isArray(details) && details.length > 0) {
    formattedMessage = details.map((error) => error.msg).join(", ");
  }

  return error(res, {
    statusCode: 400,
    error: formattedMessage,
    code: "VALIDATION_ERROR",
    details,
  });
};

const internalError = (
  res,
  message = "Internal server error",
  code = "SERVER_ERROR"
) => {
  return error(res, {
    statusCode: 500,
    error: message,
    code,
  });
};

const logRequest = (req, action, details = "") => {
  const timestamp = new Date().toISOString();
  const userId = req.user?.id || "anonymous";
  console.log(`[${timestamp}] ${action} - User: ${userId} - ${details}`);
};

module.exports = {
  success,
  created,
  paginated,
  error,
  validationError,
  internalError,
  logRequest,
};
