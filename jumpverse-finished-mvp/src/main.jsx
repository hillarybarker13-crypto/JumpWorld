import React, { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import * as THREE from "three";
import { io } from "socket.io-client";
import { SERVER_URL } from "./config.js";
import "./style.css";

const localAccountKey = "jumpverse_account";

function getLocalAccount() {
  try { return JSON.parse(localStorage.getItem(localAccountKey)); } catch { return null; }
}
function saveLocalAccount(account) {
  localStorage.setItem(localAccountKey, JSON.stringify(account));
}

function Login({ onLogin }) {
  const [username, setUsername] = useState(getLocalAccount()?.username || "");
  const [status, setStatus] = useState("");

  async function start() {
    if (!username.trim()) return setStatus("Pick a username first.");
    try {
      const res = await fetch(`${SERVER_URL}/api/account`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), deviceId: getLocalAccount()?.deviceId })
      });
      const account = await res.json();
      saveLocalAccount(account);
      onLogin(account);
    } catch {
      const fallback = {
        username: username.trim(),
        friendCode: "JV-" + Math.random().toString(36).slice(2, 7).toUpperCase(),
        deviceId: crypto.randomUUID?.() || Math.random().toString(36).slice(2)
      };
      saveLocalAccount(fallback);
      onLogin(fallback);
    }
  }

  return <div className="screen">
    <div className="card stack">
      <h1>JumpVerse</h1>
      <p className="muted">Create your player, get a friend code, then join parkour arenas with friends.</p>
      <input className="input" value={username} onChange={e=>setUsername(e.target.value)} placeholder="Username" />
      <button className="btn primary" onClick={start}>Start Game</button>
      {status && <p className="muted">{status}</p>}
    </div>
  </div>;
}

function App() {
  const [account, setAccount] = useState(getLocalAccount());
  if (!account) return <Login onLogin={setAccount} />;
  return <Game account={account} />;
}

