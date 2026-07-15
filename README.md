# Card Casino

Browser mega-casino with **true online multiplayer** via a WebSocket relay.

## Play (single player + local UI)

```powershell
cd ~/Projects/card-casino
npm.cmd install
npm.cmd run dev
```

## Online multiplayer (friends across the internet)

### 1. Start the game + relay together

```powershell
npm.cmd run dev:all
```

Or in two terminals:

```powershell
npm.cmd run mp
npm.cmd run dev
```

- Vite app: `http://localhost:5173`
- Relay health: `http://localhost:8787/health`
- WebSocket: `ws://localhost:8787`

### 2. Play with friends on your LAN

1. Find your PC’s LAN IP (e.g. `192.168.1.20`)
2. Friend opens `http://YOUR_LAN_IP:5173`
3. In **Multiplayer Lounge**, set relay to `ws://YOUR_LAN_IP:8787`
4. Host creates a room → share the **code** or **join link**

> Windows firewall may ask to allow Node on port 8787 — allow it.

### 3. Play across the public internet

Step-by-step for Render / Railway / Fly / VPS: **[docs/DEPLOY.md](docs/DEPLOY.md)**

Short version: deploy `server/`, then point every client at:

```text
wss://your-deployed-host
```

in Multiplayer Lounge (or set `VITE_MP_SERVER_URL`).

### Room flow

1. Open **Multiplayer Lounge**
2. Wait for **● Online**
3. Host → Create Online Room
4. Copy join link / code
5. Friends join → Ready → Host starts

Modes: Party Poker · Party Blackjack · Shared Roulette · Room Bingo

## Cash Office & games

See the lobby for 23+ single-player tables plus bonuses, loans, and bailouts.
