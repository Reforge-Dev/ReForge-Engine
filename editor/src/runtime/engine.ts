import publishedManifest from '../../vendor/behaviors.manifest.json'
import { validateGame, version } from '../../vendor/reforge-engine.js'
import type { GameDocument } from '../document'
import type { Manifest } from '../manifest/model'
import type { Path, EngineValidator } from './validation'

export const manifest = publishedManifest as Manifest
export const engineVersion = version

// Walk the document to distinguish array indices from numeric object keys.
export function pointerPath(pointer: string, game: GameDocument): Path {
  if (!pointer || pointer === '/') return []
  let node: unknown = game
  return pointer.slice(1).split('/').map(encoded => {
    const key = encoded.replace(/~1/g, '/').replace(/~0/g, '~')
    const part = Array.isArray(node) && /^\d+$/.test(key) ? Number(key) : key
    node = node !== null && typeof node === 'object' ? (node as Record<string | number, unknown>)[part] : undefined
    return part
  })
}
export const engineValidator: EngineValidator = game => validateGame(game).errors.map(error => ({
  path: pointerPath(error.path, game), message: error.message,
}))