function Game({ account }) {
  const mountRef = useRef(null);
  const socketRef = useRef(null);
  const keys = useRef({});
  const joy = useRef({ x:0, y:0 });
  const jumpPressed = useRef(false);
  const emotePressed = useRef(false);

  const [maps, setMaps] = useState(null);
  const [arena, setArena] = useState(localStorage.getItem("jumpverse_arena") || "Cloud Climb");
  const [checkpoint, setCheckpoint] = useState(Number(localStorage.getItem(`progress_${arena}`) || 0));
  const [menuOpen, setMenuOpen] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [friends, setFriends] = useState([]);
  const [status, setStatus] = useState("Connecting...");
  const [hairColor, setHairColor] = useState(localStorage.getItem("hairColor") || "#6b3f23");
  const [hairStyle, setHairStyle] = useState(localStorage.getItem("hairStyle") || "Short");
  const [chat, setChat] = useState([]);
  const [chatText, setChatText] = useState("");

  useEffect(() => {
    fetch("/maps/maps.json").then(r=>r.json()).then(setMaps);
  }, []);

  useEffect(() => {
    fetch(`${SERVER_URL}/api/friends/${account.friendCode}`).then(r=>r.json()).then(d=>setFriends(d.friends || [])).catch(()=>{});
  }, [account.friendCode]);

  useEffect(() => {
    const socket = io(SERVER_URL, { transports: ["websocket", "polling"] });
    socketRef.current = socket;

    socket.on("connect", () => {
      setStatus("Online");
      socket.emit("register", { account, arena, checkpoint, hairColor, hairStyle });
      socket.emit("joinRoom", { room: arena, account });
    });
    socket.on("connect_error", () => setStatus("Server offline"));
    socket.on("chat", msg => setChat(prev => [...prev.slice(-20), msg]));
    socket.on("joinedFriendRoom", ({ room }) => {
      setArena(room);
      localStorage.setItem("jumpverse_arena", room);
      setMenuOpen(false);
    });
    return () => socket.disconnect();
  }, []);

  async function addFriend() {
    if (!joinCode.trim()) return;
    const code = joinCode.trim().toUpperCase();
    await fetch(`${SERVER_URL}/api/friends/add`, {
      method: "POST",
      headers: { "Content-Type":"application/json" },
      body: JSON.stringify({ myCode: account.friendCode, friendCode: code })
    }).catch(()=>{});
    const res = await fetch(`${SERVER_URL}/api/friends/${account.friendCode}`).catch(()=>null);
    if (res) {
      const data = await res.json();
      setFriends(data.friends || []);
    }
  }

  function joinFriend(code) {
    socketRef.current?.emit("joinFriend", { myCode: account.friendCode, targetCode: code });
    setMenuOpen(false);
  }

  function chooseArena(name) {
    setArena(name);
    localStorage.setItem("jumpverse_arena", name);
    const cp = Number(localStorage.getItem(`progress_${name}`) || 0);
    setCheckpoint(cp);
    socketRef.current?.emit("joinRoom", { room: name, account });
    setMenuOpen(false);
  }

  function sendChat() {
    if (!chatText.trim()) return;
    socketRef.current?.emit("chat", { room: arena, from: account.username, text: chatText.trim() });
    setChatText("");
  }

  if (!maps) return <div className="screen"><div className="card">Loading JumpVerse...</div></div>;

  return <>
    <ThreeGame
      mountRef={mountRef}
      maps={maps}
      arena={arena}
      account={account}
      socketRef={socketRef}
      keys={keys}
      joy={joy}
      jumpPressed={jumpPressed}
      emotePressed={emotePressed}
      checkpoint={checkpoint}
      setCheckpoint={setCheckpoint}
      hairColor={hairColor}
      hairStyle={hairStyle}
    />
    <div className="hud">
      <div className="topbar">
        <div className="panel">
          <b>JumpVerse</b>
          <div className="tiny">Status: {status}</div>
          <div className="tiny">Friend Code: <b>{account.friendCode}</b></div>
          <div className="tiny">Arena: {arena} • Checkpoint {checkpoint}</div>
        </div>
        <button className="menu-button" onClick={()=>setMenuOpen(true)}>☰</button>
      </div>
      <div className="chat panel">
        <div className="chat-log">
          {chat.map((m,i)=><div className="chat-line" key={i}><b>{m.from}:</b> {m.text}</div>)}
        </div>
        <div className="row">
          <input className="input" value={chatText} onChange={e=>setChatText(e.target.value)} placeholder="Chat..." onKeyDown={e=>{if(e.key==="Enter")sendChat()}} />
          <button className="btn primary" onClick={sendChat}>Send</button>
        </div>
      </div>
    </div>
    <MobileControls joy={joy} jumpPressed={jumpPressed} emotePressed={emotePressed} />

    {menuOpen && <div className="popup">
      <div className="popup-card stack">
        <h2>Menu</h2>
        <p className="muted">Do you want to exit this parkour, join a different parkour, or join a friend?</p>

        <h3>Choose Parkour</h3>
        <div className="row">
          {Object.keys(maps).map(name => <button className="btn primary" key={name} onClick={()=>chooseArena(name)}>{name}</button>)}
        </div>

        <h3>Avatar Hair</h3>
        <div className="row">
          <select className="select" value={hairStyle} onChange={e=>{setHairStyle(e.target.value); localStorage.setItem("hairStyle",e.target.value)}}>
            <option>Short</option><option>Long</option><option>Ponytail</option><option>Spiky</option>
          </select>
          <input className="input" type="color" value={hairColor} onChange={e=>{setHairColor(e.target.value); localStorage.setItem("hairColor",e.target.value)}} />
        </div>

        <h3>Friends</h3>
        <div className="row">
          <input className="input" value={joinCode} onChange={e=>setJoinCode(e.target.value.toUpperCase())} placeholder="Enter friend code" />
          <button className="btn secondary" onClick={addFriend}>Add</button>
        </div>
        <div className="friend-list">
          {friends.length === 0 && <p className="muted">No friends yet. Add someone with their friend code.</p>}
          {friends.map(f => <div className="friend-item" key={f.friendCode}>
            <span><b>{f.username}</b><br/><span className="tiny">{f.friendCode}</span></span>
            <button className="btn primary" onClick={()=>joinFriend(f.friendCode)}>Join</button>
          </div>)}
        </div>

        <button className="btn danger" onClick={()=>setMenuOpen(false)}>Cancel</button>
      </div>
    </div>}
  </>;
}

