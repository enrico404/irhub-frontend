import { afterEach, describe, expect, it, vi } from 'vitest'

import { lockedViewport } from './zoom'

function viewportMeta(content: string): HTMLMetaElement {
  const meta = document.createElement('meta')
  meta.name = 'viewport'
  meta.content = content
  meta.dataset.test = 'viewport'
  document.head.appendChild(meta)
  return meta
}

afterEach(() => {
  for (const element of document.head.querySelectorAll('meta[data-test]')) {
    element.remove()
  }
  delete document.documentElement.dataset.zoom
  vi.unstubAllGlobals()
  vi.resetModules()
})

describe('lockedViewport', () => {
  it('keeps the directives the layout depends on', () => {
    expect(lockedViewport('width=device-width, initial-scale=1.0, viewport-fit=cover')).toBe(
      'width=device-width, initial-scale=1.0, viewport-fit=cover, maximum-scale=1, user-scalable=no',
    )
  })

  it('drops a previous scale limit instead of stacking two of them', () => {
    expect(lockedViewport('width=device-width, maximum-scale=3, user-scalable=yes')).toBe(
      'width=device-width, maximum-scale=1, user-scalable=no',
    )
  })

  it('is idempotent', () => {
    const once = lockedViewport('width=device-width, initial-scale=1.0')
    expect(lockedViewport(once)).toBe(once)
  })

  it('tolerates empty and sloppy content', () => {
    expect(lockedViewport('')).toBe('maximum-scale=1, user-scalable=no')
    expect(lockedViewport(' width=device-width ,, ')).toBe(
      'width=device-width, maximum-scale=1, user-scalable=no',
    )
  })
})

describe('lockZoom', () => {
  async function run(standalone: boolean, iosStandalone: boolean) {
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: standalone })),
    )
    Object.defineProperty(navigator, 'standalone', { value: iosStandalone, configurable: true })
    const { lockZoom } = await import('./zoom')
    return lockZoom()
  }

  it('leaves a browser tab alone', async () => {
    const meta = viewportMeta('width=device-width, initial-scale=1.0, viewport-fit=cover')

    expect(await run(false, false)).toBe(false)
    expect(meta.content).toBe('width=device-width, initial-scale=1.0, viewport-fit=cover')
    expect(document.documentElement.dataset.zoom).toBeUndefined()
  })

  it('rewrites the viewport when the app runs installed', async () => {
    const meta = viewportMeta('width=device-width, initial-scale=1.0, viewport-fit=cover')

    expect(await run(true, false)).toBe(true)
    expect(meta.content).toContain('user-scalable=no')
    expect(meta.content).toContain('maximum-scale=1')
    expect(meta.content).toContain('viewport-fit=cover')
    expect(document.documentElement.dataset.zoom).toBe('locked')
  })

  it('treats the iOS standalone flag as installed too', async () => {
    const meta = viewportMeta('width=device-width, initial-scale=1.0')

    expect(await run(false, true)).toBe(true)
    expect(meta.content).toContain('user-scalable=no')
  })

  it('cancels the Safari pinch gesture', async () => {
    viewportMeta('width=device-width, initial-scale=1.0')
    await run(true, false)

    const gesture = new Event('gesturestart', { cancelable: true })
    document.dispatchEvent(gesture)

    expect(gesture.defaultPrevented).toBe(true)
  })

  it('still locks when the page ships no viewport meta', async () => {
    expect(await run(true, false)).toBe(true)
    expect(document.documentElement.dataset.zoom).toBe('locked')
  })
})
