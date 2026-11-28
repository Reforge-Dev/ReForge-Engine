import { describe, it, expect } from 'vitest'
import fc from 'fast-check'
import sample from '../../fixtures/game.json'
import { parseGame } from '../document'
import { createHistory, editPrefab, editComponent, undo, redo } from '../history'
import { defaultValue, choices, type ParamType } from './model'
const game = parseGame(JSON.stringify(sample))
describe('manifest defaults', () => {
  it('respects numeric bounds', () => {
    fc.assert(fc.property(fc.integer(), fc.nat(), (min, span) => {
      const max = min + span
      const value = defaultValue({ name: 'n', label: 'N', type: 'number', min, max }, game) as number
      expect(value).toBeGreaterThanOrEqual(min)
      expect(value).toBeLessThanOrEqual(max)
    }))
  })
  it('uses contextual choices', () => {
    fc.assert(fc.property(fc.constantFrom<ParamType>('entityType', 'tag', 'variable', 'scene', 'target', 'select'), type => {
      const p = { name: 'p', label: 'P', type, options: ['one'] }
      expect(choices(p, game)).toContain(defaultValue(p, game))
    }))
  })
  it('provides appropriate primitive defaults', () => {
    expect(defaultValue({ name: 'b', label: 'B', type: 'boolean' }, game)).toBe(false)
    expect(defaultValue({ name: 'c', label: 'C', type: 'color' }, game)).toMatch(/^#[0-9a-f]{6}$/)
    for (const type of ['string', 'asset'] as const) expect(defaultValue({ name: 's', label: 'S', type }, game)).toBe('')
  })
  it('keeps overrides separate and undoable', () => {
    const original = createHistory(game)
    const edited = editComponent(original, { type: 'wall', scene: 0, entity: 0 }, 'collider', 'w', 99)
    expect(edited.game.entityTypes).toEqual(game.entityTypes)
    expect(undo(edited).game).toEqual(game)
    expect(redo(undo(edited)).game).toEqual(edited.game)
    expect(editPrefab(original, 'new-ghost').game.entityTypes['new-ghost']).toEqual({ tags: [], components: {} })
  })
})
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { Inspector } from '../panels/Inspector'
import { ParamField } from './ParamField'
import { defaults, type Behavior, type Manifest } from './model'
import { serializeGame } from '../game-file'
import { editInspector, placeEntity } from '../history'
import fixture from '../../fixtures/behaviors.manifest.json'

describe('inspector acceptance', () => {
  it('renders a newly registered component without changing inspector code', () => {
    const descriptor: Behavior = { name: 'fresh-component', label: 'Fresh component', params: [{ name: 'strength', label: 'Strength', type: 'number', required: true, default: 7 }] }
    const manifest = { ...fixture, components: [...fixture.components, descriptor] } as Manifest
    const target = { type: 'player' }
    const h = editComponent(createHistory(game), target, descriptor.name, undefined, defaults(descriptor, game))
    const html = renderToStaticMarkup(createElement(Inspector, { game: h.game, target, manifest, update: () => {} }))
    expect(html).toContain('Fresh component')
    expect(html).toContain('Strength')
    expect(html).toContain('value="7"')
  })
  it.each<ParamType>(['number', 'string', 'boolean', 'select', 'color', 'entityType', 'tag', 'variable', 'scene', 'asset', 'target'])('renders %s controls', type => {
    const param = { name: 'test', label: 'Test field', type, options: ['one'] }
    const html = renderToStaticMarkup(createElement(ParamField, { param, game, value: defaultValue(param, game), onChange: () => {} }))
    expect(html).toContain('Test field')
    if (['select', 'entityType', 'tag', 'variable', 'scene', 'target'].includes(type)) expect(html).toContain('<select')
    else expect(html).toContain('<input')
  })
  it('round trips newly created prefabs and isolated overrides, including reset', () => {
    let h = editPrefab(createHistory(game), 'ghost')
    h = editInspector(h, { type: 'ghost' }, o => { o.tags = ['ghost'] })
    h = editComponent(h, { type: 'ghost' }, 'mover', undefined, { mode: 'topdown', speed: 90 })
    const index = h.game.scenes[0].entities.length
    h = placeEntity(h, 0, 'ghost', { x: 10, y: 20 })
    h = placeEntity(h, 0, 'ghost', { x: 20, y: 30 })
    const target = { type: 'ghost', scene: 0, entity: index }
    h = editComponent(h, target, 'mover', 'speed', 120)
    const reopened = parseGame(serializeGame(h.game))
    expect(reopened).toEqual(h.game)
    expect(reopened.entityTypes.ghost.components).toEqual({ mover: { mode: 'topdown', speed: 90 } })
    expect(reopened.scenes[0].entities[index].components).toEqual({ mover: { speed: 120 } })
    expect(reopened.scenes[0].entities[index + 1].components).toBeUndefined()
    const reset = editComponent(h, target, 'mover', 'speed')
    expect(reset.game.scenes[0].entities[index].components).toEqual({ mover: {} })
    expect(undo(reset).game).toEqual(h.game)
  })
})