function ThreeGame({ mountRef, maps, arena, account, socketRef, keys, joy, jumpPressed, emotePressed, checkpoint, setCheckpoint, hairColor, hairStyle }) {
  useEffect(() => {
    const map = maps[arena];
    const mount = mountRef.current;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x06111f);

    const camera = new THREE.PerspectiveCamera(70, innerWidth/innerHeight, .1, 1000);
    const renderer = new THREE.WebGLRenderer({ antialias:true });
    renderer.setSize(innerWidth, innerHeight);
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    mount.appendChild(renderer.domElement);

    scene.add(new THREE.HemisphereLight(0xffffff, 0x223344, 2.4));
    const sun = new THREE.DirectionalLight(0xffffff, 1.8);
    sun.position.set(8,16,10);
    scene.add(sun);

    const platforms = [];
    const checkpoints = [];
    const mat = new THREE.MeshStandardMaterial({ color: arena==="Lava Rush"?0xff7a18:0x67e8f9, roughness:.55 });
    const finishMat = new THREE.MeshStandardMaterial({ color:0x86efac, emissive:0x003311 });
    const cpMat = new THREE.MeshStandardMaterial({ color:0xfde047, emissive:0x332200 });

    map.platforms.forEach((p,i)=>{
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w,p.h,p.d), p.finish?finishMat:mat);
      mesh.position.set(p.x,p.y,p.z);
      scene.add(mesh);
      platforms.push(mesh);

      if (p.checkpoint) {
        const cp = new THREE.Mesh(new THREE.CylinderGeometry(.55,.55,2.2,20), cpMat);
        cp.position.set(p.x,p.y+1.8,p.z);
        scene.add(cp);
        checkpoints.push({ mesh: cp, index:i, p });
      }
    });

    const player = makePlayer(hairColor, hairStyle, 0xa78bfa);
    scene.add(player);

    const startP = map.platforms[Math.min(checkpoint, map.platforms.length-1)] || map.platforms[0];
    player.position.set(startP.x, startP.y + 1, startP.z);

    let yaw = 0;
    let grounded = false;
    const velocity = new THREE.Vector3();
    const otherPlayers = new Map();

    function makeOther(code) {
      const group = makePlayer("#3b82f6", "Short", 0x22c55e);
      scene.add(group);
      otherPlayers.set(code, group);
      return group;
    }

    socketRef.current?.off("players");
    socketRef.current?.on("players", (players)=>{
      players.forEach(p=>{
        if (p.friendCode === account.friendCode) return;
        const other = otherPlayers.get(p.friendCode) || makeOther(p.friendCode);
        other.position.set(p.x||0,p.y||1,p.z||0);
        other.rotation.y = p.yaw||0;
      });
    });

    function down(e){keys.current[e.code]=true;if(e.code==="Space")jumpPressed.current=true;if(e.code==="KeyE")emotePressed.current=true}
    function up(e){keys.current[e.code]=false}
    addEventListener("keydown",down); addEventListener("keyup",up);

    let dragging=false,lastX=0;
    renderer.domElement.addEventListener("pointerdown",e=>{dragging=true;lastX=e.clientX});
    addEventListener("pointerup",()=>dragging=false);
    addEventListener("pointermove",e=>{if(dragging){yaw -= (e.clientX-lastX)*.006; lastX=e.clientX}});

    const clock = new THREE.Clock();

    function saveCP(i) {
      localStorage.setItem(`progress_${arena}`, String(i));
      setCheckpoint(i);
      socketRef.current?.emit("checkpoint", { friendCode: account.friendCode, arena, checkpoint:i });
    }

    function animate() {
      requestAnimationFrame(animate);
      const dt = Math.min(clock.getDelta(), .033);

      const forward = (keys.current.KeyW?1:0) - (keys.current.KeyS?1:0) - joy.current.y;
      const side = (keys.current.KeyD?1:0) - (keys.current.KeyA?1:0) + joy.current.x;
      const move = new THREE.Vector3(side,0,-forward);
      if(move.length()>1) move.normalize();
      move.applyAxisAngle(new THREE.Vector3(0,1,0),yaw);

      player.position.x += move.x * 8 * dt;
      player.position.z += move.z * 8 * dt;

      velocity.y -= 22*dt;
      if((jumpPressed.current || keys.current.Space) && grounded){velocity.y=10.5; grounded=false;}
      jumpPressed.current=false;
      player.position.y += velocity.y*dt;
      grounded=false;

      for(const platform of platforms) {
        const box = new THREE.Box3().setFromObject(platform);
        const insideX = player.position.x > box.min.x-.45 && player.position.x < box.max.x+.45;
        const insideZ = player.position.z > box.min.z-.45 && player.position.z < box.max.z+.45;
        if(insideX && insideZ && player.position.y <= box.max.y+.18 && player.position.y >= box.max.y-.5 && velocity.y <= 0) {
          player.position.y = box.max.y; velocity.y = 0; grounded = true;
        }
      }

      if(player.position.y < -10) {
        const p = map.platforms[checkpoint] || map.platforms[0];
        player.position.set(p.x,p.y+1,p.z); velocity.set(0,0,0);
      }

      checkpoints.forEach(cp=>{
        cp.mesh.rotation.y += dt*1.5;
        if(player.position.distanceTo(cp.mesh.position)<2.1 && cp.index>checkpoint) saveCP(cp.index);
      });

      if(emotePressed.current){ player.children[0].rotation.z = Math.sin(Date.now()*.03)*.35; setTimeout(()=>player.children[0].rotation.z=0,450); emotePressed.current=false; }

      player.rotation.y = yaw;
      const camOffset = new THREE.Vector3(0,5,9).applyAxisAngle(new THREE.Vector3(0,1,0),yaw);
      camera.position.copy(player.position).add(camOffset);
      camera.lookAt(player.position.x, player.position.y+1.5, player.position.z);

      socketRef.current?.emit("move", { room: arena, friendCode:account.friendCode, username:account.username, x:player.position.x, y:player.position.y, z:player.position.z, yaw });
      renderer.render(scene,camera);
    }
    animate();

    function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)}
    addEventListener("resize",resize);

    return ()=>{ removeEventListener("keydown",down); removeEventListener("keyup",up); removeEventListener("resize",resize); if(mount.contains(renderer.domElement)) mount.removeChild(renderer.domElement); renderer.dispose(); };
  }, [arena, hairColor, hairStyle]);

  return <div ref={mountRef} />;
}

