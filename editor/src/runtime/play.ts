import { createGame, type Game, type GameEvent } from '../../vendor/reforge-engine.js'
import type { GameDocument, Json } from '../document'
import type { Assets } from '../io/workspace'

export function playSnapshot(game: GameDocument, urls: Record<string, string>, scene?: string): GameDocument {
  function replace(value: Json): Json {
    if (typeof value === 'string' && Object.hasOwn(urls, value)) return urls[value]
    if (Array.isArray(value)) return value.map(replace)
    if (value !== null && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, replace(v)]))
    return value
  }
  // Rewrite only asset-bearing fields, not dialogue or arbitrary variables.
  const snapshot = structuredClone(game)
  const visit = (value: Json): void => {
    if (Array.isArray(value)) value.forEach(visit)
    else if (value !== null && typeof value === 'object') {
      for (const [k, v] of Object.entries(value)) {
        if ((k === 'image' || k === 'sound') && typeof v === 'string') value[k] = replace(v)
        else visit(v)
      }
    }
  }
  visit(snapshot)
  if (scene && snapshot.scenes.some(s => s.id === scene)) snapshot.meta.startScene = scene
  return snapshot
}

export function createPlaySession(game: GameDocument, assets: Assets, canvas: HTMLCanvasElement, options: { scene?: string; debug: boolean }, report: (event: GameEvent, payload: unknown) => void, factory = createGame) {
  const urls = Object.fromEntries(Object.entries(assets).map(([path, blob]) => [path, URL.createObjectURL(blob)]))
  let instance: Game
  try { instance = factory(playSnapshot(game, urls, options.scene), canvas, { debug: options.debug, assetBase: './' }) }
  catch (error) { Object.values(urls).forEach(url => URL.revokeObjectURL(url)); throw error }
  const events: GameEvent[] = ['error', 'win', 'lose', 'sceneChanged', 'text', 'sound']
  const listeners = events.map(event => {
    const cb = (payload: unknown) => report(event, payload)
    instance.on(event, cb)
    return { event, cb }
  })
  let closed = false
  return {
    game: instance,
    close() {
      if (closed) return
      closed = true
      for (const { event, cb } of listeners) instance.off(event, cb)
      instance.destroy()
      Object.values(urls).forEach(url => URL.revokeObjectURL(url))
    },
  }
}
