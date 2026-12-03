import { onBeforeUnmount, onMounted } from 'vue'

import { resumeEvents, subscribeEvents } from './events'

/** Home, devices, keys and routines realign every two and a half minutes. */
export const LIVE_INTERVAL_MS = 150_000
/** A burst of backend events becomes a single refresh. */
export const LIVE_EVENT_DEBOUNCE_MS = 800

export interface LiveOptions {
  /** Milliseconds between runs. Zero disables the timer. */
  intervalMs?: number
  /** Milliseconds that quiet a burst of events before refreshing. */
  debounceMs?: number
  /** Refresh as soon as the backend emits an event. */
  events?: boolean
  /** Skip a run while it returns false. */
  when?: () => boolean
  /** Refresh as soon as the page becomes visible again. */
  realignOnVisible?: boolean
}

export interface LiveRefresh {
  start: () => void
  stop: () => void
  refresh: () => void
}

function pageVisible(): boolean {
  return typeof document === 'undefined' || document.visibilityState !== 'hidden'
}

/**
 * Runs `task` on a timer, on backend events, and when the page comes back to
 * the foreground. Never runs two tasks at once, and never runs while hidden.
 */
export function createLiveRefresh(task: () => unknown, options: LiveOptions = {}): LiveRefresh {
  const intervalMs = options.intervalMs ?? LIVE_INTERVAL_MS
  const debounceMs = options.debounceMs ?? LIVE_EVENT_DEBOUNCE_MS
  const listenEvents = options.events ?? true
  const realignOnVisible = options.realignOnVisible ?? true

  let interval: number | null = null
  let debounce: number | null = null
  let unsubscribe: (() => void) | null = null
  let running = false
  let again = false
  let started = false

  async function run(): Promise<void> {
    if (running) {
      again = true
      return
    }
    if (!pageVisible()) return
    if (options.when && !options.when()) return
    running = true
    try {
      await task()
    } catch {
      // The screen keeps what it already shows and reports its own errors.
    } finally {
      running = false
      if (again) {
        again = false
        void run()
      }
    }
  }

  function schedule(): void {
    if (debounce !== null) window.clearTimeout(debounce)
    debounce = window.setTimeout(() => {
      debounce = null
      void run()
    }, debounceMs)
  }

  function onOnline(): void {
    void run()
  }

  function onVisibility(): void {
    if (!pageVisible()) return
    resumeEvents()
    if (realignOnVisible) void run()
  }

  function clearDebounce(): void {
    if (debounce !== null) {
      window.clearTimeout(debounce)
      debounce = null
    }
  }

  function start(): void {
    if (started) return
    started = true
    if (intervalMs > 0) {
      interval = window.setInterval(() => {
        if (pageVisible()) void run()
      }, intervalMs)
    }
    if (realignOnVisible) document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('online', onOnline)
    if (listenEvents) unsubscribe = subscribeEvents(schedule)
  }

  function stop(): void {
    if (!started) return
    started = false
    if (interval !== null) {
      window.clearInterval(interval)
      interval = null
    }
    clearDebounce()
    if (realignOnVisible) document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('online', onOnline)
    if (unsubscribe) {
      unsubscribe()
      unsubscribe = null
    }
    running = false
    again = false
  }

  function refresh(): void {
    void run()
  }

  return { start, stop, refresh }
}

/** A test run has no backend to push events, so only the timer stays on. */
const WITHOUT_PUSH = import.meta.env.MODE === 'test'

/** Keeps the current screen aligned with the database. */
export function useLiveRefresh(task: () => unknown, options: LiveOptions = {}): void {
  const live = createLiveRefresh(task, {
    ...options,
    events: WITHOUT_PUSH ? false : (options.events ?? true),
  })
  onMounted(live.start)
  onBeforeUnmount(live.stop)
}
