import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync, rmSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const distDir = join(root, 'dist')
const versionPattern = /^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/

function readVersion(filePath, label) {
  let parsed
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf8'))
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    throw new Error(`Cannot read ${label} (${filePath}): ${detail}`)
  }

  const version = parsed?.version
  if (typeof version !== 'string' || !versionPattern.test(version)) {
    throw new Error(`${label} version is missing or invalid: ${String(version)}`)
  }
  return version
}

const packageVersion = readVersion(join(root, 'package.json'), 'package.json')
const publicVersion = readVersion(join(root, 'public/manifest.json'), 'public/manifest.json')

const manifestPath = join(distDir, 'manifest.json')
let manifestStat
try {
  manifestStat = statSync(manifestPath)
} catch {
  throw new Error('dist/manifest.json not found. Build the extension before packing.')
}
if (!manifestStat.isFile()) {
  throw new Error('dist/manifest.json is not a file.')
}

const distVersion = readVersion(manifestPath, 'dist/manifest.json')
if (packageVersion !== publicVersion || packageVersion !== distVersion) {
  throw new Error(
    `Extension version mismatch. package.json=${packageVersion}, public/manifest.json=${publicVersion}, dist/manifest.json=${distVersion}. These three versions must be identical.`,
  )
}

const version = packageVersion
const entries = readdirSync(distDir).filter((name) => name !== '.DS_Store')
if (entries.length === 0) {
  throw new Error('dist/ is empty.')
}

const zipPath = join(root, `c2c-price-filter-v${version}.zip`)
rmSync(zipPath, { force: true })

execFileSync('zip', ['-r', '-X', zipPath, ...entries, '-x', '*.DS_Store'], {
  cwd: distDir,
  stdio: 'inherit',
})
