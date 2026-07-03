/**
 * Chat App Backend
 * ------------------
 * Express serves a couple of small REST endpoints (dummy login + chat
 * history), and Socket.IO handles real-time message delivery.
 *
 * Everything is kept in memory on purpose -- this is a take-home/demo
 * project, not a production service. Swap `messages`/`users` for a real
 * database (Mongo, Postgres, etc.) if you want persistence.
 */

const express = require("express");
const cors = require("cors");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*", // demo only -- lock this down to your real client origin in prod
    methods: ["GET", "POST"],
  },
});

const PORT = process.env.PORT || 4000;

// ---------------------------------------------------------------------------
// In-memory "database"
// ---------------------------------------------------------------------------

/** @type {{id: string, username: string}[]} */
const DUMMY_USERS = [
  { id: "u1", username: "alice", password: "password123" },
  { id: "u2", username: "bob", password: "password123" },
];

/** @type {{id: string, room: string, userId: string, username: string, text: string, timestamp: string}[]} */
let messages = [];
let messageIdCounter = 1;

/** Track who's currently connected: socket.id -> {userId, username} */
const onlineUsers = new Map();

// ---------------------------------------------------------------------------
// REST endpoints
// ---------------------------------------------------------------------------

// Health check
app.get("/api/health", (req, res) => {
  res.json({ ok: true, time: new Date().toISOString() });
});

// Dummy login -- checks against the hardcoded user list above and returns
// a fake "token" (just the user id). No real auth/JWT here on purpose,
// per the assignment's "can be dummy for now" note.
app.post("/api/login", (req, res) => {
  const { username, password } = req.body || {};

  if (!username || !password) {
    return res.status(400).json({ error: "username and password are required" });
  }

  const user = DUMMY_USERS.find(
    (u) => u.username.toLowerCase() === String(username).toLowerCase() && u.password === password
  );

  if (!user) {
    return res.status(401).json({ error: "Invalid username or password" });
  }

  return res.json({
    token: `dummy-token-${user.id}`,
    user: { id: user.id, username: user.username },
  });
});

// Fetch chat history for a room (default room used if none given)
app.get("/api/messages", (req, res) => {
  const room = req.query.room || "general";
  const roomMessages = messages.filter((m) => m.room === room);
  res.json(roomMessages);
});

// ---------------------------------------------------------------------------
// Socket.IO real-time logic
// ---------------------------------------------------------------------------

io.on("connection", (socket) => {
  console.log(`[socket] connected: ${socket.id}`);

  // Client identifies itself right after connecting
  socket.on("user:join", ({ userId, username, room = "general" }) => {
    onlineUsers.set(socket.id, { userId, username, room });
    socket.join(room);

    // Let the room know someone joined
    socket.to(room).emit("system:message", {
      text: `${username} joined the chat`,
      timestamp: new Date().toISOString(),
    });

    // Send the current online list to everyone in the room
    const roomUsers = [...onlineUsers.values()].filter((u) => u.room === room);
    io.to(room).emit("presence:update", roomUsers.map((u) => u.username));
  });

  // Incoming chat message
  socket.on("message:send", (payload) => {
    const { userId, username, room = "general", text } = payload || {};

    if (!text || !text.trim()) return;

    const message = {
      id: String(messageIdCounter++),
      room,
      userId,
      username,
      text: text.trim(),
      timestamp: new Date().toISOString(),
    };

    messages.push(message);

    // Broadcast to everyone in the room, including the sender, so every
    // client renders from the same source of truth.
    io.to(room).emit("message:new", message);
  });

  // Typing indicator (nice-to-have, cheap to add)
  socket.on("typing:start", ({ username, room = "general" }) => {
    socket.to(room).emit("typing:update", { username, isTyping: true });
  });

  socket.on("typing:stop", ({ username, room = "general" }) => {
    socket.to(room).emit("typing:update", { username, isTyping: false });
  });

  socket.on("disconnect", () => {
    const info = onlineUsers.get(socket.id);
    onlineUsers.delete(socket.id);

    if (info) {
      const { username, room } = info;
      socket.to(room).emit("system:message", {
        text: `${username} left the chat`,
        timestamp: new Date().toISOString(),
      });

      const roomUsers = [...onlineUsers.values()].filter((u) => u.room === room);
      io.to(room).emit("presence:update", roomUsers.map((u) => u.username));
    }

    console.log(`[socket] disconnected: ${socket.id}`);
  });
});

server.listen(PORT, () => {
  console.log(`Chat server listening on http://localhost:${PORT}`);
});
