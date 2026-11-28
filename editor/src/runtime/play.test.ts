import { describe, expect, it, vi } from 'vitest'
import sample from '../../fixtures/game.json'
import { parseGame } from '../document'
import { createPlaySession, playSnapshot } from './play'
import type { Game, GameEvent } from '../../vendor/reforge-engine.js'

const game = parseGame(JSON.stringify(sample))
describe('play adapter', () => {
  it('rewrites asset paths only in a disposable snapshot and starts from selected scene', () => {
    const input = structuredClone(game)
    input.scenes.push({ id: 'second', size: [320, 240], entities: [] })
    input.entityTypes.player.components = { sprite: { image: 'assets/ghost.png', w: 32, h: 32 } }
    input.variables = { text: 'assets/ghost.png' }
    const snapshot = playSnapshot(input, { 'assets/ghost.png': 'blob:ghost' }, 'second')
    expect(snapshot.meta.startScene).toBe('second')
    expect(snapshot.entityTypes.player.components).toEqual({ sprite: { image: 'blob:ghost', w: 32, h: 32 } })
    expect(snapshot.variables).toEqual(input.variables)
    expect(input.meta.startScene).toBe('crypt')
    expect(input.entityTypes.player.components).toEqual({ sprite: { image: 'assets/ghost.png', w: 32, h: 32 } })
  })
  it('subscribes, delegates public methods and cleans up exactly once', () => {
    const listeners = new Map<GameEvent, (payload: unknown) => void>()
    const runtime: Game = {
      start: vi.fn(), stop: vi.fn(), restart: vi.fn(), destroy: vi.fn(), setScene: vi.fn(), getState: vi.fn(),
      on: (event, cb) => { listeners.set(event, cb) },
      off: (event, cb) => { if (listeners.get(event) === cb) listeners.delete(event) },
    }
    const report = vi.fn()
    const factory = vi.fn(() => runtime)
    const session = createPlaySession(game, {}, {} as HTMLCanvasElement, { debug: true }, report, factory)
    expect(factory).toHaveBeenCalledWith(game, {}, { debug: true, assetBase: './' })
    session.game.start()
    session.game.restart()
    listeners.get('error')?.({ message: 'test' })
    expect(report).toHaveBeenCalledWith('error', { message: 'test' })
    expect(listeners.size).toBe(6)
    session.close(); session.close()
    expect(runtime.destroy).toHaveBeenCalledTimes(1)
    expect(listeners.size).toBe(0)
  })
})
