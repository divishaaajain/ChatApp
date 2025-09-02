const express = require("express");
const router = express.Router();
const {
  deleteMessage,
  flagMessage,
  getFlaggedMessages,
} = require("../controllers/message.controller");
const {
  authenticateToken,
} = require("../middleware/auth.middleware");
const {
  validateMessageFlag,
  validateMongoId,
  validatePagination,
  handleValidationErrors,
} = require("../middleware/validation.middleware");

// all routes require authentication
router.use(authenticateToken);
router.delete("/:id", validateMongoId, handleValidationErrors, deleteMessage);
router.put(
  "/:id/flag",
  validateMongoId,
  validateMessageFlag,
  handleValidationErrors,
  flagMessage
);
router.get(
  "/flagged",
  validatePagination,
  handleValidationErrors,
  getFlaggedMessages
);

module.exports = router;
