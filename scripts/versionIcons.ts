import { createHash } from 'node:crypto'
import { existsSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

/**
 * Copies of the same icon byte for byte share a version; any pixel change makes
 * a new one. The launcher only ever sees a name it has never cached before.
 */
export function iconVersion(content: Uint8Array): string {
  return createHash('sha256').update(content).digest('hex').slice(0, 8)
}

export function versionedPath(path: string, version: string): string {
  const dot = path.lastIndexOf('.')
  return `${path.slice(0, dot)}.${version}${path.slice(dot)}`
}

export function versionedIcons(icons: [path: string, content: Uint8Array][]): Map<string, string> {
  return new Map(icons.map(([path, content]) => [path, versionedPath(path, iconVersion(content))]))
}

export function rewriteHtml(html: string, versions: Map<string, string>): string {
  let out = html
  for (const [from, to] of versions) {
    out = out.split(`"${from}"`).join(`"${to}"`)
  }
  return out
}

export function rewriteManifest(source: string, versions: Map<string, string>): string {
  const manifest = JSON.parse(source) as { icons?: { src: string }[] }
  for (const icon of manifest.icons ?? []) {
    icon.src = versions.get(icon.src) ?? icon.src
  }
  return JSON.stringify(manifest, null, 2)
}

function iconFiles(dist: string): string[] {
  const found = ['favicon.svg']
  const icons = join(dist, 'icons')
  if (existsSync(icons)) {
    for (const name of readdirSync(icons)) {
      if (/\.(png|svg)$/.test(name) && !/\.[0-9a-f]{8}\.(png|svg)$/.test(name)) {
        found.push(`icons/${name}`)
      }
    }
  }
  return found.filter((path) => existsSync(join(dist, path)))
}

/**
 * Renames the built icons to `<name>.<digest>.<ext>` and rewrites index.html
 * and the manifest to match. Runs on `dist`, after Vite has copied `public`.
 */
export function versionDist(dist: string): void {
  const files = iconFiles(dist)
  const versions = versionedIcons(
    files.map((path) => [`/${path}`, new Uint8Array(readFileSync(join(dist, path)))]),
  )

  for (const path of files) {
    const target = versions.get(`/${path}`)!
    renameSync(join(dist, path), join(dist, target.slice(1)))
  }

  const page = join(dist, 'index.html')
  writeFileSync(page, rewriteHtml(readFileSync(page, 'utf8'), versions))

  const manifest = join(dist, 'manifest.webmanifest')
  if (existsSync(manifest)) {
    writeFileSync(manifest, rewriteManifest(readFileSync(manifest, 'utf8'), versions))
  }
}
