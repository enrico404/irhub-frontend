/**
 * Puts the pinch back under control when the app runs from the home screen.
 *
 * In a browser tab the page stays zoomable on purpose: pinch is the reader's
 * fallback when the text is too small. Inside the installed app there is no
 * address bar to step back from, so a stray pinch leaves the remote stuck at a
 * scale nobody asked for.
 *
 * `user-scalable=no` alone is not enough: Chrome honours it only inside a WebAPK,
 * and iOS has ignored it since version 10. So the meta is paired with a rule in
 * the stylesheet (`html[data-zoom='locked']`) and with the gesture events Safari
 * still sends.
 */

import { installedNow } from './install'

const REPLACED = /^(maximum-scale|user-scalable)$/i

/** Rewrites the viewport meta so it drops the pinch, keeping every other directive. */
export function lockedViewport(content: string): string {
  const kept = content
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !REPLACED.test(part.split('=')[0]?.trim() ?? ''))
  return [...kept, 'maximum-scale=1', 'user-scalable=no'].join(', ')
}

/** Locks zoom when the app runs installed; returns whether it did. */
export function lockZoom(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false
  if (!installedNow()) return false

  const meta = document.head.querySelector<HTMLMetaElement>('meta[name="viewport"]')
  if (meta !== null) meta.content = lockedViewport(meta.content)
  document.documentElement.dataset.zoom = 'locked'

  const cancel = (event: Event): void => event.preventDefault()
  document.addEventListener('gesturestart', cancel)
  document.addEventListener('gesturechange', cancel)
  return true
}
