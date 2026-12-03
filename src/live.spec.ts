import { afterEach, describe, expect, it, vi } from 'vitest'

import { createLiveRefresh, LIVE_INTERVAL_MS } from './live'

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('createLiveRefresh', () => {
  it('refreshes every two and a half minutes', async () => {
    vi.useFakeTimers()
    const task = vi.fn()
    const live = createLiveRefresh(task, { events: false, realignOnVisible: false })
    live.start()

    expect(LIVE_INTERVAL_MS).toBe(150_000)
    await vi.advanceTimersByTimeAsync(149_999)
    expect(task).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(task).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(150_000)
    expect(task).toHaveBeenCalledTimes(2)

    live.stop()
    await vi.advanceTimersByTimeAsync(600_000)
    expect(task).toHaveBeenCalledTimes(2)
  })

  it('does not refresh while the page is hidden, and catches up on return', async () => {
    vi.useFakeTimers()
    const task = vi.fn()
    let hidden = true
    vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => (hidden ? 'hidden' : 'visible'))

    const live = createLiveRefresh(task, { events: false })
    live.start()

    await vi.advanceTimersByTimeAsync(600_000)
    expect(task).not.toHaveBeenCalled()

    hidden = false
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(0)
    expect(task).toHaveBeenCalledTimes(1)

    live.stop()
    hidden = true
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.advanceTimersByTimeAsync(0)
    expect(task).toHaveBeenCalledTimes(1)
  })

  it('never runs two refreshes at once', async () => {
    vi.useFakeTimers()
    let release: () => void = () => undefined
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const task = vi.fn(() => gate)
    const live = createLiveRefresh(task, { events: false, realignOnVisible: false, intervalMs: 1000 })
    live.start()

    await vi.advanceTimersByTimeAsync(1000)
    await vi.advanceTimersByTimeAsync(3000)
    expect(task).toHaveBeenCalledTimes(1)

    release()
    await vi.advanceTimersByTimeAsync(0)
    // The missed ticks collapse into a single follow-up run.
    expect(task).toHaveBeenCalledTimes(2)

    live.stop()
  })

  it('skips a run while the screen is busy', async () => {
    vi.useFakeTimers()
    const task = vi.fn()
    let busy = true
    const live = createLiveRefresh(task, {
      events: false,
      realignOnVisible: false,
      intervalMs: 1000,
      when: () => !busy,
    })
    live.start()

    await vi.advanceTimersByTimeAsync(3000)
    expect(task).not.toHaveBeenCalled()

    busy = false
    await vi.advanceTimersByTimeAsync(1000)
    expect(task).toHaveBeenCalledTimes(1)

    live.stop()
  })

  it('turns a burst of backend events into one refresh', async () => {
    vi.useFakeTimers()
    const task = vi.fn()
    const listener: { current: ((event: unknown) => void) | null } = { current: null }
    vi.doMock('./events', () => ({
      subscribeEvents: (next: (event: unknown) => void) => {
        listener.current = next
        return () => {
          listener.current = null
        }
      },
      resumeEvents: () => undefined,
    }))
    vi.resetModules()
    const { createLiveRefresh: create } = await import('./live')

    const live = create(task, { realignOnVisible: false })
    live.start()

    for (let index = 0; index < 5; index += 1) {
      listener.current?.({ type: 'send.ok' })
      await vi.advanceTimersByTimeAsync(100)
    }
    expect(task).not.toHaveBeenCalled()

    await vi.advanceTimersByTimeAsync(800)
    expect(task).toHaveBeenCalledTimes(1)

    live.stop()
    expect(listener.current).toBeNull()
    vi.doUnmock('./events')
  })

  it('realigns as soon as the network comes back', async () => {
    vi.useFakeTimers()
    const task = vi.fn()
    const live = createLiveRefresh(task, { events: false, realignOnVisible: false })
    live.start()

    window.dispatchEvent(new Event('online'))
    await vi.advanceTimersByTimeAsync(0)
    expect(task).toHaveBeenCalledTimes(1)

    live.stop()
  })
})
