import express from "express";
import http from "http";
import cors from "cors";
import fs from "fs";
import path from "path";
import { Server } from "socket.io";

const app = express();
app.use(cors());
app.use(express.json());

const dbPath = path.resolve("jumpverse-db.json");

function readDB() {
  if (!fs.existsSync(dbPath)) {
    fs.writeFileSync(dbPath, JSON.stringify({ accounts: {}, friends: {}, progress: {} }, null, 2));
  }
  return JSON.parse(fs.readFileSync(dbPath, "utf8"));
}
function writeDB(db) {
  fs.writeFileSync(dbPath, JSON.stringify(db, null, 2));
}
function makeCode() {
  return "JV-" + Math.random().toString(36).slice(2, 7).toUpperCase();
}
function makeDeviceId() {
  return "dev-" + Math.random().toString(36).slice(2) + Date.now().toString(36);
}

app.get("/", (req, res) => res.send("JumpVerse server is live."));

app.post("/api/account", (req, res) => {
  const db = readDB();
  const username = String(req.body.username || "Player").slice(0, 20);
  let deviceId = req.body.deviceId;

  let existing = Object.values(db.accounts).find(a => a.deviceId === deviceId);
  if (existing) {
    existing.username = username;
    writeDB(db);
    return res.json(existing);
  }

  let friendCode = makeCode();
  while (db.accounts[friendCode]) friendCode = makeCode();
  deviceId = deviceId || makeDeviceId();

  const account = { username, friendCode, deviceId, createdAt: Date.now() };
  db.accounts[friendCode] = account;
  db.friends[friendCode] = db.friends[friendCode] || [];
  writeDB(db);
  res.json(account);
});

app.get("/api/friends/:code", (req, res) => {
  const db = readDB();
  const code = req.params.code;
  const list = db.friends[code] || [];
  const friends = list.map(friendCode => db.accounts[friendCode]).filter(Boolean);
  res.json({ friends });
});

app.post("/api/friends/add", (req, res) => {
  const db = readDB();
  const myCode = String(req.body.myCode || "").toUpperCase();
  const friendCode = String(req.body.friendCode || "").toUpperCase();

  if (!db.accounts[myCode]) return res.status(404).json({ error: "Your account was not found." });
  if (!db.accounts[friendCode]) return res.status(404).json({ error: "Friend code was not found." });
  if (myCode === friendCode) return res.status(400).json({ error: "You cannot add yourself." });

  db.friends[myCode] = db.friends[myCode] || [];
  db.friends[friendCode] = db.friends[friendCode] || [];
  if (!db.friends[myCode].includes(friendCode)) db.friends[myCode].push(friendCode);
  if (!db.friends[friendCode].includes(myCode)) db.friends[friendCode].push(myCode);

  writeDB(db);
  res.json({ ok: true });
});

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*", methods: ["GET","POST"] } });

const players = new Map();
const friendRooms = new Map();

io.on("connection", socket => {
  socket.on("register", ({ account, arena, checkpoint, hairColor, hairStyle }) => {
    if (!account?.friendCode) return;
    players.set(socket.id, {
      friendCode: account.friendCode,
      username: account.username,
      room: arena,
      checkpoint: checkpoint || 0,
      hairColor,
      hairStyle,
      x:0,y:1,z:0,yaw:0
    });
    friendRooms.set(account.friendCode, arena);
  });

  socket.on("joinRoom", ({ room, account }) => {
    for (const r of socket.rooms) if (r !== socket.id) socket.leave(r);
    socket.join(room);
    const p = players.get(socket.id) || {};
    p.room = room;
    p.friendCode = account?.friendCode || p.friendCode;
    p.username = account?.username || p.username;
    players.set(socket.id, p);
    if (p.friendCode) friendRooms.set(p.friendCode, room);
  });

  socket.on("joinFriend", ({ targetCode }) => {
    const room = friendRooms.get(String(targetCode || "").toUpperCase());
    if (!room) return;
    for (const r of socket.rooms) if (r !== socket.id) socket.leave(r);
    socket.join(room);
    const p = players.get(socket.id) || {};
    p.room = room;
    players.set(socket.id, p);
    socket.emit("joinedFriendRoom", { room });
  });

  socket.on("move", data => {
    const p = players.get(socket.id) || {};
    const next = { ...p, ...data };
    players.set(socket.id, next);
    if (next.friendCode && next.room) friendRooms.set(next.friendCode, next.room);
    const roomPlayers = [...players.values()].filter(player => player.room === next.room);
    io.to(next.room).emit("players", roomPlayers);
  });

  socket.on("checkpoint", ({ friendCode, arena, checkpoint }) => {
    const db = readDB();
    db.progress[friendCode] = db.progress[friendCode] || {};
    db.progress[friendCode][arena] = checkpoint;
    writeDB(db);
    const p = players.get(socket.id) || {};
    p.checkpoint = checkpoint;
    players.set(socket.id, p);
  });

  socket.on("chat", msg => {
    if (!msg?.room || !msg?.text) return;
    io.to(msg.room).emit("chat", {
      from: String(msg.from || "Player").slice(0, 20),
      text: String(msg.text).slice(0, 120),
      time: Date.now()
    });
  });

  socket.on("disconnect", () => {
    const p = players.get(socket.id);
    players.delete(socket.id);
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => console.log(`JumpVerse server running on ${PORT}`));
