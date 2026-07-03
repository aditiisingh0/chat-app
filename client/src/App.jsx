import { useEffect, useRef, useState } from "react";
import { io } from "socket.io-client";
import "./App.css";

const SERVER_URL = import.meta.env.VITE_SERVER_URL || "http://localhost:4000";
const ROOM = "general";

function formatTime(isoString) {
  const d = new Date(isoString);
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDate(isoString) {
  const d = new Date(isoString);
  return d.toLocaleDateString([], { month: "short", day: "numeric" });
}

// -----------------------------------------------------------------------
// Login screen -- calls the dummy REST login endpoint
// -----------------------------------------------------------------------
function LoginScreen({ onLogin }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await fetch(`${SERVER_URL}/api/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Login failed");
        return;
      }
      onLogin(data.user);
    } catch {
      setError("Could not reach the server. Is it running?");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-screen">
      <div className="login-card">
        <div className="prompt-row">
          <span className="prompt-symbol">&gt;</span>
          <span className="prompt-text">connect --room {ROOM}</span>
          <span className="cursor" />
        </div>
        <h1>sign in</h1>
        <p className="login-hint">
          demo accounts: <code>alice</code> / <code>bob</code>, password{" "}
          <code>password123</code>
        </p>
        <form onSubmit={submit}>
          <label>
            username
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="alice"
              autoFocus
            />
          </label>
          <label>
            password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
            />
          </label>
          {error && <div className="error-text">{error}</div>}
          <button type="submit" disabled={loading}>
            {loading ? "connecting…" : "enter chat"}
          </button>
        </form>
      </div>
    </div>
  );
}

// -----------------------------------------------------------------------
// Chat screen
// -----------------------------------------------------------------------
function ChatScreen({ user, onLogout }) {
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [online, setOnline] = useState([]);
  const [typingUser, setTypingUser] = useState(null);
  const [connected, setConnected] = useState(false);
  const socketRef = useRef(null);
  const bottomRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  // Load history, then open the socket connection
  useEffect(() => {
    let cancelled = false;

    fetch(`${SERVER_URL}/api/messages?room=${ROOM}`)
      .then((res) => res.json())
      .then((history) => {
        if (!cancelled) setMessages(history);
      })
      .catch(() => {});

    const socket = io(SERVER_URL, { transports: ["websocket", "polling"] });
    socketRef.current = socket;

    socket.on("connect", () => {
      setConnected(true);
      socket.emit("user:join", { userId: user.id, username: user.username, room: ROOM });
    });

    socket.on("disconnect", () => setConnected(false));

    socket.on("message:new", (msg) => {
      setMessages((prev) => [...prev, msg]);
    });

    socket.on("system:message", (sysMsg) => {
      setMessages((prev) => [...prev, { id: `sys-${Date.now()}`, system: true, ...sysMsg }]);
    });

    socket.on("presence:update", (users) => setOnline(users));

    socket.on("typing:update", ({ username, isTyping }) => {
      setTypingUser(isTyping ? username : null);
    });

    return () => {
      cancelled = true;
      socket.disconnect();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const sendMessage = (e) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || !socketRef.current) return;
    socketRef.current.emit("message:send", {
      userId: user.id,
      username: user.username,
      room: ROOM,
      text,
    });
    setDraft("");
    socketRef.current.emit("typing:stop", { username: user.username, room: ROOM });
  };

  const handleDraftChange = (e) => {
    setDraft(e.target.value);
    if (!socketRef.current) return;
    socketRef.current.emit("typing:start", { username: user.username, room: ROOM });
    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socketRef.current.emit("typing:stop", { username: user.username, room: ROOM });
    }, 1200);
  };

  let lastDate = null;

  return (
    <div className="chat-screen">
      <header className="chat-header">
        <div className="header-left">
          <span className={`status-dot ${connected ? "on" : "off"}`} />
          <span className="room-name">#{ROOM}</span>
        </div>
        <div className="header-right">
          <span className="online-list" title={online.join(", ")}>
            {online.length} online
          </span>
          <span className="me">{user.username}</span>
          <button className="logout-btn" onClick={onLogout}>
            log out
          </button>
        </div>
      </header>

      <div className="message-list">
        {messages.map((m) => {
          const showDivider = !m.system && formatDate(m.timestamp) !== lastDate;
          if (!m.system) lastDate = formatDate(m.timestamp);

          if (m.system) {
            return (
              <div key={m.id} className="system-line">
                {m.text}
              </div>
            );
          }

          const isMe = m.username === user.username;
          return (
            <div key={m.id}>
              {showDivider && <div className="date-divider">{formatDate(m.timestamp)}</div>}
              <div className={`message-row ${isMe ? "me" : "them"}`}>
                {!isMe && <span className="avatar">{m.username[0]?.toUpperCase()}</span>}
                <div className="bubble">
                  {!isMe && <span className="bubble-username">{m.username}</span>}
                  <span className="bubble-text">{m.text}</span>
                  <span className="bubble-time">{formatTime(m.timestamp)}</span>
                </div>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </div>

      <div className="typing-strip">{typingUser ? `${typingUser} is typing…` : "\u00A0"}</div>

      <form className="composer" onSubmit={sendMessage}>
        <input
          value={draft}
          onChange={handleDraftChange}
          placeholder="Type a message"
          autoFocus
        />
        <button type="submit" disabled={!draft.trim()}>
          send
        </button>
      </form>
    </div>
  );
}

// -----------------------------------------------------------------------
// Root
// -----------------------------------------------------------------------
export default function App() {
  const [user, setUser] = useState(() => {
    const saved = sessionStorage.getItem("chat-user");
    return saved ? JSON.parse(saved) : null;
  });

  const handleLogin = (u) => {
    sessionStorage.setItem("chat-user", JSON.stringify(u));
    setUser(u);
  };

  const handleLogout = () => {
    sessionStorage.removeItem("chat-user");
    setUser(null);
  };

  return user ? (
    <ChatScreen user={user} onLogout={handleLogout} />
  ) : (
    <LoginScreen onLogin={handleLogin} />
  );
}
