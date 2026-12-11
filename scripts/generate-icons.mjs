import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const outputDir = resolve(fileURLToPath(new URL('.', import.meta.url)), '../public/icons')

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) {
      const mask = -(crc & 1)
      crc = (crc >>> 1) ^ (0xedb88320 & mask)
    }
  }
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length, 0)
  const typeBuffer = Buffer.from(type)
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0)
  return Buffer.concat([length, typeBuffer, data, crc])
}

function createPng(size) {
  const header = Buffer.alloc(13)
  header.writeUInt32BE(size, 0)
  header.writeUInt32BE(size, 4)
  header[8] = 8
  header[9] = 2
  const raw = Buffer.alloc((size * 3 + 1) * size)
  const radius = size * 0.34
  for (let y = 0; y < size; y += 1) {
    const rowStart = y * (size * 3 + 1)
    raw[rowStart] = 0
    for (let x = 0; x < size; x += 1) {
      const offset = rowStart + 1 + x * 3
      const dx = x + 0.5 - size / 2
      const dy = y + 0.5 - size / 2
      const insideMark = Math.hypot(dx, dy) <= radius
      raw[offset] = insideMark ? 255 : 15
      raw[offset + 1] = insideMark ? 255 : 118
      raw[offset + 2] = insideMark ? 255 : 110
    }
  }
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  return Buffer.concat([
    signature,
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

mkdirSync(outputDir, { recursive: true })
for (const size of [16, 48, 128]) {
  const filePath = resolve(outputDir, `icon${size}.png`)
  writeFileSync(filePath, createPng(size))
}
