import { describe, it, expect } from 'vitest'
import fc from 'fast-check'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import fixture from '../../fixtures/behaviors.manifest.json'
import sample from '../../fixtures/game.json'
import { parseGame } from '../document'
import { createHistory, editComponent, undo, redo } from '../history'
import { Inspector } from '../panels/Inspector'
import type { Manifest } from '../manifest/model'
import { validateDocument, messagesAt } from './validation'

const manifest = fixture as Manifest
const game = parseGame(JSON.stringify(sample))
const target = { type: 'player' }
const path = ['entityTypes', 'player', 'components', 'mover', 'speed']
describe('document validation', () => {
  it('accepts the sample and merged instance overrides', () => {
    expect(validateDocument(game, manifest)).toEqual([])
  })
  it('shows errors at the corresponding field and clears on correction, undo and redo', () => {
    const invalid = editComponent(createHistory(game), target, 'mover', 'speed', -1)
    const issues = validateDocument(invalid.game, manifest)
    expect(messagesAt(issues, path)).toEqual(['Minimum: 0'])
    const html = renderToStaticMarkup(createElement(Inspector, { game: invalid.game, target, manifest, issues, update: () => {} }))
    expect(html).toContain('Minimum: 0')
    const fixed = editComponent(invalid, target, 'mover', 'speed', 10)
    expect(validateDocument(fixed.game, manifest)).toEqual([])
    expect(validateDocument(undo(fixed).game, manifest)).toEqual(issues)
    expect(validateDocument(redo(undo(fixed)).game, manifest)).toEqual([])
  })
  it('reports invalid values throughout random edit sequences', () => {
    fc.assert(fc.property(fc.array(fc.integer({ min: -1000, max: 1000 }), { maxLength: 40 }), values => {
      let history = createHistory(game)
      for (const value of values) {
        history = editComponent(history, target, 'mover', 'speed', value)
        expect(messagesAt(validateDocument(history.game, manifest), path).length).toBe(value < 0 ? 1 : 0)
      }
    }))
  })
  it('includes injected engine issues and survives validator failures', () => {
    expect(validateDocument(game, manifest, () => [{ path, message: 'Engine issue' }])).toEqual([{ path, message: 'Engine issue' }])
    expect(validateDocument(game, manifest, () => { throw Error('offline') })[0].message).toContain('failed')
  })
})
