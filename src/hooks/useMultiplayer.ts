import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  OnlineSocket,
  defaultName,
  getDefaultServerUrl,
  makePlayerId,
  saveName,
  saveServerUrl,
  type ConnState,
  type MpGameId,
  type MpPlayer,
  type MpRoom,
} from '../lib/multiplayer'

export function useMultiplayer(bankroll: number) {
  const playerId = useMemo(() => makePlayerId(), [])
  const [name, setNameState] = useState(defaultName)
  const [serverUrl, setServerUrlState] = useState(getDefaultServerUrl)
  const [room, setRoom] = useState<MpRoom | null>(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('Connecting to online relay…')
  const [conn, setConn] = useState<ConnState>('connecting')
  const socketRef = useRef<OnlineSocket | null>(null)
  const pendingJoin = useRef<string | null>(null)

  const me: MpPlayer = useMemo(
    () => ({
      id: playerId,
      name,
      chips: Math.min(bankroll, 10_000),
      ready: false,
      isHost: false,
      lastSeen: Date.now(),
    }),
    [playerId, name, bankroll],
  )

  useEffect(() => {
    const sock = new OnlineSocket(serverUrl, playerId)
    socketRef.current = sock
    sock.onRoom = (next) => {
      setRoom(next)
      setError('')
      setStatus(
        next.phase === 'lobby'
          ? `In room ${next.code} · ${next.players.length} players online`
          : `Playing ${next.game} in ${next.code}`,
      )
    }
    sock.onError = (message) => {
      setError(message)
      setStatus(message)
    }
    sock.onLeft = () => {
      setRoom(null)
      setStatus('Left room · still online')
    }
    sock.onState = (state, detail) => {
      setConn(state)
      if (state === 'online') {
        setStatus(`Online · ${detail}`)
        const code = pendingJoin.current
        if (code) {
          pendingJoin.current = null
          sock.send({ type: 'join', code, player: { ...me, name, id: playerId } })
        }
      } else if (state === 'connecting') {
        setStatus(`Connecting to ${detail}…`)
      } else if (state === 'offline') {
        setStatus(detail || 'Offline')
      } else if (state === 'error') {
        setStatus(detail || 'Connection error')
      }
    }
    sock.connect()
    return () => sock.dispose()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serverUrl, playerId])

  // Deep-link ?room=CODE
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const code = params.get('room')
    if (code) pendingJoin.current = code.trim().toUpperCase()
  }, [])

  const setName = useCallback((value: string) => {
    const clean = value.trim().slice(0, 16) || 'Player'
    saveName(clean)
    setNameState(clean)
  }, [])

  const setServerUrl = useCallback((url: string) => {
    const clean = url.trim() || 'ws://localhost:8787'
    saveServerUrl(clean)
    setServerUrlState(clean)
    setRoom(null)
  }, [])

  function host(game: MpGameId) {
    const ok = socketRef.current?.send({
      type: 'create',
      game,
      player: { ...me, isHost: true, ready: true },
    })
    if (!ok) {
      setError('Not connected to the relay server')
      setStatus('Start the multiplayer server, then retry')
    }
  }

  function join(code: string) {
    const cleaned = code.trim().toUpperCase()
    if (cleaned.length < 4) {
      setError('Enter a room code')
      return
    }
    const ok = socketRef.current?.send({
      type: 'join',
      code: cleaned,
      player: { ...me },
    })
    if (!ok) {
      pendingJoin.current = cleaned
      setError('Connecting… will join when online')
      socketRef.current?.connect()
    }
  }

  function update(mutator: (r: MpRoom) => MpRoom) {
    setRoom((current) => {
      if (!current) return current
      const next = mutator(structuredClone(current))
      next.updatedAt = Date.now()
      socketRef.current?.send({ type: 'update', room: next })
      return next
    })
  }

  function leave() {
    socketRef.current?.send({ type: 'leave' })
    setRoom(null)
    // strip room query
    const url = new URL(window.location.href)
    if (url.searchParams.has('room')) {
      url.searchParams.delete('room')
      window.history.replaceState({}, '', url.toString())
    }
  }

  function reconnect() {
    socketRef.current?.connect()
  }

  return {
    me,
    name,
    setName,
    serverUrl,
    setServerUrl,
    room,
    error,
    status,
    conn,
    host,
    join,
    update,
    leave,
    reconnect,
    playerId,
  }
}
