import { readToken } from './api'

export type LiveEvent = Record<string, unknown>
export type LiveListener = (event: LiveEvent) => void

/** Backoff, in milliseconds, between reconnection attempts. */
export const RETRY_DELAYS_MS = [1000, 2000, 5000, 10000, 30000] as const

const listeners = new Set<LiveListener>()

let socket: WebSocket | null = null
let retryTimer: number | null = null
let attempts = 0
let denied = false

function endpoint(): string {
  const scheme = typeof location !== 'undefined' && location.protocol === 'https:' ? 'wss' : 'ws'
  const host = typeof location !== 'undefined' ? location.host : ''
  const token = readToken()
  const query = token ? `?token=${encodeURIComponent(token)}` : ''
  return `${scheme}://${host}/api/ws${query}`
}

function dispatch(event: LiveEvent): void {
  for (const listener of [...listeners]) {
    try {
      listener(event)
    } catch {
      // One screen must not silence the others.
    }
  }
}

function retry(): void {
  if (denied || retryTimer !== null || listeners.size === 0) return
  const delay = RETRY_DELAYS_MS[Math.min(attempts, RETRY_DELAYS_MS.length - 1)]!
  attempts += 1
  retryTimer = window.setTimeout(() => {
    retryTimer = null
    connect()
  }, delay)
}

function connect(): void {
  if (denied || socket || listeners.size === 0) return
  if (typeof WebSocket === 'undefined') return
  let next: WebSocket
  try {
    next = new WebSocket(endpoint())
  } catch {
    retry()
    return
  }
  socket = next
  next.onopen = () => {
    attempts = 0
  }
  next.onmessage = (message: MessageEvent) => {
    if (typeof message.data !== 'string') return
    let parsed: unknown
    try {
      parsed = JSON.parse(message.data)
    } catch {
      return
    }
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      dispatch(parsed as LiveEvent)
    }
  }
  next.onclose = (event: CloseEvent) => {
    if (socket === next) socket = null
    if (event.code === 1008) {
      // The token is wrong: retrying would only hammer the backend.
      denied = true
      return
    }
    retry()
  }
}

function disconnect(): void {
  if (retryTimer !== null) {
    window.clearTimeout(retryTimer)
    retryTimer = null
  }
  attempts = 0
  const current = socket
  socket = null
  if (current === null) return
  current.onopen = null
  current.onmessage = null
  current.onclose = null
  current.onerror = null
  try {
    current.close()
  } catch {
    // Already closed.
  }
}

/** Listen to backend events; returns the function that stops listening. */
export function subscribeEvents(listener: LiveListener): () => void {
  listeners.add(listener)
  if (!socket && retryTimer === null) {
    denied = false
    attempts = 0
    connect()
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) disconnect()
  }
}

/** Retry after the token was rejected, or after the device slept. */
export function resumeEvents(): void {
  if (listeners.size === 0) return
  denied = false
  attempts = 0
  if (socket || retryTimer !== null) {
    if (retryTimer !== null) {
      window.clearTimeout(retryTimer)
      retryTimer = null
    }
    if (socket) return
  }
  connect()
}

/** Drop the open socket so the next one carries the token just saved. */
export function reconnectEvents(): void {
  if (listeners.size === 0) return
  disconnect()
  denied = false
  attempts = 0
  connect()
}
