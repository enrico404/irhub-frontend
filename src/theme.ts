/**
 * Keeps the browser and PWA chrome in step with the system theme.
 *
 * The stylesheet already follows `prefers-color-scheme`. Windows and Android also
 * colour the window frame and the address bar from `<meta name="theme-color">`, and
 * iOS does not honour a `media` attribute on that tag, so the value is written from
 * script whenever the system preference changes.
 */

export const THEME_COLORS = {
  light: '#f4efe6',
  dark: '#100e0c',
} as const

export type Scheme = keyof typeof THEME_COLORS

/** The status bar iOS draws over the page: dark glyphs on a light page and back. */
const STATUS_BAR: Record<Scheme, string> = {
  light: 'default',
  dark: 'black',
}

const DARK_QUERY = '(prefers-color-scheme: dark)'

export function schemeFrom(matches: boolean): Scheme {
  return matches ? 'dark' : 'light'
}

function ensureMeta(name: string): HTMLMetaElement | null {
  if (typeof document === 'undefined') return null
  const found = document.head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
  if (found !== null) return found
  const created = document.createElement('meta')
  created.name = name
  document.head.appendChild(created)
  return created
}

/**
 * One authoritative tag per name.
 *
 * The static HTML ships two theme-color tags so the first paint is right without
 * JavaScript. Two tags would then fight over `media`, so script keeps only one and
 * writes its value directly.
 */
function collapse(name: string): HTMLMetaElement | null {
  if (typeof document === 'undefined') return null
  const all = document.head.querySelectorAll<HTMLMetaElement>(`meta[name="${name}"]`)
  const first = all.item(0)
  for (let index = 1; index < all.length; index += 1) {
    all.item(index).remove()
  }
  const meta = first ?? ensureMeta(name)
  meta?.removeAttribute('media')
  return meta
}

/** Apply a scheme to the chrome the stylesheet cannot reach. */
export function applyScheme(scheme: Scheme): void {
  const theme = collapse('theme-color')
  if (theme !== null) theme.content = THEME_COLORS[scheme]
  const status = collapse('apple-mobile-web-app-status-bar-style')
  if (status !== null) status.content = STATUS_BAR[scheme]
  if (typeof document !== 'undefined') {
    document.documentElement.dataset.scheme = scheme
  }
}

/** Follow the system theme; returns the function that stops following it. */
export function watchScheme(): () => void {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {}
  const query = window.matchMedia(DARK_QUERY)
  applyScheme(schemeFrom(query.matches))
  // The event carries the new value; query.matches is not guaranteed to be updated yet.
  const sync = (event: { matches: boolean }): void => applyScheme(schemeFrom(event.matches))
  // Safari before 14 only has the deprecated listener API.
  if (typeof query.addEventListener === 'function') {
    query.addEventListener('change', sync)
    return () => query.removeEventListener('change', sync)
  }
  query.addListener(sync)
  return () => query.removeListener(sync)
}
