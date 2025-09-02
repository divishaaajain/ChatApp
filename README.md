# ChatBox Application

A modern real-time chat application with automated content moderation, built with Node.js, Express.js, Socket.IO, PostgreSQL, and MongoDB. Features clean frontend/backend separation with REST APIs and WebSocket communication.

## Features

### Core Functionality
- **Real-time messaging** using WebSockets (Socket.IO)
- **User authentication** with JWT tokens
- **Channel-based communication** with role-based member management
- **Message persistence** and history with pagination
- **Online presence indicators** and typing indicators

### Content Moderation
- **Automated profanity filtering** with customizable word lists
- **Spam detection** with pattern recognition and scoring
- **Suspicious content detection** (repeated patterns, URLs, financial info)
- **User reporting system** for community moderation
- **Automated message flagging** based on content analysis
- **Rate limiting** to prevent spam and abuse

### User Management
- **User registration/login** with secure password hashing
- **Profile management** with username/email updates
- **Role-based permissions** (user, admin, channel-specific roles)
- **Channel member roles** (member, admin, creator)

### Real-time Features
- **Live message delivery** with delivery confirmations
- **Typing indicators** per channel
- **User online/offline status** tracking
- **Message deletion** with real-time updates
- **Channel member updates** in real-time

## Technology Stack

### Backend
- **Node.js** - Runtime environment
- **Express.js** - Web framework and REST API
- **Socket.IO** - Real-time bidirectional communication
- **PostgreSQL** - User accounts, channels, and relationships
- **MongoDB** - Message storage and moderation logs
- **JWT** - Stateless authentication
- **bcryptjs** - Password hashing
- **Sequelize** - PostgreSQL ORM
- **Mongoose** - MongoDB ODM

### Frontend
- **HTML5** - Semantic markup structure
- **CSS3** - Modern responsive styling
- **Vanilla JavaScript** - Client-side application logic
- **Socket.IO Client** - Real-time connection management

### Security & Performance
- **Helmet.js** - Security headers
- **CORS** - Cross-origin resource sharing configuration
- **Express Rate Limit** - API and message rate limiting
- **Input validation** - Comprehensive request validation
- **Content moderation** - Multi-layered automated filtering

## Architecture Overview

### Frontend/Backend Separation
- **Pure API Backend** - Server only provides REST APIs and WebSocket services
- **Static Frontend** - Can be served from any web server or CDN
- **Cross-Origin Communication** - Configured CORS for flexible deployment

### Communication Patterns
- **REST APIs** - For data operations (CRUD operations, authentication)
- **WebSockets** - For real-time features (live messages, presence, typing)
- **Hybrid Approach** - Messages sent via HTTP, delivered via WebSocket

## Setup Instructions

### Prerequisites
- Node.js (v16 or higher)
- PostgreSQL (v12 or higher)
- MongoDB Atlas account (or local MongoDB)
- npm package manager

### 1. Clone and Install Dependencies

```bash
# Clone the repository
git clone <repository-url>
cd chat-application

# Install dependencies
npm install
```

### 2. Environment Configuration

Copy the example environment file and configure your settings:

```bash
# Copy the example environment file
cp env.example .env
```

Then edit `.env` with your actual configuration values:

```env
# Database Configuration
MONGODB_URI=mongodb+srv://your-username:your-password@cluster.mongodb.net/chatapp?retryWrites=true&w=majority
PG_HOST=localhost
PG_PORT=5432
PG_DATABASE=chatApp
PG_USERNAME=postgres
PG_PASSWORD=your_actual_password

# Server Configuration
PORT=3000
NODE_ENV=development

# JWT Configuration (IMPORTANT: Change this in production!)
JWT_SECRET=your-super-secret-jwt-key-change-in-production-2024
JWT_EXPIRES_IN=7d

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100
MESSAGE_RATE_LIMIT_WINDOW_MS=60000
MESSAGE_RATE_LIMIT_MAX=30
```

