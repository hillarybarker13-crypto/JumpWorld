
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
function db(){ if(!fs.existsSync(dbPath)) fs.writeFileSync(dbPath, JSON.stringify({accounts:{},friends:{},progress:{}},null,2)); return JSON.parse(fs.readFileSync(dbPath,"utf8")); }
function save(d){ fs.writeFileSync(dbPath, JSON.stringify(d,null,2)); }
function code(){ return "JV-" + Math.random().toString(36).slice(2,7).toUpperCase(); }
app.get("/", (_,res)=>res.send("JumpVerse server is live."));
app.post("/api/account",(req,res)=>{const d=db();let existing=Object.values(d.accounts).find(a=>a.deviceId===req.body.deviceId);if(existing){existing.username=String(req.body.username||"Player").slice(0,20);save(d);return res.json(existing)}let friendCode=code();while(d.accounts[friendCode])friendCode=code();const account={username:String(req.body.username||"Player").slice(0,20),friendCode,deviceId:req.body.deviceId||("dev-"+Date.now()+Math.random())};d.accounts[friendCode]=account;d.friends[friendCode]=d.friends[friendCode]||[];save(d);res.json(account)});
app.get("/api/friends/:code",(req,res)=>{const d=db();res.json({friends:(d.friends[req.params.code]||[]).map(c=>d.accounts[c]).filter(Boolean)})});
app.post("/api/friends/add",(req,res)=>{const d=db(),a=String(req.body.myCode||"").toUpperCase(),b=String(req.body.friendCode||"").toUpperCase();if(!d.accounts[a]||!d.accounts[b]||a===b)return res.json({ok:false});d.friends[a]=d.friends[a]||[];d.friends[b]=d.friends[b]||[];if(!d.friends[a].includes(b))d.friends[a].push(b);if(!d.friends[b].includes(a))d.friends[b].push(a);save(d);res.json({ok:true})});

const server = http.createServer(app);
const io = new Server(server,{cors:{origin:"*",methods:["GET","POST"]}});
const players = new Map();
const friendRooms = new Map();
function active(room){const now=Date.now();for(const[id,p]of players.entries()) if(now-(p.lastSeen||0)>12000) players.delete(id); return [...players.values()].filter(p=>p.room===room);}
io.on("connection",socket=>{
 socket.on("register",({account,arena,checkpoint})=>{if(!account?.friendCode)return;players.set(socket.id,{friendCode:account.friendCode,username:account.username,room:arena,checkpoint,x:0,y:1,z:0,yaw:0,lastSeen:Date.now()});friendRooms.set(account.friendCode,arena)});
 socket.on("joinRoom",({room,account})=>{for(const r of socket.rooms) if(r!==socket.id) socket.leave(r);socket.join(room);const p=players.get(socket.id)||{};players.set(socket.id,{...p,friendCode:account?.friendCode||p.friendCode,username:account?.username||p.username,room,lastSeen:Date.now()});if(account?.friendCode)friendRooms.set(account.friendCode,room);io.to(room).emit("players",active(room))});
 socket.on("joinFriend",({targetCode})=>{const room=friendRooms.get(String(targetCode||"").toUpperCase());if(!room)return;for(const r of socket.rooms) if(r!==socket.id) socket.leave(r);socket.join(room);const p=players.get(socket.id)||{};players.set(socket.id,{...p,room,lastSeen:Date.now()});socket.emit("joinedFriendRoom",{room});io.to(room).emit("players",active(room))});
 socket.on("move",data=>{const p=players.get(socket.id)||{};const next={...p,...data,lastSeen:Date.now()};players.set(socket.id,next);if(next.friendCode&&next.room)friendRooms.set(next.friendCode,next.room);io.to(next.room).emit("players",active(next.room))});
 socket.on("checkpoint",({friendCode,arena,checkpoint})=>{const d=db();d.progress[friendCode]=d.progress[friendCode]||{};d.progress[friendCode][arena]=checkpoint;save(d)});
 socket.on("chat",msg=>{if(!msg?.room||!msg?.text)return;io.to(msg.room).emit("chat",{from:String(msg.from||"Player").slice(0,20),text:String(msg.text).slice(0,120),time:Date.now()})});
 socket.on("disconnect",()=>{const p=players.get(socket.id);players.delete(socket.id);if(p?.room)io.to(p.room).emit("players",active(p.room))});
});
setInterval(()=>{const rooms=new Set([...players.values()].map(p=>p.room).filter(Boolean));for(const r of rooms)io.to(r).emit("players",active(r))},5000);
const PORT=process.env.PORT||3001;
server.listen(PORT,()=>console.log(`JumpVerse server running on ${PORT}`));
