// Extracts the SVG strings from a preview page and writes one file per proposal.
// Run with: node .iconlab/export.mjs [source.html] [outDirName]
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'
import path from 'node:path'

const here = path.dirname(fileURLToPath(import.meta.url))
const source = process.argv[2] ?? 'preview.html'
const outName = process.argv[3] ?? 'svg'

const src = fs.readFileSync(path.join(here, source), 'utf8')

const start = src.indexOf('const ICONS = [')
const end = src.indexOf('\n];', start) + 3
const ICONS = new Function(`${src.slice(start, end)}; return ICONS`)()

const out = path.join(here, outName)
fs.rmSync(out, { recursive: true, force: true })
fs.mkdirSync(out, { recursive: true })

ICONS.forEach((icon, index) => {
  const inner = icon.svg.replace(/\n\s+/g, ' ').trim()
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">${inner}</svg>\n`
  const slug = icon.name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
  const name = `${String(index + 1).padStart(2, '0')}-${slug}.svg`
  fs.writeFileSync(path.join(out, name), svg.replace(/></g, '>\n<'))
})

console.log(`scritti ${ICONS.length} SVG in ${out}`)
