class ChatApp {
  constructor() {
    this.socket = null;
    this.currentUser = null;
    this.currentChannel = null;
    this.authToken = localStorage.getItem("authToken");
    this.isTyping = false;
    this.typingTimeout = null;

    // backend server for API calls
    this.apiBaseUrl = "http://localhost:3000/api";

    this.init();
  }

  async init() {
    console.log("Initializing Chat Application");
    this.showLoading();
    this.setupEventListeners();

    // check if user is already authenticated
    if (this.authToken) {
      try {
        await this.validateToken();
        await this.initializeChat();
      } catch (error) {
        console.error("Token validation failed:", error);
        this.logout();
      }
    } else {
      this.showAuth();
    }

    this.hideLoading();
  }

  showLoading() {
    document.getElementById("loading").style.display = "flex";
  }

  hideLoading() {
    document.getElementById("loading").style.display = "none";
  }

  setupEventListeners() {
    // auth forms
    document
      .getElementById("loginForm")
      .addEventListener("submit", (e) => this.handleLogin(e));
    document
      .getElementById("registerForm")
      .addEventListener("submit", (e) => this.handleRegister(e));
    document
      .getElementById("createChannelForm")
      .addEventListener("submit", (e) => this.handleCreateChannel(e));
    document
      .getElementById("profileForm")
      .addEventListener("submit", (e) => this.handleUpdateProfile(e));

    document
      .getElementById("show-register-link")
      .addEventListener("click", (e) => {
        e.preventDefault();
        this.showRegister();
      });
    document
      .getElementById("show-login-link")
      .addEventListener("click", (e) => {
        e.preventDefault();
        this.showLogin();
      });

    const messageInput = document.getElementById("message-input");
    messageInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        this.sendMessage();
      } else {
        this.handleTyping();
      }
    });

    messageInput.addEventListener("input", () => this.handleTyping());

    document.addEventListener("click", (e) => {
      if (e.target.classList.contains("modal")) {
        this.closeAllModals();
      }
    });

    window.addEventListener("focus", () => {
      if (this.isTyping) {
        this.stopTyping();
      }
    });
  }

  async validateToken() {
    const response = await this.fetchAPI("/auth/profile", "GET");
    const result = await this.parseResponse(response);

    if (result.success) {
      this.currentUser = result.data.user || result.data;
      return true;
    }
    throw new Error("Invalid token");
  }

  async handleLogin(e) {
    e.preventDefault();

    const email = document.getElementById("loginEmail").value;
    const password = document.getElementById("loginPassword").value;

    try {
      const response = await this.fetchAPI("/auth/login", "POST", {
        email,
        password,
      });

      const result = await this.parseResponse(response);

      if (result.success) {
        this.authToken = result.data.token;
        this.currentUser = result.data.user;
        localStorage.setItem("authToken", this.authToken);

        this.showToast("Welcome back!", "success");
        await this.initializeChat();
      } else {
        const error = result.error;

        if (error.code === "VALIDATION_ERROR") {
          this.showToast(error.error || "Validation failed", "error");
        } else if (error.code === "USER_NOT_FOUND") {
          this.showToast("User does not exist. Sign up to continue.", "error");
          setTimeout(() => {
            document.getElementById("signup-tab").click();
          }, 2000);
        } else if (error.code === "INVALID_PASSWORD") {
          this.showToast("Invalid password. Please try again.", "error");
        } else {
          this.showToast(error.error || "Login failed", "error");
        }
      }
    } catch (error) {
      console.error("Login error:", error);
      this.showToast("Network error. Please try again.", "error");
    }
  }

  async handleRegister(e) {
    e.preventDefault();

    const username = document.getElementById("registerUsername").value;
    const email = document.getElementById("registerEmail").value;
    const password = document.getElementById("registerPassword").value;

    try {
      const response = await this.fetchAPI("/auth/register", "POST", {
        username,
        email,
        password,
      });

      const result = await this.parseResponse(response);

      if (result.success) {
        this.authToken = result.data.token;
        this.currentUser = result.data.user;
        localStorage.setItem("authToken", this.authToken);

        this.showToast("Account created successfully!", "success");
        await this.initializeChat();
      } else {
        const error = result.error;
        console.log("Registration error response:", error);

        if (error.code === "VALIDATION_ERROR") {
          const errorMessage = error.error || "Validation failed";
          this.showToast(errorMessage, "error");
        } else {
          this.showToast(error.error || "Registration failed", "error");
        }
      }
    } catch (error) {
      console.error("Registration error:", error);
      this.showToast("Network error. Please try again.", "error");
    }
  }

  async initializeChat() {
    this.showChat();
    this.updateUserProfile();
    this.hideChannelMembersSection();
    this.updateFlagButtonVisibility();
    await this.connectSocket();
    await this.loadChannels();
    await this.loadPublicChannels();
  }

  showAuth() {
    document.getElementById("auth-section").style.display = "flex";
    document.getElementById("chat-section").classList.remove("active");
    document.querySelector(".message-input-container").style.display = "none";
  }

  showChat() {
    document.getElementById("auth-section").style.display = "none";
    document.getElementById("chat-section").classList.add("active");
    document.querySelector(".message-input-container").style.display = "none";
  }

  showLogin() {
    document.getElementById("login-form").classList.add("active");
    document.getElementById("register-form").classList.remove("active");
  }

  showRegister() {
    document.getElementById("register-form").classList.add("active");
    document.getElementById("login-form").classList.remove("active");
  }

  updateUserProfile() {
    if (this.currentUser) {
      document.getElementById("current-username").textContent =
        this.currentUser.username;
    }
  }

  setUserOnlineStatus(isOnline) {
    const statusIndicator = document.getElementById("current-user-status");
    if (statusIndicator) {
      statusIndicator.className = `user-status-indicator ${
        isOnline ? "online" : "offline"
      }`;
      statusIndicator.title = isOnline ? "Online" : "Offline";
    }
  }

  updateUserStatus(userId, status) {
    const userElements = document.querySelectorAll(
      `[data-user-id="${userId}"]`
    );
    userElements.forEach((element) => {
      const statusIndicator = element.querySelector(".status-indicator");
      if (statusIndicator) {
        statusIndicator.className = `status-indicator ${status}`;
        statusIndicator.title = status === "online" ? "Online" : "Offline";
      }
    });
  }

  async loadChannelMembers(channelId) {
    console.log(`Loading channel members for channel ${channelId}`);
    try {
      const response = await this.fetchAPI(
        `/channels/${channelId}/members`,
        "GET"
      );
      console.log("Load channel members response:", response);
      const result = await this.parseResponse(response);
      console.log("Load channel members result:", result);

      if (result.success) {
        const members = result.data.members || result.data || [];
        console.log(`Loaded ${members.length} members:`, members);

        // store members for role checking
        this.channelMembers = members;

        this.renderChannelMembers(members);
      } else {
        console.error("Failed to load channel members:", result.error);
      }
    } catch (error) {
      console.error("Load channel members error:", error);
    }
  }

  updateChannelMembersList() {
    if (this.currentChannel) {
      this.loadChannelMembers(this.currentChannel.id);
    }
  }

  showChannelMembersSection() {
    const section = document.getElementById("channel-members-section");
    if (section) {
      section.style.display = "block";
    }
  }

  hideChannelMembersSection() {
    const section = document.getElementById("channel-members-section");
    if (section) {
      section.style.display = "none";
    }
  }

  renderChannelMembers(members) {
    const container = document.getElementById("channel-members-list");
    if (!container) return;

    this.showChannelMembersSection();

    container.innerHTML = "";

    if (!members || members.length === 0) {
      container.innerHTML = `
        <div class="no-users" style="text-align: center; color: #999; font-size: 0.9rem; padding: 1rem;">
          <i class="fas fa-user-slash" style="font-size: 1.5rem; margin-bottom: 0.5rem; opacity: 0.5; display: block;"></i>
          <p style="margin: 0;">No members found</p>
        </div>
      `;
      return;
    }

    members.forEach((member) => {
      const memberElement = document.createElement("div");
      memberElement.className = "user-item";
      memberElement.dataset.userId = member.user_id;

      const username = member.username || "Unknown User";
      const status = member.status || "offline";
      const isCurrentUser = member.user_id === this.currentUser?.id;

      memberElement.innerHTML = `
        <div class="user-status ${status}"></div>
        <span class="username">${this.escapeHtml(username)}${
        isCurrentUser ? " (You)" : ""
      }</span>
        <span class="member-role" style="margin-left: auto; font-size: 0.8rem; color: #666;">${
          member.role || "member"
        }</span>
      `;

      // highlight current user
      if (isCurrentUser) {
        memberElement.style.fontWeight = "600";
        memberElement.style.backgroundColor = "rgba(102, 126, 234, 0.1)";
      }

      container.appendChild(memberElement);
    });
  }

  updateUsernameInMessages(userId, newUsername) {
    const messageElements = document.querySelectorAll(
      `[data-user-id="${userId}"] .message-author`
    );
    messageElements.forEach((authorElement) => {
      authorElement.textContent = newUsername;
    });
  }

  async connectSocket() {
    return new Promise((resolve, reject) => {
      this.socket = io("http://localhost:3000", {
        auth: {
          token: this.authToken,
        },
        reconnection: true,
        reconnectionAttempts: 5,
        reconnectionDelay: 2000,
        reconnectionDelayMax: 10000,
        timeout: 10000,
        forceNew: true,
      });

      this.socket.on("connect", () => {
        console.log("Connected to server");
        this.setupSocketListeners();
        resolve();
      });

      let connectionErrorShown = false;
      let reconnectAttempts = 0;
      const maxReconnectAttempts = 5;

      this.socket.on("connect_error", (error) => {
        reconnectAttempts++;
        console.warn(
          `Socket connection attempt ${reconnectAttempts} failed:`,
          error.message
        );

        if (!connectionErrorShown) {
          this.showToast("Unable to connect to server. Retrying...", "warning");
          connectionErrorShown = true;
        }

        // stop trying after max attempts
        if (reconnectAttempts >= maxReconnectAttempts) {
          console.error(
            "Max reconnection attempts reached. Server may be offline."
          );
          this.showToast("Server is offline. Please try again later.", "error");
          this.socket.disconnect();
          reject(error);
        }
      });

      this.socket.on("reconnect_failed", () => {
        console.error("Failed to reconnect to server after maximum attempts");
        this.showToast(
          "Unable to connect to server. Please refresh the page.",
          "error"
        );
      });

      this.socket.on("reconnect", (attemptNumber) => {
        this.showToast("Reconnected to server!", "success");
        connectionErrorShown = false;
        reconnectAttempts = 0;
      });

      this.socket.on("disconnect", (reason) => {
        console.log("Disconnected from server:", reason);
        this.setUserOnlineStatus(false);
        if (reason === "io server disconnect") {
          this.showToast(
            "Connection lost. Attempting to reconnect...",
            "warning"
          );
        } else if (
          reason === "transport close" ||
          reason === "transport error"
        ) {
          // network issues - socket will auto-reconnect
          console.log("Network connection lost. Will attempt to reconnect...");
        }
      });
    });
  }

  setupSocketListeners() {
    this.socket.on("new_message", (message) => {
      if (
        this.currentChannel &&
        message.channel_id === this.currentChannel.id
      ) {
        console.log("Adding message to UI");
        this.addMessageToUI(message);
      } else {
        console.log("Message not for current channel");
      }
    });

    this.socket.on("message_deleted", (data) => {
      if (this.currentChannel && data.channel_id === this.currentChannel.id) {
        this.removeMessageFromUI(data.message_id);
      }
    });

    this.socket.on("message_delivered", (data) => {
      console.log(
        `Message ${data.message_id} delivered at ${data.delivered_at}`
      );
    });

    this.socket.on("user_typing", (data) => {
      if (this.currentChannel && this.currentChannel.id === data.channel_id) {
        this.showTypingIndicator(data);
      }
    });

    this.socket.on("user_stop_typing", (data) => {
      if (this.currentChannel && this.currentChannel.id === data.channel_id) {
        this.hideTypingIndicator(data.user_id);
      }
    });

    this.socket.on("user_online", (data) => {
      this.updateUserStatus(data.user_id, "online");
    });

    this.socket.on("user_offline", (data) => {
      this.updateUserStatus(data.user_id, "offline");
    });

    this.socket.on("user_status", (data) => {
      this.updateUserStatus(data.user_id, data.status);
    });

    this.socket.on("user_status_self", (data) => {
      this.setUserOnlineStatus(data.status === "online");
    });

    this.socket.on("channel_members_update", (data) => {
      if (this.currentChannel && data.channel_id === this.currentChannel.id) {
        this.renderChannelMembers(data.members);
      }
    });

    this.socket.on("error", (error) => {
      console.error("Socket error:", error);
      this.showToast(error.error || "An error occurred", "error");
    });

    this.socket.on("message_sent", (data) => {
      console.log("Message sent successfully:", data.message_id);
    });
  }

  async loadChannels() {
    try {
      const response = await this.fetchAPI("/channels", "GET");
      const result = await this.parseResponse(response);

      if (result.success) {
        const channels = Array.isArray(result.data)
          ? result.data
          : result.data.channels || [];
        this.renderChannels(channels, "channel-list");
      }
    } catch (error) {
      console.error("Failed to load channels:", error);
    }
  }

  async loadPublicChannels() {
    try {
      const response = await this.fetchAPI("/channels/public", "GET");
      const result = await this.parseResponse(response);

      if (result.success) {
        const channels = Array.isArray(result.data)
          ? result.data
          : result.data.channels || [];
        this.renderChannels(channels, "public-channel-list", true);
      }
    } catch (error) {
      console.error("Failed to load public channels:", error);
    }
  }

  renderChannels(channels, containerId, isPublic = false) {
    const container = document.getElementById(containerId);
    container.innerHTML = "";

    channels.forEach((channel) => {
      const channelElement = document.createElement("div");
      channelElement.className = "channel-item";
      channelElement.dataset.channelId = channel.id;

      let actionButton = "";
      if (isPublic) {
        if (channel.is_member) {
          actionButton = `<button class="btn btn-secondary btn-sm" disabled>Joined</button>`;
        } else {
          actionButton = `<button class="btn btn-primary btn-sm" onclick="chatApp.joinPublicChannel(${channel.id})">Join</button>`;
        }
      } else {
        if (channel.created_by !== this.currentUser?.id) {
          actionButton = `<button class="btn btn-danger btn-sm" onclick="chatApp.leaveChannel(${channel.id})" title="Leave Channel">Leave</button>`;
        }
      }

      channelElement.innerHTML = `
                <i class="fas fa-hashtag"></i>
                <div class="channel-info">
                    <h4>${this.escapeHtml(channel.name)}</h4>
                    <p>${this.escapeHtml(
                      channel.description || "No description"
                    )} ${
        channel.member_count ? `• ${channel.member_count} members` : ""
      }</p>
                </div>
                ${actionButton}
            `;

      if (!isPublic) {
        channelElement.addEventListener("click", () =>
          this.selectChannel(channel)
        );
      } else if (channel.is_member) {
        channelElement.addEventListener("click", () =>
          this.selectChannel(channel)
        );
        channelElement.style.cursor = "pointer";
      }

      container.appendChild(channelElement);
    });
  }

  async selectChannel(channel) {
    if (this.currentChannel?.id === channel.id) return;

    // check if user has access to this channel
    try {
      // for public channels that user has not joined, prevent access
      if (channel.is_member === false) {
        this.showToast("Join the channel first to access it", "warning");
        return;
      }

      document.querySelectorAll(".channel-item").forEach((item) => {
        item.classList.remove("active");
      });

      const channelElement = document.querySelector(
        `[data-channel-id="${channel.id}"]`
      );
      if (channelElement) {
        channelElement.classList.add("active");
      }

      this.currentChannel = channel;
      document.getElementById("typing-indicators").innerHTML = "";
      document.getElementById("current-channel-name").textContent =
        channel.name;
      document.getElementById("current-channel-description").textContent =
        channel.description || "";

      await this.loadChannelMembers(channel.id);
      await this.loadMessages(channel.id);

      // show and enable message input and
      document.getElementById("message-input").disabled = false;
      document.getElementById("send-btn").disabled = false;
      document.querySelector(".message-input-container").style.display =
        "block";

      this.updateFlagButtonVisibility();
    } catch (error) {
      console.error("Failed to select channel:", error);
      this.showToast("Failed to access channel", "error");
    }
  }

  async loadMessages(channelId, page = 1) {
    console.log(`Loading messages for channel ${channelId}, page ${page}`);
    try {
      const response = await this.fetchAPI(
        `/channels/${channelId}/messages?page=${page}&limit=50`,
        "GET"
      );

      console.log("Load messages response:", response);
      const result = await this.parseResponse(response);
      console.log("Load messages result:", result);

      if (result.success) {
        if (page === 1) {
          this.clearMessages();
        }

        const messages = Array.isArray(result.data)
          ? result.data
          : result.data.messages || [];
        console.log(`Loaded ${messages.length} messages:`, messages);
        messages.forEach((message) => {
          this.addMessageToUI(message, page > 1); // prepend if loading older messages
        });
      } else {
        this.showToast(
          result.error?.error ||
            result.error?.message ||
            "Failed to load messages",
          "error"
        );
      }
    } catch (error) {
      console.error("Failed to load messages:", error);
      this.showToast("Network error loading messages", "error");
    }
  }

  clearMessages() {
    const messagesList = document.getElementById("messages-list");
    messagesList.innerHTML = "";
  }

  addMessageToUI(message, prepend = false) {
    const messagesList = document.getElementById("messages-list");
    const messageElement = this.createMessageElement(message);

    if (prepend) {
      messagesList.insertBefore(messageElement, messagesList.firstChild);
    } else {
      messagesList.appendChild(messageElement);
      messagesList.scrollTop = messagesList.scrollHeight;
    }
  }

  createMessageElement(message) {
    const messageDiv = document.createElement("div");
    messageDiv.className = `message ${
      message.user_id === this.currentUser.id ? "own" : ""
    }`;
    messageDiv.dataset.messageId = message._id;

    if (message.is_flagged) {
      messageDiv.classList.add("flagged");
    }

    const timestamp = new Date(message.created_at).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });

    let avatar = "?";
    let username = "Unknown User";

    if (message.user && message.user.username) {
      username = message.user.username;
      avatar = username.charAt(0).toUpperCase();
    } else if (message.user_id === this.currentUser?.id) {
      // fallback to current user if its our own message
      username = this.currentUser.username;
      avatar = username.charAt(0).toUpperCase();
    }

    const isOwnMessage = message.user_id === this.currentUser.id;

    // get current user role in this channel
    const currentUserChannelRole = this.getCurrentUserChannelRole();
    const isChannelAdmin = currentUserChannelRole === "admin";

    let isChannelCreator = false;
    if (
      this.currentChannel &&
      this.currentChannel.created_by === this.currentUser.id
    ) {
      isChannelCreator = true;
    }

    const canDelete = isOwnMessage || isChannelAdmin || isChannelCreator;

    let actionButtons = `<div class="message-actions">`;

    if (canDelete) {
      actionButtons += `
        <button onclick="chatApp.deleteMessageById('${message._id}')" title="Delete" class="action-btn delete-btn">
          <i class="fas fa-trash"></i>
        </button>
      `;
    }

    actionButtons += `
      <button onclick="chatApp.flagMessageById('${message._id}')" title="Report" class="action-btn flag-btn">
        <i class="fas fa-flag"></i>
      </button>
    `;

    actionButtons += `</div>`;

    messageDiv.innerHTML = `
            <div class="message-header">
                <div class="message-avatar">${avatar}</div>
                <div class="message-info">
                    <span class="message-author">${this.escapeHtml(
                      username
                    )}</span>
                    <span class="message-time">${timestamp}</span>
                </div>
                ${actionButtons}
            </div>
            <div class="message-content">${this.formatMessageContent(
              message.content
            )}</div>
        `;

    return messageDiv;
  }

  formatMessageContent(content) {
    const urlRegex = /(https?:\/\/[^\s]+)/g;
    content = this.escapeHtml(content);
    content = content.replace(
      urlRegex,
      '<a href="$1" target="_blank" rel="noopener noreferrer">$1</a>'
    );

    // basic emoji support
    content = content.replace(/:\)/g, "😊");
    content = content.replace(/:\(/g, "😞");
    content = content.replace(/:D/g, "😃");
    content = content.replace(/:P/g, "😛");

    content = content.replace(/\n/g, "<br>");

    return content;
  }

  async sendMessage() {
    const input = document.getElementById("message-input");
    const content = input.value.trim();

    if (!content || !this.currentChannel) return;

    input.value = "";
    this.stopTyping();

    try {
      const response = await this.fetchAPI(
        `/channels/${this.currentChannel.id}/messages`,
        "POST",
        { content }
      );

      const result = await this.parseResponse(response);

      if (result.success) {
        console.log("Message sent successfully");
      } else {
        this.showToast(
          result.error?.error || "Failed to send message",
          "error"
        );
      }
    } catch (error) {
      console.error("Send message error:", error);
      this.showToast("Network error. Please try again.", "error");
    }
  }

  handleTyping() {
    if (!this.currentChannel || this.isTyping) return;

    this.isTyping = true;
    this.socket.emit("typing_start", { channel_id: this.currentChannel.id });

    if (this.typingTimeout) {
      clearTimeout(this.typingTimeout);
    }

    // stop typing after 3 seconds of inactivity
    this.typingTimeout = setTimeout(() => {
      this.stopTyping();
    }, 3000);
  }

  stopTyping() {
    if (!this.isTyping || !this.currentChannel) return;

    this.isTyping = false;
    this.socket.emit("typing_stop", { channel_id: this.currentChannel.id });

    if (this.typingTimeout) {
      clearTimeout(this.typingTimeout);
      this.typingTimeout = null;
    }
  }

  showTypingIndicator(data) {
    const container = document.getElementById("typing-indicators");
    const existingIndicator = container.querySelector(
      `[data-user-id="${data.user_id}"]`
    );

    if (existingIndicator) return;

    const indicator = document.createElement("div");
    indicator.className = "typing-indicator";
    indicator.dataset.userId = data.user_id;
    indicator.innerHTML = `
            <span>${this.escapeHtml(data.username)} is typing</span>
            <div class="typing-dots">
                <span class="typing-dot"></span>
                <span class="typing-dot"></span>
                <span class="typing-dot"></span>
            </div>
        `;

    container.appendChild(indicator);
  }

  hideTypingIndicator(userId) {
    const container = document.getElementById("typing-indicators");
    const indicator = container.querySelector(`[data-user-id="${userId}"]`);
    if (indicator) {
      indicator.remove();
    }
  }

  getCurrentUserChannelRole() {
    // find current user in channel members list
    if (
      !this.currentChannel ||
      !this.channelMembers ||
      !Array.isArray(this.channelMembers)
    ) {
      return "member"; // Default role
    }
    const currentUserMember = this.channelMembers.find(
      (member) => member.user_id === this.currentUser.id
    );

    return currentUserMember?.role || "member";
  }

  async handleCreateChannel(e) {
    e.preventDefault();

    const name = document.getElementById("channelName").value;
    const description = document.getElementById("channelDescription").value;
    const isPrivate = document.getElementById("channelPrivate").checked;

    try {
      const response = await this.fetchAPI("/channels", "POST", {
        name,
        description,
        is_private: isPrivate,
      });

      const result = await this.parseResponse(response);

      if (result.success) {
        this.showToast("Channel created successfully!", "success");
        this.closeModal("create-channel-modal");
        await this.loadChannels();
      } else {
        this.showToast(
          result.error.error ||
            result.error.message ||
            "Failed to create channel",
          "error"
        );
      }
    } catch (error) {
      console.error("Create channel error:", error);
      this.showToast("Network error. Please try again.", "error");
    }
  }

  async joinPublicChannel(channelId) {
    try {
      const response = await this.fetchAPI(
        `/channels/${channelId}/join`,
        "POST"
      );

      if (response.ok) {
        this.showToast("Joined channel successfully!", "success");
        await this.loadChannels();
        await this.loadPublicChannels();
      } else {
        const result = await this.parseResponse(response);
        this.showToast(
          result.error.error ||
            result.error.message ||
            "Failed to join channel",
          "error"
        );
      }
    } catch (error) {
      console.error("Join channel error:", error);
      this.showToast("Network error. Please try again.", "error");
    }
  }

  async leaveChannel(channelId) {
    if (!confirm("Are you sure you want to leave this channel?")) {
      return;
    }

    try {
      const response = await this.fetchAPI(
        `/channels/${channelId}/leave`,
        "DELETE"
      );

      if (response.ok) {
        this.showToast("Left channel successfully!", "success");

        const wasInLeavingChannel =
          this.currentChannel && this.currentChannel.id == channelId;
        const currentChannelBackup = this.currentChannel;

        await this.loadChannels();
        await this.loadPublicChannels();

        if (wasInLeavingChannel) {
          this.currentChannel = null;
          document.getElementById("current-channel-name").textContent =
            "Select a Channel";
          document.getElementById("current-channel-description").textContent =
            "";

          const messagesList = document.getElementById("messages-list");
          messagesList.innerHTML = `
            <div class="no-channel-selected">
              <i class="fas fa-comments"></i>
              <h3>Welcome to ChatBox</h3>
              <p>Select a channel from the sidebar to start chatting</p>
            </div>
          `;

          document.querySelectorAll(".channel-item").forEach((item) => {
            item.classList.remove("active");
          });
          document.getElementById("message-input").disabled = true;
          document.getElementById("send-btn").disabled = true;
          document.querySelector(".message-input-container").style.display =
            "none";
          document.getElementById("typing-indicators").innerHTML = "";

          this.hideChannelMembersSection();
          this.updateFlagButtonVisibility();
        } else {
          if (currentChannelBackup) {
            const channelElement = document.querySelector(
              `[data-channel-id="${currentChannelBackup.id}"]`
            );
            if (channelElement) {
              channelElement.classList.add("active");
            }
            this.currentChannel = currentChannelBackup;
          }
        }
      } else {
        const result = await this.parseResponse(response);
        this.showToast(
          result.error.error ||
            result.error.message ||
            "Failed to leave channel",
          "error"
        );
      }
    } catch (error) {
      console.error("Leave channel error:", error);
      this.showToast("Network error. Please try again.", "error");
    }
  }

  async handleUpdateProfile(e) {
    e.preventDefault();

    const username = document.getElementById("profileUsername").value;
    const email = document.getElementById("profileEmail").value;

    try {
      const response = await this.fetchAPI("/auth/profile", "PUT", {
        username,
        email,
      });

      const result = await this.parseResponse(response);

      if (result.success) {
        // update current user data
        const updatedUser = result.data.user || result.data;
        const oldUsername = this.currentUser.username;
        this.currentUser = updatedUser;
        this.updateUserProfile();

        if (oldUsername !== updatedUser.username) {
          this.updateUsernameInMessages(
            this.currentUser.id,
            updatedUser.username
          );
          this.updateChannelMembersList();
        }

        this.showToast("Profile updated successfully!", "success");
        this.closeModal("profile-modal");
      } else {
        const error = result.error;

        if (error.code === "VALIDATION_ERROR") {
          this.showToast(error.error || "Validation failed", "error");
        } else {
          this.showToast(error.error || "Failed to update profile", "error");
        }
      }
    } catch (error) {
      console.error("Update profile error:", error);
      this.showToast("Network error. Please try again.", "error");
    }
  }

  async deleteMessageById(messageId) {
    if (!messageId || messageId.startsWith("temp_")) {
      this.showToast("Cannot delete message while it's being sent", "warning");
      return;
    }

    if (!confirm("Are you sure you want to delete this message?")) {
      return;
    }

    try {
      const response = await this.fetchAPI(`/messages/${messageId}`, "DELETE");
      const result = await this.parseResponse(response);

      if (result.success) {
        this.showToast("Message deleted", "success");
      } else {
        this.showToast(
          result.error.error ||
            result.error.message ||
            "Failed to delete message",
          "error"
        );
      }
    } catch (error) {
      console.error("Delete message error:", error);
      this.showToast("Network error. Please try again.", "error");
    }
  }

  async flagMessageById(messageId) {
    const reason = "Inappropriate content";

    try {
      const response = await this.fetchAPI(
        `/messages/${messageId}/flag`,
        "PUT",
        { reason }
      );

      const result = await this.parseResponse(response);

      if (result.success) {
        this.showToast("Message reported", "success");
        const messageElement = document.querySelector(
          `[data-message-id="${messageId}"]`
        );
        if (messageElement) {
          messageElement.classList.add("flagged");
        }
      } else {
        this.showToast(
          result.error.error ||
            result.error.message ||
            "Failed to report message",
          "error"
        );
      }
    } catch (error) {
      console.error("Flag message error:", error);
      this.showToast("Network error. Please try again.", "error");
    }
  }

  async showFlaggedMessages() {
    try {
      const channelParam = this.currentChannel
        ? `?channel_id=${this.currentChannel.id}`
        : "";
      const response = await this.fetchAPI(
        `/messages/flagged${channelParam}`,
        "GET"
      );
      const result = await this.parseResponse(response);

      if (result.success) {
        const messagesList = document.getElementById("messages-list");
        const messages = result.data?.messages || result.data || [];
        const channelName = this.currentChannel
          ? ` in #${this.currentChannel.name}`
          : " (All Channels)";
        messagesList.innerHTML = `
          <div class="flagged-messages-header">
            <h3>🚩 Flagged Messages${channelName}</h3>
            <button onclick="console.log('Button clicked!'); chatApp.goBackToChannel()" class="back-btn">← Back to Channel</button>
          </div>
          <div class="flagged-messages-list">
            ${
              messages.length === 0
                ? "<p>No flagged messages found.</p>"
                : messages
                    .map((msg) => this.createFlaggedMessageElement(msg))
                    .join("")
            }
          </div>
        `;
      } else {
        this.showToast(
          result.error.error || "Failed to load flagged messages",
          "error"
        );
      }
    } catch (error) {
      console.error("Load flagged messages error:", error);
      this.showToast("Network error. Please try again.", "error");
    }
  }

  createFlaggedMessageElement(message) {
    const timestamp = new Date(message.created_at).toLocaleString();
    return `
      <div class="flagged-message">
        <div class="flagged-message-header">
          <strong>${this.escapeHtml(
            message.user?.username || "Unknown User"
          )}</strong>
          <span class="timestamp">${timestamp}</span>
        </div>
        <div class="flagged-message-content">${this.escapeHtml(
          message.content
        )}</div>
      </div>
    `;
  }

  goBackToChannel() {
    console.log("🔙 goBackToChannel called");
    console.log("Current channel:", this.currentChannel);

    if (this.currentChannel) {
      console.log("Forcing reload of current channel");

      const channelToSelect = this.currentChannel;
      this.currentChannel = null;

      this.selectChannel(channelToSelect);
    } else {
      console.log("No current channel, showing welcome screen");
      // welcome screen
      const messagesList = document.getElementById("messages-list");
      messagesList.innerHTML = `
        <div class="no-channel-selected">
          <i class="fas fa-comments"></i>
          <h3>Welcome to ChatBox</h3>
          <p>Select a channel from the sidebar to start chatting</p>
        </div>
      `;
    }
  }

  updateFlagButtonVisibility() {
    const flaggedBtn = document.getElementById("flagged-messages-btn");
    if (flaggedBtn) {
      if (this.currentUser && this.currentChannel) {
        flaggedBtn.style.display = "block";
      } else {
        flaggedBtn.style.display = "none";
      }
    }
  }

  async fetchAPI(endpoint, method = "GET", body = null) {
    const options = {
      method,
      headers: {
        "Content-Type": "application/json",
      },
    };

    if (this.authToken) {
      options.headers.Authorization = `Bearer ${this.authToken}`;
    }

    if (body) {
      options.body = JSON.stringify(body);
    }

    return fetch(this.apiBaseUrl + endpoint, options);
  }

  async parseResponse(response) {
    const rawData = await response.json();

    if (response.ok) {
      if (rawData.success && rawData.data !== undefined) {
        return {
          success: true,
          data: rawData.data,
          message: rawData.message,
          meta: rawData.meta,
        };
      } else {
        return {
          success: true,
          data: rawData,
          message: "Success",
        };
      }
    } else {
      if (rawData.success === false && rawData.error) {
        return {
          success: false,
          error: rawData.error,
          code: rawData.error.code || rawData.code,
        };
      } else {
        return {
          success: false,
          error: rawData,
          code: rawData.code,
        };
      }
    }
  }

  removeMessageFromUI(messageId) {
    const messageElement = document.querySelector(
      `[data-message-id="${messageId}"]`
    );
    if (messageElement) {
      messageElement.remove();
      console.log("🗑️ Removed message from UI:", messageId);
    }
  }

  escapeHtml(unsafe) {
    return unsafe
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }

  showToast(message, type = "info") {
    const toast = document.getElementById("toast");
    const messageEl = document.getElementById("toast-message");

    toast.className = `toast ${type}`;
    messageEl.textContent = message;
    toast.classList.add("show");

    setTimeout(() => {
      toast.classList.remove("show");
    }, 3000);
  }

  openModal(modalId) {
    const modal = document.getElementById(modalId);
    modal.classList.add("active");

    if (modalId === "profile-modal" && this.currentUser) {
      document.getElementById("profileUsername").value =
        this.currentUser.username;
      document.getElementById("profileEmail").value = this.currentUser.email;
    }
  }

  closeModal(modalId) {
    const modal = document.getElementById(modalId);
    modal.classList.remove("active");
    const forms = modal.querySelectorAll("form");
    forms.forEach((form) => form.reset());
  }

  closeAllModals() {
    document.querySelectorAll(".modal").forEach((modal) => {
      modal.classList.remove("active");
    });
  }

  logout() {
    localStorage.removeItem("authToken");
    this.authToken = null;
    this.currentUser = null;
    this.currentChannel = null;

    this.setUserOnlineStatus(false);
    this.hideChannelMembersSection();
    this.updateFlagButtonVisibility();

    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }

    this.showAuth();
    this.showToast("Logged out successfully", "success");
  }
}

function showLogin() {
  document.getElementById("login-form").classList.add("active");
  document.getElementById("register-form").classList.remove("active");
}

function showRegister() {
  document.getElementById("register-form").classList.add("active");
  document.getElementById("login-form").classList.remove("active");
}

function showCreateChannel() {
  chatApp.openModal("create-channel-modal");
}

function showProfile() {
  chatApp.openModal("profile-modal");
}

function showChannelMembers() {
  if (chatApp.currentChannel) {
    chatApp.openModal("members-modal");
  }
}

function logout() {
  chatApp.logout();
}

function sendMessage() {
  chatApp.sendMessage();
}

function closeModal(modalId) {
  chatApp.closeModal(modalId);
}

function refreshPublicChannels() {
  chatApp.loadPublicChannels();
}

function showFlaggedMessages() {
  chatApp.showFlaggedMessages();
}

// initialize the app when the page loads
const chatApp = new ChatApp();
