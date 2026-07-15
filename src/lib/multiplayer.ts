export type MpPlayer = {
  id: string
  name: string
  chips: number
  ready: boolean
  isHost: boolean
  lastSeen: number
}

export type MpGameId = 'poker' | 'blackjack' | 'roulette' | 'bingo'

export type MpRoom = {
  code: string
  hostId: string
  game: MpGameId
  phase: 'lobby' | 'playing' | 'ended'
  players: MpPlayer[]
  seed: number
  hand: number
  pot: number
  message: string
  payload: Record<string, unknown>
  updatedAt: number
}

export type ServerInbound =
  | { type: 'hello'; playerId: string }
  | { type: 'ping' }
  | { type: 'create'; player: MpPlayer; game: MpGameId }
  | { type: 'join'; code: string; player: MpPlayer }
  | { type: 'update'; room: MpRoom }
  | { type: 'leave' }

export type ServerOutbound =
  | { type: 'hello'; service: string; version: number }
  | { type: 'welcome'; playerId: string; rooms: number }
  | { type: 'room'; room: MpRoom }
  | { type: 'error'; message: string }
  | { type: 'pong'; t: number }
  | { type: 'left' }

const DEFAULT_WS =
  (typeof import.meta !== 'undefined' &&
    (import.meta as ImportMeta & { env?: { VITE_MP_SERVER_URL?: string } }).env
      ?.VITE_MP_SERVER_URL) ||
  'ws://localhost:8787'

export function getDefaultServerUrl(): string {
  try {
    const saved = localStorage.getItem('cc-mp-server')
    if (saved) return saved
  } catch {
    /* ignore */
  }
  return DEFAULT_WS
}

export function saveServerUrl(url: string) {
  localStorage.setItem('cc-mp-server', url.trim())
}

export function makePlayerId(): string {
  const existing = sessionStorage.getItem('cc-player-id')
  if (existing) return existing
  const id = `p-${Math.random().toString(36).slice(2, 10)}`
  sessionStorage.setItem('cc-player-id', id)
  return id
}

export function defaultName(): string {
  const saved = localStorage.getItem('cc-player-name')
  if (saved) return saved
  return `Player${Math.floor(100 + Math.random() * 900)}`
}

export function saveName(name: string) {
  localStorage.setItem('cc-player-name', name.slice(0, 16))
}

export function roomShareUrl(code: string): string {
  const url = new URL(window.location.href)
  url.searchParams.set('room', code.toUpperCase())
  return url.toString()
}

export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export type ConnState = 'connecting' | 'online' | 'offline' | 'error'

export class OnlineSocket {
  private ws: WebSocket | null = null
  private url: string
  private playerId: string
  private intentionalClose = false
  private reconnectTimer: number | null = null
  private pingTimer: number | null = null
  private attempts = 0

  onRoom: (room: MpRoom) => void = () => undefined
  onError: (message: string) => void = () => undefined
  onState: (state: ConnState, detail?: string) => void = () => undefined
  onLeft: () => void = () => undefined

  constructor(url: string, playerId: string) {
    this.url = url
    this.playerId = playerId
  }

  get connected() {
    return this.ws?.readyState === WebSocket.OPEN
  }

  connect() {
    this.intentionalClose = false
    this.cleanupSocket()
    this.onState('connecting', this.url)
    let ws: WebSocket
    try {
      ws = new WebSocket(this.url)
    } catch {
      this.onState('error', 'Invalid WebSocket URL')
      this.scheduleReconnect()
      return
    }
    this.ws = ws

    ws.onopen = () => {
      this.attempts = 0
      this.onState('online', this.url)
      this.send({ type: 'hello', playerId: this.playerId })
      this.pingTimer = window.setInterval(() => this.send({ type: 'ping' }), 20000)
    }

    ws.onmessage = (ev) => {
      let msg: ServerOutbound
      try {
        msg = JSON.parse(String(ev.data)) as ServerOutbound
      } catch {
        return
      }
      if (msg.type === 'room') this.onRoom(msg.room)
      if (msg.type === 'error') this.onError(msg.message)
      if (msg.type === 'left') this.onLeft()
    }

    ws.onerror = () => {
      this.onState('error', 'Connection error')
    }

    ws.onclose = () => {
      this.clearPing()
      if (this.intentionalClose) {
        this.onState('offline', 'Disconnected')
        return
      }
      this.onState('offline', 'Disconnected — reconnecting…')
      this.scheduleReconnect()
    }
  }

  private scheduleReconnect() {
    if (this.intentionalClose) return
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer)
    this.attempts += 1
    const delay = Math.min(8000, 500 * 2 ** Math.min(this.attempts, 4))
    this.reconnectTimer = window.setTimeout(() => this.connect(), delay)
  }

  private clearPing() {
    if (this.pingTimer) {
      window.clearInterval(this.pingTimer)
      this.pingTimer = null
    }
  }

  private cleanupSocket() {
    this.clearPing()
    if (this.reconnectTimer) {
      window.clearTimeout(this.reconnectTimer)
      this.reconnectTimer = null
    }
    if (this.ws) {
      this.ws.onopen = null
      this.ws.onmessage = null
      this.ws.onerror = null
      this.ws.onclose = null
      try {
        this.ws.close()
      } catch {
        /* ignore */
      }
      this.ws = null
    }
  }

  send(msg: ServerInbound) {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return false
    this.ws.send(JSON.stringify(msg))
    return true
  }

  setUrl(url: string) {
    this.url = url
    this.connect()
  }

  dispose() {
    this.intentionalClose = true
    this.cleanupSocket()
  }
}
