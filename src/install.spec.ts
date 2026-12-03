import { describe, expect, it, vi } from 'vitest'

import { installPlatform, installedNow, runningInstalled } from './install'

describe('install offer', () => {
  it('recognises an iPhone', () => {
    expect(installPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X)')).toBe('ios')
  })

  it('recognises an iPad that presents itself as a Mac', () => {
    expect(installPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', '', 5)).toBe('ios')
  })

  it('recognises an Android phone from the user agent or the platform hint', () => {
    expect(installPlatform('Mozilla/5.0 (Linux; Android 14; Pixel 8)')).toBe('android')
    expect(installPlatform('Mozilla/5.0', 'Android')).toBe('android')
  })

  it('recognises Windows', () => {
    expect(installPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64)')).toBe('windows')
    expect(installPlatform('Mozilla/5.0', 'Windows')).toBe('windows')
  })

  it('stays quiet on a Mac', () => {
    expect(installPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', '', 0)).toBeNull()
  })

  it('does not offer the guide again once the app is installed', () => {
    expect(runningInstalled(true, false)).toBe(true)
    expect(runningInstalled(false, true)).toBe(true)
    expect(runningInstalled(false, false)).toBe(false)
  })

  it('reads installed state from the display mode and the iOS flag', () => {
    const read = (media: boolean, ios: boolean): boolean => {
      vi.stubGlobal('matchMedia', vi.fn(() => ({ matches: media })))
      Object.defineProperty(navigator, 'standalone', { value: ios, configurable: true })
      return installedNow()
    }

    expect(read(true, false)).toBe(true)
    expect(read(false, true)).toBe(true)
    expect(read(false, false)).toBe(false)
    vi.unstubAllGlobals()
  })
})
