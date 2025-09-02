const jwt = require("jsonwebtoken");
const { userService, userRepository } = require("../models");
const { created, success, logRequest } = require("../utils/response.util");

const generateToken = (userId) => {
  return jwt.sign(
    { userId },
    process.env.JWT_SECRET ,
    { expiresIn: process.env.JWT_EXPIRES_IN }
  );
};

const register = async (req, res, next) => {
  try {
    const user = await userService.registerUser(req.body);
    const token = generateToken(user.id);

    logRequest(req, "User registered", `Email: ${user.email}`);

    return created(res, {
      message: "User registered successfully",
      data: { user, token },
    });
  } catch (error) {
    next(error);
  }
};

const login = async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await userService.authenticateUser(email, password);

    const token = generateToken(user.id);
    logRequest(req, "User logged in", `Email: ${user.email}`);

    return success(res, {
      message: "Login successful",
      data: { user, token },
    });
  } catch (error) {
    next(error);
  }
};

const getProfile = async (req, res, next) => {
  try {
    const { id: userId } = req.user;

    const user = await userRepository.findById(userId);
    if (!user) {
      const error = new Error("User not found");
      error.statusCode = 404;
      error.errorCode = "USER_NOT_FOUND";
      throw error;
    }

    return success(res, {
      message: "Profile retrieved successfully",
      data: { user: user.toJSON() },
    });
  } catch (error) {
    next(error);
  }
};

const updateProfile = async (req, res, next) => {
  try {
    const { id: userId } = req.user;
    const updatedUser = await userService.updateUserProfile(userId, req.body);

    logRequest(req, "Profile updated", `User ID: ${userId}`);
    return success(res, {
      message: "Profile updated successfully",
      data: { user: updatedUser },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  register,
  login,
  getProfile,
  updateProfile,
  generateToken,
};
