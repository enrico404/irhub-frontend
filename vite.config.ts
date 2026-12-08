import { readFileSync } from 'node:fs'

import vue from '@vitejs/plugin-vue'
import { defineConfig, type Plugin } from 'vitest/config'

import { versionDist } from './scripts/versionIcons.ts'

function appVersion(): Plugin {
  const version = (
    JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string }
  ).version
  return {
    name: 'irhub-app-version',
    transformIndexHtml(html) {
      return html.replaceAll('%APP_VERSION%', version)
    },
    generateBundle() {
      this.emitFile({
        type: 'asset',
        fileName: 'version.json',
        source: `${JSON.stringify({ version })}\n`,
      })
    },
  }
}

/**
 * Runs after Vite has copied `public/` into `dist/`. Renaming the icons there
 * gives every new icon a URL no browser or launcher has cached, which is the
 * only way a home screen shortcut ever picks up a redraw.
 */
function versionedIcons(): Plugin {
  let root = ''
  return {
    name: 'irhub-versioned-icons',
    apply: 'build',
    configResolved(config) {
      root = config.root
    },
    closeBundle() {
      versionDist(`${root}/dist`)
    },
  }
}

export default defineConfig({
  plugins: [vue(), appVersion(), versionedIcons()],
  server: {
    host: '0.0.0.0',
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8000',
        ws: true,
      },
    },
  },
  test: {
    environment: 'jsdom',
  },
})
