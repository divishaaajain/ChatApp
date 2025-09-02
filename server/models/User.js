const { DataTypes, Op } = require("sequelize");
const { sequelize } = require("../config/database");
const bcrypt = require("bcryptjs");
const { createError } = require("../utils/errors.util");

const User = sequelize.define(
  "User",
  {
    id: {
      type: DataTypes.INTEGER,
      primaryKey: true,
      autoIncrement: true,
    },
    username: {
      type: DataTypes.STRING(50),
      allowNull: false,
      unique: true,
      validate: {
        len: [3, 50],
        isAlphanumeric: true,
      },
    },
    email: {
      type: DataTypes.STRING(254),
      allowNull: false,
      unique: true,
      validate: {
        isEmail: true,
      },
    },
    password: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    role: {
      type: DataTypes.ENUM("user", "moderator", "admin"),
      defaultValue: "user",
      allowNull: false,
    },
    banned_until: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    tableName: "users",
    timestamps: true,
    underscored: true,

    hooks: {
      beforeCreate: async (user) => {
        if (user.password) {
          user.password = await bcrypt.hash(user.password, 12);
        }
      },
    },

    defaultScope: {
      attributes: { exclude: ["password"] },
    },
  }
);

const userRepository = {
  async create(userData, transaction = null) {
    try {
      return await User.create(userData, { transaction });
    } catch (error) {
      if (error.name === "SequelizeUniqueConstraintError") {
        const field = error.errors[0].path;
        throw createError.conflict(`${field} already exists`);
      }
      throw error;
    }
  },

  async findById(id, options = {}) {
    return await User.findByPk(id, options);
  },

  async findByEmail(email, includePassword = false) {
    const model = includePassword ? User.unscoped() : User;
    return await model.findOne({
      where: { email: email.toLowerCase().trim() },
    });
  },

  async findByUsername(username) {
    return await User.findOne({
      where: { username: username.toLowerCase().trim() },
    });
  },

  async update(id, updates, transaction = null) {
    const user = await this.findById(id, { transaction });
    if (!user) throw createError.notFound("User", id);

    await user.update(updates, { transaction });
    return user;
  },

  async findWithPagination({ page = 1, limit = 50, filters = {} }) {
    const offset = (page - 1) * limit;
    const whereClause = this._buildWhereClause(filters);

    const result = await User.findAndCountAll({
      where: whereClause,
      limit,
      offset,
      order: [["created_at", "DESC"]],
    });

    return {
      users: result.rows,
      pagination: {
        page,
        limit,
        total: result.count,
        pages: Math.ceil(result.count / limit),
        hasMore: page * limit < result.count,
      },
    };
  },

  _buildWhereClause(filters) {
    const whereClause = {};

    if (filters.role) whereClause.role = filters.role;
    if (filters.search) {
      whereClause[Op.or] = [
        { username: { [Op.iLike]: `%${filters.search}%` } },
        { email: { [Op.iLike]: `%${filters.search}%` } },
      ];
    }

    return whereClause;
  },
};

const userService = {
  async registerUser(userData) {
    if (!userData.username || !userData.email || !userData.password) {
      throw createError.validation("Username, email, and password are required");
    }

    if (userData.password.length < 8) {
      throw createError.validation("Password must be at least 8 characters long");
    }

    // check is user already exists
    const [existingEmail, existingUsername] = await Promise.all([
      userRepository.findByEmail(userData.email),
      userRepository.findByUsername(userData.username),
    ]);

    if (existingEmail) throw createError.conflict("Email already registered");
    if (existingUsername) throw createError.conflict("Username already taken");

    const user = await userRepository.create({
      username: userData.username.toLowerCase().trim(),
      email: userData.email.toLowerCase().trim(),
      password: userData.password,
      role: userData.role || "user",
    });

    return this._getSafeUserData(user);
  },

  async authenticateUser(email, password, ipAddress = null) {
    const user = await userRepository.findByEmail(email, true);
    if (!user) throw createError.unauthorized("User not found");

    const isValidPassword = await bcrypt.compare(password, user.password);

    if (!isValidPassword) {
      throw createError.unauthorized("Invalid password");
    }

    return this._getSafeUserData(user);
  },

  async updateUserProfile(userId, updates) {
    const allowedUpdates = this._filterAllowedUpdates(updates);
    if (Object.keys(allowedUpdates).length === 0) {
      throw createError.validation("No valid updates provided");
    }
    await this._checkUpdateConflicts(userId, allowedUpdates);
    const updatedUser = await userRepository.update(userId, allowedUpdates);
    return this._getSafeUserData(updatedUser);
  },

  async getAllUsers(params) {
    return await userRepository.findWithPagination(params);
  },

  _getSafeUserData(user) {
    const userData = user.toJSON();
    delete userData.password;
    return userData;
  },

  _filterAllowedUpdates(updates) {
    const allowedFields = ["username", "email"];
    const filtered = {};

    for (const field of allowedFields) {
      if (updates[field] !== undefined) {
        filtered[field] = updates[field];
      }
    }

    return filtered;
  },

  async _checkUpdateConflicts(userId, updates) {
    if (updates.email) {
      const existing = await userRepository.findByEmail(updates.email);
      if (existing && existing.id !== userId) {
        throw createError.conflict("Email already in use");
      }
    }

    if (updates.username) {
      const existing = await userRepository.findByUsername(updates.username);
      if (existing && existing.id !== userId) {
        throw createError.conflict("Username already in use");
      }
    }
  },
};

module.exports = {
  User,
  userRepository,
  userService,

  createUser: userService.registerUser,
  authenticateUser: userService.authenticateUser,
  updateUserProfile: userService.updateUserProfile,
  getAllUsers: userService.getAllUsers,
};
