const { body, param, query, validationResult } = require("express-validator");
const { validationError } = require("../utils/response.util");

// User registration validation
const validateRegistration = [
  body("username")
    .isLength({ min: 3, max: 30 })
    .withMessage("Username must be between 3 and 30 characters")
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage("Username can only contain letters, numbers, and underscores"),

  body("email")
    .isEmail()
    .normalizeEmail()
    .withMessage("Please provide a valid email address"),

  body("password")
    .isLength({ min: 8 })
    .withMessage("Password must be at least 8 characters long")
    .matches(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)/)
    .withMessage(
      "Password must contain at least one lowercase letter, one uppercase letter, and one number"
    ),
];

// User login validation
const validateLogin = [
  body("email")
    .isEmail()
    .normalizeEmail()
    .withMessage("Please provide a valid email address"),

  body("password").notEmpty().withMessage("Password is required"),
];

// Profile update validation
const validateProfileUpdate = [
  body("username")
    .optional()
    .isLength({ min: 3, max: 30 })
    .withMessage("Username must be between 3 and 30 characters")
    .matches(/^[a-zA-Z0-9_]+$/)
    .withMessage("Username can only contain letters, numbers, and underscores"),

  body("email")
    .optional()
    .isEmail()
    .normalizeEmail()
    .withMessage("Please provide a valid email address"),
];

// Channel creation validation
const validateChannelCreation = [
  body("name")
    .isLength({ min: 1, max: 100 })
    .withMessage("Channel name must be between 1 and 100 characters")
    .matches(/^[a-zA-Z0-9\s\-_]+$/)
    .withMessage(
      "Channel name can only contain letters, numbers, spaces, hyphens, and underscores"
    ),

  body("description")
    .optional()
    .isLength({ max: 500 })
    .withMessage("Description cannot exceed 500 characters"),

  body("is_private")
    .optional()
    .isBoolean()
    .withMessage("is_private must be a boolean value"),
];

// Message sending validation
const validateMessageSending = [
  body("content")
    .isLength({ min: 1, max: 2000 })
    .withMessage("Message content must be between 1 and 2000 characters")
    .trim(),

  body("reply_to")
    .optional()
    .isMongoId()
    .withMessage("reply_to must be a valid message ID"),
];

// Message flagging validation
const validateMessageFlag = [
  body("reason")
    .optional()
    .isLength({ max: 200 })
    .withMessage("Reason cannot exceed 200 characters"),
];

// ID parameter validation
const validateId = [
  param("id").isInt({ min: 1 }).withMessage("ID must be a positive integer"),
];

// MongoDB ID parameter validation
const validateMongoId = [
  param("id").isMongoId().withMessage("ID must be a valid MongoDB ObjectId"),
];

// Pagination validation
const validatePagination = [
  query("page")
    .optional()
    .isInt({ min: 1 })
    .withMessage("Page must be a positive integer"),

  query("limit")
    .optional()
    .isInt({ min: 1, max: 100 })
    .withMessage("Limit must be between 1 and 100"),
];

const handleValidationErrors = (req, res, next) => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    return validationError(res, errors.array());
  }
  next();
};

module.exports = {
  validateRegistration,
  validateLogin,
  validateProfileUpdate,
  validateChannelCreation,
  validateMessageSending,
  validateMessageFlag,
  validateId,
  validateMongoId,
  validatePagination,
  handleValidationErrors,
};
