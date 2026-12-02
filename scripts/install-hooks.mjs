import { chmodSync, copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const source = resolve(root, 'scripts/hooks/pre-commit')
const target = resolve(root, '.git/hooks/pre-commit')

if (!existsSync(resolve(root, '.git'))) {
  console.error('No local git directory. Initialize the repository first.')
  process.exit(1)
}

mkdirSync(dirname(target), { recursive: true })
copyFileSync(source, target)
chmodSync(target, 0o755)
console.log(`Installed ${target}`)
