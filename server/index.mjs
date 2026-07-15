import { createServer } from 'node:http'
import { WebSocketServer } from 'ws'

const PORT = Number(process.env.PORT || 8787)

/** @typedef {{ id: string, name: string, chips: number, ready: boolean, isHost: boolean, lastSeen: number }} MpPlayer */
/** @typedef {{ code: string, hostId: string, game: string, phase: string, players: MpPlayer[], seed: number, hand: number, pot: number, message: string, payload: Record<string, unknown>, updatedAt: number }} MpRoom */

/** @type {Map<string, MpRoom>} */
const rooms = new Map()
/** @type {Map<import('ws').WebSocket, { playerId: string, roomCode: string | null }>} */
const clients = new Map()

function makeCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < 5; i += 1) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)]
  }
  if (rooms.has(out)) return makeCode()
  return out
}

function send(ws, msg) {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg))
}

function broadcastRoom(code) {
  const room = rooms.get(code)
  if (!room) return
  room.updatedAt = Date.now()
  const payload = JSON.stringify({ type: 'room', room })
  for (const [sock, meta] of clients) {
    if (meta.roomCode === code && sock.readyState === 1) sock.send(payload)
  }
}

function leaveRoom(ws) {
  const meta = clients.get(ws)
  if (!meta?.roomCode) return
  const code = meta.roomCode
  const room = rooms.get(code)
  meta.roomCode = null
  if (!room) return

  room.players = room.players.filter((p) => p.id !== meta.playerId)
  if (room.players.length === 0) {
    rooms.delete(code)
    return
  }
  if (room.hostId === meta.playerId) {
    room.hostId = room.players[0].id
    room.players.forEach((p) => {
      p.isHost = p.id === room.hostId
    })
    room.message = `${room.players[0].name} is the new host`
  }
  broadcastRoom(code)
}

const httpServer = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
    })
    res.end(
      JSON.stringify({
        ok: true,
        rooms: rooms.size,
        players: clients.size,
        service: 'card-casino-mp',
      }),
    )
    return
  }
  res.writeHead(200, {
    'Content-Type': 'text/plain',
    'Access-Control-Allow-Origin': '*',
  })
  res.end('Card Casino multiplayer relay — connect via WebSocket')
})

const wss = new WebSocketServer({ server: httpServer })

wss.on('connection', (ws) => {
  clients.set(ws, { playerId: '', roomCode: null })

  ws.on('message', (raw) => {
    let msg
    try {
      msg = JSON.parse(String(raw))
    } catch {
      send(ws, { type: 'error', message: 'Invalid JSON' })
      return
    }

    const meta = clients.get(ws)
    if (!meta) return

    if (msg.type === 'hello') {
      meta.playerId = String(msg.playerId || '')
      send(ws, { type: 'welcome', playerId: meta.playerId, rooms: rooms.size })
      return
    }

    if (msg.type === 'ping') {
      send(ws, { type: 'pong', t: Date.now() })
      return
    }

    if (msg.type === 'create') {
      const player = msg.player
      if (!player?.id || !player?.name) {
        send(ws, { type: 'error', message: 'Missing player' })
        return
      }
      meta.playerId = player.id
      leaveRoom(ws)
      const code = makeCode()
      /** @type {MpRoom} */
      const room = {
        code,
        hostId: player.id,
        game: msg.game || 'poker',
        phase: 'lobby',
        players: [
          {
            ...player,
            isHost: true,
            ready: true,
            lastSeen: Date.now(),
          },
        ],
        seed: Math.floor(Math.random() * 1e9),
        hand: 0,
        pot: 0,
        message: 'Online room open — share the code with friends',
        payload: {},
        updatedAt: Date.now(),
      }
      rooms.set(code, room)
      meta.roomCode = code
      send(ws, { type: 'room', room })
      return
    }

    if (msg.type === 'join') {
      const code = String(msg.code || '')
        .trim()
        .toUpperCase()
      const player = msg.player
      const room = rooms.get(code)
      if (!room) {
        send(ws, { type: 'error', message: 'Room not found — check the code' })
        return
      }
      if (!player?.id) {
        send(ws, { type: 'error', message: 'Missing player' })
        return
      }
      if (
        room.phase !== 'lobby' &&
        !room.players.some((p) => p.id === player.id)
      ) {
        send(ws, { type: 'error', message: 'Game already started' })
        return
      }
      if (
        room.players.length >= 6 &&
        !room.players.some((p) => p.id === player.id)
      ) {
        send(ws, { type: 'error', message: 'Room is full (6 max)' })
        return
      }

      meta.playerId = player.id
      leaveRoom(ws)
      meta.roomCode = code

      const existing = room.players.find((p) => p.id === player.id)
      if (existing) {
        existing.name = player.name
        existing.chips = player.chips
        existing.lastSeen = Date.now()
      } else {
        room.players.push({
          ...player,
          isHost: false,
          ready: false,
          lastSeen: Date.now(),
        })
      }
      room.message = `${player.name} joined`
      broadcastRoom(code)
      return
    }

    if (msg.type === 'update') {
      const next = msg.room
      if (!next?.code) {
        send(ws, { type: 'error', message: 'Missing room' })
        return
      }
      const code = String(next.code).toUpperCase()
      const current = rooms.get(code)
      if (!current) {
        send(ws, { type: 'error', message: 'Room expired' })
        return
      }
      if (meta.roomCode !== code) {
        send(ws, { type: 'error', message: 'Not in that room' })
        return
      }
      // Accept newer (or equal) states; party games need any seat to mutate
      if ((next.updatedAt ?? 0) < (current.updatedAt ?? 0) - 2000) {
        send(ws, { type: 'room', room: current })
        return
      }
      rooms.set(code, { ...next, code, updatedAt: Date.now() })
      broadcastRoom(code)
      return
    }

    if (msg.type === 'leave') {
      leaveRoom(ws)
      send(ws, { type: 'left' })
      return
    }

    send(ws, { type: 'error', message: `Unknown type: ${msg.type}` })
  })

  ws.on('close', () => {
    leaveRoom(ws)
    clients.delete(ws)
  })

  send(ws, { type: 'hello', service: 'card-casino-mp', version: 1 })
})

httpServer.listen(PORT, () => {
  console.log(`[card-casino-mp] online relay listening on :${PORT}`)
  console.log(`[card-casino-mp] health: http://localhost:${PORT}/health`)
  console.log(`[card-casino-mp] websocket: ws://localhost:${PORT}`)
})
