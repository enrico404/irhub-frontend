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
