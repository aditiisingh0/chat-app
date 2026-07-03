# Chat App

A minimal real-time chat application:

- **Backend:** Node.js + Express + Socket.IO (`/server`)
- **Frontend:** React (Vite) + `socket.io-client` (`/client`)
- **Auth:** dummy login (hardcoded users, no real password hashing/JWT — see note below)
- **Bonus features implemented:** dummy login, message timestamps, online user count, typing indicator, chat history on join

> Note on "React Native": the brief said to fall back to React if React Native isn't available, so this is a
> React web app. It runs fine in a mobile browser. If you specifically need a native `.apk`, the same backend
> works as-is — you'd only need to rebuild the `client/` UI with React Native / Expo and run `eas build` or
> `react-native run-android` in an environment with the Android SDK, which isn't available here.

## Project structure

```
chat-app/
├── server/           # Node.js + Socket.IO backend
│   ├── index.js
│   └── package.json
└── client/           # React (Vite) frontend
    ├── src/
    │   ├── App.jsx
    │   └── App.css
    ├── .env.example
    └── package.json
```

## Running it locally

### 1. Backend

```bash
cd server
npm install
npm start
# -> Chat server listening on http://localhost:4000
```

### 2. Frontend

In a second terminal:

```bash
cd client
npm install
npm run dev
# -> open the printed http://localhost:5173 URL
```

By default the client talks to `http://localhost:4000`. To point it at a different backend
(e.g. once deployed), copy `.env.example` to `.env` and set `VITE_SERVER_URL`.

### 3. Try it out

- Open the app in two browser windows/tabs (or two browsers).
- Log in as `alice` / `password123` in one, `bob` / `password123` in the other.
- Messages sent from either window appear in both in real time, with timestamps,
  an online-user count, and a typing indicator.

## How it works

**REST endpoints** (`server/index.js`):
- `POST /api/login` — dummy auth, checks against an in-memory user list, returns a fake token + user object
- `GET /api/messages?room=general` — chat history for a room, used to hydrate the UI on load
- `GET /api/health` — basic health check

**Socket.IO events:**
- `user:join` — client announces itself after connecting (joins a room, updates presence)
- `message:send` (client → server) / `message:new` (server → room) — the actual chat message
- `typing:start` / `typing:stop` (client → server) / `typing:update` (server → room)
- `presence:update` — pushed whenever someone joins/leaves, gives the current online list
- `system:message` — "so-and-so joined/left" notices

All chat state (`messages`, presence) is kept **in memory** on the server — it resets on restart.
Swapping in a real database is the natural next step for a production version.

## Known limitations / what I'd add next

- Auth is intentionally dummy (per the assignment) — no password hashing, no real JWT/session, no signup flow.
- Single hardcoded room (`general`) — the data model supports multiple rooms, just no UI for switching yet.
- No message persistence beyond process memory.
- No read receipts / message editing / delete.
