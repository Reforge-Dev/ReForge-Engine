import { describe, expect, it } from 'vitest'
import sample from '../../fixtures/game.json'
import { parseGame } from '../document'
import { engineValidator, engineVersion, manifest, pointerPath } from './engine'
import { validateDocument } from './validation'

const game = parseGame(JSON.stringify(sample))
describe('pinned engine integration', () => {
  it('uses the actual registry and validates the sample', () => {
    expect(engineVersion).toBe('0.1.0')
    expect(manifest.engineVersion).toBe(engineVersion)
    expect(manifest.actions.some(x => x.name === 'addVar')).toBe(true)
    expect(validateDocument(game, manifest, engineValidator)).toEqual([])
  })
  it('normalizes real engine validation paths', () => {
    const invalid = structuredClone(game)
    invalid.scenes[0].entities[0].x = Infinity
    expect(engineValidator(invalid).some(issue => JSON.stringify(issue.path) === JSON.stringify(['scenes', 0, 'entities', 0, 'x']))).toBe(true)
    expect(pointerPath('/entityTypes/a~1b~0c', game)).toEqual(['entityTypes', 'a/b~c'])
  })
})
