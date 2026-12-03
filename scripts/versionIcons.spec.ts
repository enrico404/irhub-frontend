import { mkdtempSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { describe, expect, it } from 'vitest'

import {
  iconVersion,
  rewriteHtml,
  rewriteManifest,
  versionDist,
  versionedIcons,
  versionedPath,
} from './versionIcons.ts'

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text)

const PAGE = [
  '<link rel="icon" type="image/svg+xml" href="/favicon.svg" />',
  '<link rel="manifest" href="/manifest.webmanifest" />',
  '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png" />',
].join('\n')

const MANIFEST = JSON.stringify(
  {
    id: '/',
    name: 'IRHub',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    ],
  },
  null,
  2,
)

function builtDist(overrides: Record<string, string> = {}): string {
  const dist = mkdtempSync(join(tmpdir(), 'irhub-dist-'))
  mkdirSync(join(dist, 'icons'))
  const files: Record<string, string> = {
    'index.html': PAGE,
    'manifest.webmanifest': MANIFEST,
    'favicon.svg': 'mark',
    'icons/apple-touch-icon.png': 'touch',
    'icons/icon-192.png': 'small',
    'icons/icon-512.png': 'big',
    ...overrides,
  }
  for (const [path, content] of Object.entries(files)) {
    writeFileSync(join(dist, path), content)
  }
  return dist
}

describe('icon versioning', () => {
  it('names a file after a short digest of its bytes', () => {
    expect(iconVersion(bytes('icon a'))).toMatch(/^[0-9a-f]{8}$/)
    expect(iconVersion(bytes('icon a'))).toBe(iconVersion(bytes('icon a')))
    expect(iconVersion(bytes('icon a'))).not.toBe(iconVersion(bytes('icon b')))
  })

  it('weaves the digest into the name, keeping the folder and the extension', () => {
    expect(versionedPath('/icons/icon-192.png', '0123abcd')).toBe('/icons/icon-192.0123abcd.png')
    expect(versionedPath('/favicon.svg', '0123abcd')).toBe('/favicon.0123abcd.svg')
  })

  it('maps every icon it is given, and only those', () => {
    const versions = versionedIcons([
      ['/favicon.svg', bytes('mark')],
      ['/icons/icon-192.png', bytes('small')],
    ])

    expect([...versions.keys()]).toEqual(['/favicon.svg', '/icons/icon-192.png'])
    expect(versions.get('/favicon.svg')).toBe(
      versionedPath('/favicon.svg', iconVersion(bytes('mark'))),
    )
    expect(versions.has('/icons/icon-512.png')).toBe(false)
  })

  it('rewrites the icon links of the page and leaves the rest alone', () => {
    const versions = versionedIcons([['/icons/apple-touch-icon.png', bytes('touch')]])

    const out = rewriteHtml(PAGE, versions)

    expect(out).toContain(
      `href="${versionedPath('/icons/apple-touch-icon.png', iconVersion(bytes('touch')))}"`,
    )
    expect(out).toContain('href="/favicon.svg"')
    expect(out).toContain('href="/manifest.webmanifest"')
  })

  it('rewrites the manifest icons and keeps the rest of the manifest', () => {
    const versions = versionedIcons([['/icons/icon-512.png', bytes('big')]])

    const out = JSON.parse(rewriteManifest(MANIFEST, versions))

    expect(out.id).toBe('/')
    expect(out.name).toBe('IRHub')
    expect(out.icons[0]).toEqual({
      src: '/icons/icon-192.png',
      sizes: '192x192',
      type: 'image/png',
      purpose: 'any',
    })
    expect(out.icons[1]).toEqual({
      src: versionedPath('/icons/icon-512.png', iconVersion(bytes('big'))),
      sizes: '512x512',
      type: 'image/png',
      purpose: 'any',
    })
  })

  it('renames the built icons and points page and manifest at the new names', () => {
    const dist = builtDist()

    versionDist(dist)

    const names = readdirSync(join(dist, 'icons')).sort()
    const mark = versionedPath('/favicon.svg', iconVersion(bytes('mark')))
    const touch = versionedPath('/icons/apple-touch-icon.png', iconVersion(bytes('touch')))
    const small = versionedPath('/icons/icon-192.png', iconVersion(bytes('small')))
    const big = versionedPath('/icons/icon-512.png', iconVersion(bytes('big')))

    const expected = [touch, small, big].map((path) => path.slice('/icons/'.length)).sort()
    expect(names).toEqual(expected)
    expect(readFileSync(join(dist, mark.slice(1)), 'utf8')).toBe('mark')
    expect(readFileSync(join(dist, 'index.html'), 'utf8')).toContain(`href="${touch}"`)
    const manifest = JSON.parse(readFileSync(join(dist, 'manifest.webmanifest'), 'utf8'))
    expect(manifest.icons.map((icon: { src: string }) => icon.src)).toEqual([small, big])
  })

  it('leaves a dist it already touched alone, so a second pass cannot double the digest', () => {
    const dist = builtDist()

    versionDist(dist)
    const once = readFileSync(join(dist, 'index.html'), 'utf8')
    const names = readdirSync(join(dist, 'icons')).sort()
    versionDist(dist)

    expect(readFileSync(join(dist, 'index.html'), 'utf8')).toBe(once)
    expect(readdirSync(join(dist, 'icons')).sort()).toEqual(names)
  })

  it('gives a redrawn icon a name no launcher has seen', () => {
    const before = builtDist()
    const after = builtDist({ 'icons/icon-192.png': 'ridisegnata' })

    versionDist(before)
    versionDist(after)

    const nameIn = (dist: string): string =>
      JSON.parse(readFileSync(join(dist, 'manifest.webmanifest'), 'utf8')).icons[0].src

    expect(nameIn(after)).not.toBe(nameIn(before))
  })
})
