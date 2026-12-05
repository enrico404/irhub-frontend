import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type Handler = ((event: unknown) => void) | null

class FakeSocket {
  static opened: FakeSocket[] = []
  readonly url: string
  onopen: Handler = null
  onmessage: Handler = null
  onclose: Handler = null
  onerror: Handler = null
  closed = false

  constructor(url: string) {
    this.url = url
    FakeSocket.opened.push(this)
  }

  close(): void {
    this.closed = true
  }

  emit(event: unknown): void {
    this.onmessage?.({ data: JSON.stringify(event) })
  }

  drop(code = 1006): void {
    this.onclose?.({ code })
  }
}

async function loadEvents() {
  vi.resetModules()
  return import('./events')
}

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  localStorage.clear()
  FakeSocket.opened = []
})

beforeEach(() => {
  vi.stubGlobal('WebSocket', FakeSocket as unknown as typeof WebSocket)
})

describe('events', () => {
  it('opens one socket for every listener and forwards backend events', async () => {
    const { subscribeEvents } = await loadEvents()
    const first: unknown[] = []
    const second: unknown[] = []

    const stopFirst = subscribeEvents((event) => first.push(event))
    const stopSecond = subscribeEvents((event) => second.push(event))

    expect(FakeSocket.opened).toHaveLength(1)
    FakeSocket.opened[0]!.emit({ type: 'sensor.reading', temperature_c: 21 })
    expect(first).toEqual([{ type: 'sensor.reading', temperature_c: 21 }])
    expect(second).toEqual([{ type: 'sensor.reading', temperature_c: 21 }])

    stopFirst()
    stopSecond()
    expect(FakeSocket.opened[0]!.closed).toBe(true)
  })

  it('sends the stored token and ignores malformed payloads', async () => {
    const { subscribeEvents } = await loadEvents()
    localStorage.setItem('irhub.token', 'segreto')
    const seen: unknown[] = []

    const stop = subscribeEvents((event) => seen.push(event))
    const socket = FakeSocket.opened[0]!
    expect(socket.url).toContain('token=segreto')

    socket.onmessage?.({ data: 'not json' })
    socket.emit([1, 2, 3])
    expect(seen).toEqual([])

    stop()
  })

  it('waits longer and longer before reconnecting', async () => {
    vi.useFakeTimers()
    const { subscribeEvents } = await loadEvents()
    const stop = subscribeEvents(() => undefined)
    expect(FakeSocket.opened).toHaveLength(1)

    FakeSocket.opened[0]!.drop()
    await vi.advanceTimersByTimeAsync(999)
    expect(FakeSocket.opened).toHaveLength(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(FakeSocket.opened).toHaveLength(2)

    FakeSocket.opened[1]!.drop()
    await vi.advanceTimersByTimeAsync(2000)
    expect(FakeSocket.opened).toHaveLength(3)

    FakeSocket.opened[2]!.drop()
    await vi.advanceTimersByTimeAsync(5000)
    expect(FakeSocket.opened).toHaveLength(4)

    stop()
  })

  it('stops reconnecting when the backend rejects the token', async () => {
    vi.useFakeTimers()
    const { subscribeEvents } = await loadEvents()
    subscribeEvents(() => undefined)

    FakeSocket.opened[0]!.drop(1008)
    await vi.advanceTimersByTimeAsync(60000)
    expect(FakeSocket.opened).toHaveLength(1)
  })

  it('reconnects right away when the page comes back', async () => {
    vi.useFakeTimers()
    const { subscribeEvents, resumeEvents } = await loadEvents()

    const stop = subscribeEvents(() => undefined)
    FakeSocket.opened[0]!.drop(1008)
    await vi.advanceTimersByTimeAsync(60000)
    expect(FakeSocket.opened).toHaveLength(1)

    resumeEvents()
    expect(FakeSocket.opened).toHaveLength(2)
    stop()
  })

  it('replaces the open socket when the token changes', async () => {
    const { subscribeEvents, reconnectEvents } = await loadEvents()
    const stop = subscribeEvents(() => undefined)
    expect(FakeSocket.opened).toHaveLength(1)

    localStorage.setItem('irhub.token', 'nuova')
    reconnectEvents()

    expect(FakeSocket.opened[0]!.closed).toBe(true)
    expect(FakeSocket.opened).toHaveLength(2)
    expect(FakeSocket.opened[1]!.url).toContain('token=nuova')
    stop()
  })
})
