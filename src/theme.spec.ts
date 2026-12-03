import { afterEach, describe, expect, it, vi } from 'vitest'

import { THEME_COLORS, applyScheme, schemeFrom, watchScheme } from './theme'

function meta(name: string): HTMLMetaElement | null {
  return document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
}

afterEach(() => {
  for (const element of document.head.querySelectorAll('meta[data-test]')) {
    element.remove()
  }
  delete document.documentElement.dataset.scheme
  vi.unstubAllGlobals()
})

describe('theme', () => {
  it('maps the system preference to a scheme', () => {
    expect(schemeFrom(true)).toBe('dark')
    expect(schemeFrom(false)).toBe('light')
  })

  it('writes the light chrome and the iOS status bar the light page needs', () => {
    applyScheme('light')

    expect(meta('theme-color')?.content).toBe(THEME_COLORS.light)
    expect(meta('apple-mobile-web-app-status-bar-style')?.content).toBe('default')
    expect(document.documentElement.dataset.scheme).toBe('light')
  })

  it('writes the dark chrome and light status bar glyphs', () => {
    applyScheme('dark')

    expect(meta('theme-color')?.content).toBe(THEME_COLORS.dark)
    expect(meta('apple-mobile-web-app-status-bar-style')?.content).toBe('black')
    expect(document.documentElement.dataset.scheme).toBe('dark')
  })

  it('drops a media attribute that would override the value just written', () => {
    const theme = meta('theme-color')
    theme?.setAttribute('media', '(prefers-color-scheme: dark)')

    applyScheme('light')

    expect(meta('theme-color')?.getAttribute('media')).toBeNull()
    expect(meta('theme-color')?.content).toBe(THEME_COLORS.light)
  })

  it('keeps a single theme-color tag when the page ships two', () => {
    const second = document.createElement('meta')
    second.name = 'theme-color'
    second.content = '#100e0c'
    second.setAttribute('media', '(prefers-color-scheme: dark)')
    second.dataset.test = 'extra'
    document.head.appendChild(second)

    applyScheme('dark')

    const all = document.head.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')
    expect(all.length).toBe(1)
    expect(all[0]?.getAttribute('media')).toBeNull()
    expect(all[0]?.content).toBe(THEME_COLORS.dark)
  })

  it('follows a change of the system theme as it happens', () => {
    let listener: ((event: { matches: boolean }) => void) | null = null
    const query = {
      matches: false,
      addEventListener: (_name: string, next: (event: { matches: boolean }) => void) => {
        listener = next
      },
      removeEventListener: vi.fn(),
    }
    vi.stubGlobal('matchMedia', vi.fn(() => query))

    const stop = watchScheme()
    expect(meta('theme-color')?.content).toBe(THEME_COLORS.light)

    listener!({ matches: true })
    expect(meta('theme-color')?.content).toBe(THEME_COLORS.dark)

    stop()
    expect(query.removeEventListener).toHaveBeenCalled()
  })

  it('falls back to the deprecated listener on older Safari', () => {
    const remove = vi.fn()
    const query = {
      matches: true,
      addListener: vi.fn(),
      removeListener: remove,
    }
    vi.stubGlobal('matchMedia', vi.fn(() => query))

    const stop = watchScheme()
    expect(query.addListener).toHaveBeenCalled()
    expect(meta('theme-color')?.content).toBe(THEME_COLORS.dark)

    stop()
    expect(remove).toHaveBeenCalled()
  })

  it('does nothing when the environment has no matchMedia', () => {
    vi.stubGlobal('matchMedia', undefined)

    const stop = watchScheme()

    expect(() => stop()).not.toThrow()
  })
})
