export type InstallPlatform = 'ios' | 'android' | 'windows'

const IOS = /iphone|ipad|ipod/i
const ANDROID = /android/i
const WINDOWS = /windows nt/i

export function installPlatform(
  userAgent: string,
  platformHint = '',
  touchPoints = 0,
): InstallPlatform | null {
  const hint = platformHint.trim().toLowerCase()
  if (hint === 'ios' || IOS.test(userAgent)) return 'ios'
  if (/macintosh/i.test(userAgent) && touchPoints > 1) return 'ios'
  if (hint === 'android' || ANDROID.test(userAgent)) return 'android'
  if (hint === 'windows' || WINDOWS.test(userAgent)) return 'windows'
  return null
}

export function runningInstalled(standaloneMedia: boolean, iosStandalone: boolean): boolean {
  return standaloneMedia || iosStandalone
}

/**
 * Reads the two signals the platform gives us, in one place.
 *
 * The install guide and the zoom lock both need the same answer, and two copies
 * of this check would eventually disagree — one of them saying the app is
 * installed while the other still offers instructions to install it.
 */
export function installedNow(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false
  const media = window.matchMedia?.('(display-mode: standalone)')?.matches ?? false
  const ios = (navigator as Navigator & { standalone?: boolean }).standalone ?? false
  return runningInstalled(media, Boolean(ios))
}
