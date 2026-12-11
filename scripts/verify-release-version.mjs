import { readFileSync } from 'node:fs'

function readVersion(filePath) {
  let parsed
  try {
    parsed = JSON.parse(readFileSync(filePath, 'utf8'))
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error)
    console.error(`Cannot read ${filePath}: ${detail}`)
    process.exit(1)
  }

  const version = parsed?.version
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+(?:[-+][\w.-]+)?$/.test(version)) {
    console.error(`${filePath} version is missing or invalid: ${String(version)}`)
    process.exit(1)
  }
  return version
}

const packageVersion = readVersion('package.json')
const manifestVersion = readVersion('public/manifest.json')

if (packageVersion !== manifestVersion) {
  console.error(
    `Version mismatch: package.json=${packageVersion}, public/manifest.json=${manifestVersion}`,
  )
  process.exit(1)
}

if (process.env.GITHUB_REF_TYPE === 'tag') {
  const expected = `v${packageVersion}`
  if (process.env.GITHUB_REF_NAME !== expected) {
    console.error(`Tag ${process.env.GITHUB_REF_NAME} must equal ${expected}`)
    process.exit(1)
  }
}

console.log(`Versions match: ${packageVersion}`)