**Important Notes:**
- Never commit the `.env` file to version control (it's already in `.gitignore`)
- Use the provided `env.example` as a template
- Replace placeholder values with your actual credentials
- Generate a strong, unique JWT secret for production

### 3. Database Setup

#### PostgreSQL Setup
1. Create a new PostgreSQL database named `chatApp`
2. Update the connection details in `.env`
3. The application will automatically sync models on startup

#### MongoDB Setup
- Configure MongoDB Atlas or local MongoDB connection
- The application will automatically create collections and indexes

### 4. Start the Application

```bash
# Development mode with auto-reload
npm run dev

# Production mode
npm start

# Optional: Database management scripts
npm run setup-db    # Initialize database schema
npm run reset-db    # Reset database (WARNING: Deletes all data)
```

The backend API will be available at `http://localhost:3000`

**Verify the setup:**
- Backend: Visit `http://localhost:3000` (should show a basic response)
- API Health: Check `http://localhost:3000/api` endpoints
- WebSocket: Check browser console for Socket.IO connection logs

### 5. Frontend Setup

The frontend is a static application in the `client/` directory:

1. **Option 1: Direct file access**
   - Open `client/index.html` directly in your browser
   - Ensure the backend is running on `http://localhost:3000`

2. **Option 2: Web server**
   - Serve the `client/` directory with any web server
   - Update CORS settings in `server/config/server.js` if needed

## API Documentation

### Authentication Endpoints

#### POST /api/auth/register
Register a new user account.

**Request Body:**
```json
{
  "username": "string (3-30 chars, alphanumeric + underscore)",
  "email": "string (valid email)",
  "password": "string (min 8 chars, 1 lowercase, 1 uppercase, 1 number)"
}
```

**Response:**
```json
{
  "message": "User registered successfully",
  "user": {
    "id": 1,
    "username": "john_doe",
    "email": "john@example.com",
    "role": "user",
    "created_at": "2024-01-01T12:00:00Z"
  },
  "token": "jwt_token_here"
}
```

#### POST /api/auth/login
Authenticate user and get access token.

**Request Body:**
```json
{
  "email": "string",
  "password": "string"
}
```

**Response:**
```json
{
  "message": "Login successful",
  "user": {
    "id": 1,
    "username": "john_doe",
    "email": "john@example.com",
    "role": "user"
  },
  "token": "jwt_token_here"
}
```

#### GET /api/auth/profile
Get current user profile (requires authentication).

#### PUT /api/auth/profile
Update user profile (requires authentication).

**Request Body:**
```json
{
  "username": "string (optional)",
  "email": "string (optional)"
}
```

### Channel Endpoints

#### POST /api/channels
Create a new channel (requires authentication).

**Request Body:**
```json
{
  "name": "string (1-100 chars)",
  "description": "string (optional, max 500 chars)",
  "is_private": "boolean (optional, default false)"
}
```

#### GET /api/channels
Get user's joined channels (requires authentication).

#### GET /api/channels/public
Get public channels list with pagination.

**Query Parameters:**
- `page`: Page number (default: 1)
- `limit`: Channels per page (default: 10, max: 50)

#### GET /api/channels/:id
Get channel details (requires channel access).

#### POST /api/channels/:id/join
Join a channel (requires authentication).

#### DELETE /api/channels/:id/leave
Leave a channel (requires authentication).

#### GET /api/channels/:id/members
Get channel members with online status (requires channel access).

#### GET /api/channels/:id/messages
Get channel message history (requires channel access).

**Query Parameters:**
- `page`: Page number (default: 1)
- `limit`: Messages per page (default: 50, max: 100)

#### POST /api/channels/:id/messages
Send a message to channel (requires channel access).

**Request Body:**
```json
{
  "content": "string (1-2000 chars)"
}
```

### Message Endpoints

#### DELETE /api/messages/:id
Delete a message (requires ownership or admin role).

#### PUT /api/messages/:id/flag
Flag a message as inappropriate.

**Request Body:**
```json
{
  "reason": "string (optional, max 200 chars)"
}
```

#### GET /api/messages/flagged
Get flagged messages (requires authentication).

**Query Parameters:**
- `channel_id`: Filter by channel (optional)
- `page`: Page number (default: 1)
- `limit`: Messages per page (default: 20, max: 100)

## WebSocket Events

### Client → Server Events

**typing_start**
```json
{
  "channel_id": "number"
}
```

**typing_stop**
```json
{
  "channel_id": "number"
}
```

### Server → Client Events

**new_message**
```json
{
  "_id": "string",
  "channel_id": "number",
  "user_id": "number",
  "content": "string",
  "created_at": "string",
  "user": {
    "id": "number",
    "username": "string"
  }
}
```

**message_deleted**
```json
{
  "message_id": "string",
  "channel_id": "number"
}
```

**message_delivered**
```json
{
  "message_id": "string",
  "channel_id": "number",
  "delivered_at": "string"
}
```

**user_typing**
```json
{
  "user_id": "number",
  "username": "string",
  "channel_id": "number"
}
```

**user_stop_typing**
```json
{
  "user_id": "number",
  "username": "string",
  "channel_id": "number"
}
```

**user_online / user_offline**
```json
{
  "user_id": "number",
  "username": "string"
}
```

**user_status**
```json
{
  "user_id": "number",
  "status": "string"
}
```

**user_status_self**
```json
{
  "status": "string",
  "user_id": "number"
}
```

**channel_members_update**
```json
{
  "channel_id": "number",
  "members": [
    {
      "user_id": "number",
      "username": "string",
      "role": "string",
      "status": "string"
    }
  ]
}
```

## Architecture Details

### Database Design

#### PostgreSQL Schema (Users & Channels)
- **users**: User accounts, authentication, global roles
  - `id`, `username`, `email`, `password_hash`, `role`, `banned_until`
- **channels**: Channel information and settings
  - `id`, `name`, `description`, `is_private`, `created_by`, `member_count`
- **channel_members**: Many-to-many relationship with channel-specific roles
  - `user_id`, `channel_id`, `role`, `joined_at`

#### MongoDB Schema (Messages)
- **messages**: Message content, metadata, and moderation data
  - `_id`, `channel_id`, `user_id`, `content`, `created_at`, `is_flagged`, `moderation`
- Optimized indexes for channel queries and moderation searches

### WebSocket Management

#### Connection Handling
- JWT-based authentication for socket connections
- Automatic user channel room joining
- Connection state tracking with user status
- Graceful disconnection handling
- Rate limiting per socket connection

#### Room Management
- Channel-based rooms (`channel_${channelId}`)
- Dynamic room joining/leaving based on channel membership
- Efficient message broadcasting to room members
- Typing indicator management per channel

#### Real-time Features Implementation
- **Message Flow**: HTTP POST → Database → WebSocket broadcast
- **Typing Indicators**: WebSocket only, temporary state
- **User Presence**: Connection-based status tracking
- **Message Deletion**: HTTP DELETE → Database → WebSocket notification

### Content Moderation Strategy

#### Multi-layered Approach
1. **Real-time Filtering**: Profanity filter with customizable word lists
2. **Pattern Detection**: Automated detection of spam and suspicious content
3. **Scoring System**: Weighted scoring for different violation types
4. **Automated Flagging**: Auto-flag messages above threshold scores
5. **Community Reporting**: User-driven flagging system
6. **Rate Limiting**: Multiple levels of message rate limiting

#### Moderation Features
- **Profanity Filter**: Uses `bad-words` library with custom additions
- **Spam Detection**: Keyword matching and repetition analysis
- **Suspicious Patterns**: Regex-based detection for URLs, financial info, etc.
- **Scoring Algorithm**: Weighted scoring system for violation severity
- **Logging**: Comprehensive moderation action logging
- **Configurable**: Admin tools for adding/removing filtered words

### Security Implementation

#### Authentication & Authorization
- **JWT Tokens**: Stateless authentication with configurable expiry
- **Password Security**: bcrypt hashing with salt rounds
- **Role-based Access**: Global and channel-specific role permissions
- **Token Validation**: Middleware for API and WebSocket authentication

#### Input Validation & Sanitization
- **Request Validation**: Joi schemas for all API endpoints
- **XSS Prevention**: HTML escaping for message content
- **SQL Injection Prevention**: Parameterized queries with Sequelize
- **Rate Limiting**: Multiple rate limiters for different endpoints

#### CORS Configuration
```javascript
// Multiple origins supported for flexible deployment
origin: [
  "http://localhost:3000",    // Same server
  "http://127.0.0.1:5500",    // Live Server
  "http://localhost:5500",    // Live Server alternate
  "file://",                  // Direct file opening
  null                        // Allow null origin for file:// protocol
]
```

### Performance Optimizations

#### Database Optimizations
- **Connection Pooling**: Configured for both PostgreSQL and MongoDB
- **Indexes**: Strategic indexing for message queries and user lookups
- **Pagination**: Implemented for all list endpoints
- **Query Optimization**: Efficient joins and aggregations

#### WebSocket Optimizations
- **Room-based Broadcasting**: Messages only sent to relevant users
- **Connection State Management**: In-memory maps for fast lookups
- **Event Batching**: Efficient handling of bulk operations
- **Typing Debouncing**: Client-side debouncing for typing indicators

#### Frontend Optimizations
- **Message Pagination**: Lazy loading of message history
- **DOM Management**: Efficient message rendering and cleanup
- **State Management**: Proper cleanup on channel switching
- **Connection Management**: Automatic reconnection handling

## Development Guidelines

### Project Structure
```
server/
├── app.js              # Application entry point
├── config/             # Database and server configuration
│   ├── database.js     # Database initialization
│   ├── mongodb.js      # MongoDB connection
│   ├── postgresql.js   # PostgreSQL connection
│   └── server.js       # Express server configuration
├── controllers/        # Route handlers
│   ├── auth.controller.js
│   ├── channel.controller.js
│   └── message.controller.js
├── middleware/         # Express middleware
│   ├── auth.middleware.js
│   ├── rate-limiter.middleware.js
│   └── validation.middleware.js
├── models/             # Database models and services
│   ├── User.js         # User model and service
│   ├── Channel.js      # Channel model and service
│   ├── ChannelMember.js # Channel member model and service
│   ├── Message.js      # Message model and service
│   └── index.js        # Model initialization and dependencies
├── routes/             # API route definitions
│   ├── auth.routes.js
│   ├── channel.routes.js
│   ├── message.routes.js
│   └── index.js        # Route configuration
├── services/           # Business logic services
│   ├── socket.service.js    # WebSocket handling
│   └── moderation.service.js # Content moderation
├── scripts/            # Database and utility scripts
└── utils/              # Utility functions

client/
├── index.html          # Main HTML structure
├── styles.css          # Application styling
└── app.js              # Frontend JavaScript logic
```

### Code Standards
- **Error Handling**: Comprehensive error handling with proper HTTP status codes
- **Input Validation**: All endpoints validate input using middleware
- **Security Headers**: Helmet.js for security headers
- **Rate Limiting**: Multiple rate limiters for different use cases
- **Logging**: Structured logging for debugging and monitoring
- **Environment Config**: All configuration via environment variables

### API Design Principles
- **RESTful Design**: Standard HTTP methods and status codes
- **Consistent Response Format**: Standardized JSON responses
- **Pagination**: Consistent pagination for list endpoints
- **Error Responses**: Structured error responses with codes
- **Authentication**: Bearer token authentication for protected routes

## Deployment Considerations

### Environment Configuration
- **Production Security**: Enhanced security settings for production
- **Database SSL**: SSL configuration for production databases
- **CORS Origins**: Configure allowed origins for production domains
- **Rate Limits**: Adjust rate limits based on expected traffic

### Scaling Recommendations
1. **Horizontal Scaling**: Use Redis adapter for Socket.IO clustering
2. **Database Scaling**: PostgreSQL read replicas and MongoDB sharding
3. **Load Balancing**: Sticky sessions for WebSocket connections
4. **CDN Integration**: Serve static frontend assets via CDN
5. **Microservices**: Split moderation service for independent scaling

## Contributing

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Setup
1. Follow setup instructions above
2. Run `npm run dev` for development mode
3. Frontend changes: Refresh browser
4. Backend changes: Automatic restart with nodemon

## License

This project is licensed under the MIT License - see the LICENSE file for details.

## Support

For support and questions:
- Create an issue in the repository
- Check existing documentation
- Review API endpoints and WebSocket events above

---

**Note**: This application demonstrates modern full-stack development practices with real-time communication, content moderation, and scalable architecture patterns.