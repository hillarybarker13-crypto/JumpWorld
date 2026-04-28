# JumpVerse Finished MVP

This is a deployable starter MVP for a social multiplayer 3D parkour game.

## What is included

- 3D parkour gameplay
- Mobile joystick controls
- Desktop keyboard controls
- Jumping
- Checkpoints
- Saved progress
- Username/account creation
- Unique friend codes
- Friend adding by code
- Join friend rooms
- Multiplayer position syncing
- Basic chat
- 3D avatar with working hair color/style options
- Multiple parkour maps
- Backend server with JSON database
- Ready for Vercel + Render/Railway deployment

## Important real talk

This is a real deployable multiplayer MVP, not a full Roblox/PK XD clone.

It does not include:
- password login security
- moderation tools
- real money items
- polished professional 3D assets
- anti-cheat
- app store publishing

## Run locally

### 1. Run backend

```bash
cd server
npm install
npm start
```

### 2. Run frontend

Open a second terminal:

```bash
npm install
npm run dev
```

## Deploy online

### Backend: Render or Railway

Deploy the `/server` folder.

Use:

```text
Build Command: npm install
Start Command: npm start
```

After deployment, copy your backend URL.

Example:

```text
https://jumpverse-server.onrender.com
```

### Frontend: Vercel

Before deploying frontend, open:

```text
src/config.js
```

Change:

```js
export const SERVER_URL = "http://localhost:3001";
```

to your live backend URL:

```js
export const SERVER_URL = "https://your-server.onrender.com";
```

Then deploy the main project folder to Vercel.

## Controls

Desktop:
- WASD = move
- Space = jump
- E = emote
- Mouse/touch drag = camera

Mobile:
- Left joystick = move
- Jump button = jump
- Emote button = emote
- Drag screen = camera
