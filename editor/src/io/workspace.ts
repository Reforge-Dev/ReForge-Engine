import { parseGame, type GameDocument } from '../document'
import { serializeGame } from '../game-file'
export type Assets = Record<string, Blob>
export type Workspace = { game: GameDocument; assets: Assets }
export function assetPath(name: string) {
  const clean = name.replace(/[^a-zA-Z0-9._-]/g, '-')
  if (!clean || clean === '.' || clean === '..') throw Error('Invalid asset name')
  return 'assets/' + clean
}
export function importAssets(current: Assets, files: Iterable<File>): Assets {
  const next = { ...current }
  for (const file of files) {
    const path = assetPath(file.name)
    if (Object.hasOwn(next, path)) throw Error('Asset already exists: ' + path)
    next[path] = file
  }
  return next
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()
function crc32(bytes: Uint8Array) {
  let crc = -1
  for (const byte of bytes) {
    crc ^= byte
    for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (-(crc & 1) & 0xedb88320)
  }
  return (crc ^ -1) >>> 0
}
function header(size: number) { const bytes = new Uint8Array(size); return { bytes, view: new DataView(bytes.buffer) } }
// Stored ZIP entries, UTF-8 filenames, CRC32, central directory. No dependency required.
export async function exportZip(workspace: Workspace): Promise<Blob> {
  const entries = { 'game.json': new Blob([serializeGame(workspace.game)]), ...workspace.assets }
  const local: BlobPart[] = [], central: BlobPart[] = []
  let offset = 0, directorySize = 0
  for (const [name, blob] of Object.entries(entries)) {
    if (name !== 'game.json' && !/^assets\/[a-zA-Z0-9._-]+$/.test(name)) throw Error('Invalid asset path')
    const filename = encoder.encode(name), data = new Uint8Array(await blob.arrayBuffer()), crc = crc32(data)
    const l = header(30), c = header(46)
    l.view.setUint32(0, 0x04034b50, true); l.view.setUint16(4, 20, true); l.view.setUint16(6, 0x800, true)
    l.view.setUint32(14, crc, true); l.view.setUint32(18, data.length, true); l.view.setUint32(22, data.length, true); l.view.setUint16(26, filename.length, true)
    c.view.setUint32(0, 0x02014b50, true); c.view.setUint16(4, 20, true); c.view.setUint16(6, 20, true); c.view.setUint16(8, 0x800, true)
    c.view.setUint32(16, crc, true); c.view.setUint32(20, data.length, true); c.view.setUint32(24, data.length, true); c.view.setUint16(28, filename.length, true); c.view.setUint32(42, offset, true)
    local.push(l.bytes, filename, data); central.push(c.bytes, filename)
    offset += 30 + filename.length + data.length; directorySize += 46 + filename.length
  }
  const end = header(22), count = Object.keys(entries).length
  end.view.setUint32(0, 0x06054b50, true); end.view.setUint16(8, count, true); end.view.setUint16(10, count, true); end.view.setUint32(12, directorySize, true); end.view.setUint32(16, offset, true)
  return new Blob([...local, ...central, end.bytes], { type: 'application/zip' })
}
export async function openZip(blob: Blob): Promise<Workspace> {
  const bytes = new Uint8Array(await blob.arrayBuffer()), view = new DataView(bytes.buffer)
  const assets: Assets = {}
  let game: GameDocument | undefined, offset = 0
  while (offset + 30 <= bytes.length && view.getUint32(offset, true) === 0x04034b50) {
    const flags = view.getUint16(offset + 6, true), method = view.getUint16(offset + 8, true)
    if (method !== 0 || flags & 9) throw Error('Only uncompressed ReForge ZIP exports are supported.')
    const size = view.getUint32(offset + 18, true), length = view.getUint16(offset + 26, true), extra = view.getUint16(offset + 28, true)
    const start = offset + 30 + length + extra, end = start + size
    if (end > bytes.length) throw Error('Truncated archive')
    const name = decoder.decode(bytes.subarray(offset + 30, offset + 30 + length)), data = bytes.slice(start, end)
    if (crc32(data) !== view.getUint32(offset + 14, true)) throw Error('Corrupt archive entry')
    if (name === 'game.json') { if (game) throw Error('Duplicate game'); game = parseGame(decoder.decode(data)) }
    else if (/^assets\/[a-zA-Z0-9._-]+$/.test(name) && !Object.hasOwn(assets, name)) assets[name] = new Blob([data])
    else throw Error('Unexpected archive entry: ' + name)
    offset = end
  }
  if (!game) throw Error('Archive missing game.json')
  return { game, assets }
}
export function downloadBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob), link = document.createElement('a')
  link.href = url; link.download = name; link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
