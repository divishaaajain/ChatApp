const express = require("express");
const router = express.Router();
const {
  register,
  login,
  getProfile,
  updateProfile,
} = require("../controllers/auth.controller");
const { authenticateToken } = require("../middleware/auth.middleware");
const { authLimiter } = require("../middleware/rate-limiter.middleware");
const {
  validateRegistration,
  validateLogin,
  validateProfileUpdate,
  handleValidationErrors,
} = require("../middleware/validation.middleware");

router.post(
  "/register",
  authLimiter,
  validateRegistration,
  handleValidationErrors,
  register
);
router.post(
  "/login",
  authLimiter,
  validateLogin,
  handleValidationErrors,
  login
);

// Protected routes
router.use(authenticateToken);

router.get("/profile", getProfile);
router.put(
  "/profile",
  validateProfileUpdate,
  handleValidationErrors,
  updateProfile
);

module.exports = router;
