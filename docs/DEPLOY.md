# Deploy the multiplayer relay (`server/`)

The relay is a tiny Node + WebSocket server. Friends connect with a `wss://…` URL.

After it’s live, open **Multiplayer Lounge** and set:

```text
wss://YOUR-HOST
```

(or put that in `.env` as `VITE_MP_SERVER_URL`)

---

## Option A — Render (easiest free tier)

1. Push this repo to GitHub.
2. Go to [render.com](https://render.com) → **New** → **Blueprint**.
3. Select the repo (it reads `render.yaml`).
4. Deploy **card-casino-mp**.
5. Copy the service URL, e.g. `https://card-casino-mp.onrender.com`.
6. In the game use:

```text
wss://card-casino-mp.onrender.com
```

> Free Render services sleep when idle — first join after a nap can take ~30–60s.

**Manual (no Blueprint):** New → Web Service → root directory `server` → Build `npm install` → Start `npm start`.

---

## Option B — Railway

1. [railway.app](https://railway.app) → **New Project** → **Deploy from GitHub**.
2. Settings:
   - **Root Directory:** `server`
   - **Start Command:** `npm start`
3. Railway gives you a public HTTPS domain.
4. Use `wss://your-app.up.railway.app` in Multiplayer Lounge.

---

## Option C — Fly.io

From the repo root (with [flyctl](https://fly.io/docs/hands-on/install-flyctl/) installed):

```powershell
fly auth login
fly launch --no-deploy
# edit fly.toml app name if needed
fly deploy
```

Then:

```text
wss://card-casino-mp.fly.dev
```

(Use the hostname Fly prints.)

---

## Option D — Any VPS (DigitalOcean, Linode, etc.)

```bash
# on the VPS
git clone YOUR_REPO
cd YOUR_REPO/server
npm install
node index.mjs
```

Put **Caddy** or **nginx** in front with HTTPS + WebSocket upgrade, e.g. Caddy:

```caddy
mp.yourdomain.com {
  reverse_proxy localhost:8787
}
```

Clients use `wss://mp.yourdomain.com`.

---

## Check that it’s up

```text
https://YOUR-HOST/health
```

Should return JSON like `{ "ok": true, "service": "card-casino-mp" }`.

---

## Connect the game

1. Run the UI locally: `npm.cmd run dev`
2. Multiplayer Lounge → Relay server URL → `wss://YOUR-HOST` → **Save & Connect**
3. Wait for **● Online**
4. Create a room → share code/link with friends (they must use the **same** `wss://` URL)