function makePlayer(hairColor, hairStyle, bodyColor) {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1,1.35,.55), new THREE.MeshStandardMaterial({color:bodyColor}));
  body.position.y=1.2;
  const head = new THREE.Mesh(new THREE.SphereGeometry(.42,24,24), new THREE.MeshStandardMaterial({color:0xffd7a8}));
  head.position.y=2.1;
  let hairGeo;
  if(hairStyle==="Long") hairGeo = new THREE.BoxGeometry(.95,.9,.28);
  else if(hairStyle==="Ponytail") hairGeo = new THREE.SphereGeometry(.35,16,16);
  else if(hairStyle==="Spiky") hairGeo = new THREE.ConeGeometry(.55,.65,8);
  else hairGeo = new THREE.SphereGeometry(.47,24,12,0,Math.PI*2,0,Math.PI/2);
  const hair = new THREE.Mesh(hairGeo, new THREE.MeshStandardMaterial({color:new THREE.Color(hairColor)}));
  hair.position.y = hairStyle==="Long"?1.95:2.3;
  if(hairStyle==="Ponytail") hair.position.z=.38;
  const leg1 = new THREE.Mesh(new THREE.BoxGeometry(.35,.8,.35), new THREE.MeshStandardMaterial({color:0x334155}));
  const leg2 = leg1.clone(); leg1.position.set(-.24,.4,0); leg2.position.set(.24,.4,0);
  g.add(body,head,hair,leg1,leg2);
  return g;
}

function MobileControls({ joy, jumpPressed, emotePressed }) {
  const baseRef=useRef(null), stickRef=useRef(null);
  function reset(){ if(stickRef.current){stickRef.current.style.left="39px";stickRef.current.style.top="39px"} joy.current={x:0,y:0}; }
  function move(e){ const t=e.touches?.[0]||e; const r=baseRef.current.getBoundingClientRect(); let x=t.clientX-(r.left+r.width/2), y=t.clientY-(r.top+r.height/2); const max=42, dist=Math.min(max,Math.hypot(x,y)), a=Math.atan2(y,x), dx=Math.cos(a)*dist, dy=Math.sin(a)*dist; stickRef.current.style.left=`${39+dx}px`; stickRef.current.style.top=`${39+dy}px`; joy.current={x:dx/max,y:dy/max}; }
  return <div className="mobile-controls">
    <div ref={baseRef} className="joystick-base" onTouchStart={move} onTouchMove={move} onTouchEnd={reset} onPointerDown={move} onPointerMove={e=>e.buttons===1&&move(e)} onPointerUp={reset}><div ref={stickRef} className="joystick-stick"/></div>
    <div className="actions">
      <button className="round emote" onTouchStart={()=>emotePressed.current=true} onClick={()=>emotePressed.current=true}>EMOTE</button>
      <button className="round" onTouchStart={()=>jumpPressed.current=true} onClick={()=>jumpPressed.current=true}>JUMP</button>
    </div>
  </div>
}

createRoot(document.getElementById("root")).render(<App />);
