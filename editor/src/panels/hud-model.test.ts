import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import sample from '../../fixtures/game.json'
import { parseGame } from '../document'
import { serializeGame } from '../game-file'
import { createHistory, undo, redo } from '../history'
import { manifest, engineValidator } from '../runtime/engine'
import { validateDocument } from '../runtime/validation'
import { HudEditor } from './HudEditor'
import { makeWidget, setVariable, updateWidgets } from './hud-model'

const game = parseGame(JSON.stringify(sample))
describe('variables and HUD', () => {
  it('creates a health variable, linked bar and text and round trips', () => {
    const h = setVariable(createHistory(game), 'health', 100)
    const hud = updateWidgets(h, list => {
      list.push({ ...makeWidget(h.game, manifest.widgets.find(b => b.name === 'bar')!), var: 'health', label: 'HP', max: 100 })
      list.push({ ...makeWidget(h.game, manifest.widgets.find(b => b.name === 'text')!), text: 'Health: {health}' })
    })
    const issues = validateDocument(hud.game, manifest, engineValidator)
    expect(issues).toEqual([])
    expect(parseGame(serializeGame(hud.game))).toEqual(hud.game)
    expect(undo(hud).game).toEqual(h.game)
    expect(redo(undo(hud)).game).toEqual(hud.game)
    const html = renderToStaticMarkup(createElement(HudEditor, { game: hud.game, manifest, issues, update: () => {} }))
    expect(html).toContain('health')
    expect(html).toContain('Progress bar')
    expect(html).toContain('Health: {health}')
    expect(validateDocument(setVariable(hud, 'health').game, manifest, engineValidator).some(i => i.path.join('.') === 'ui.0.var')).toBe(true)
  })
  it('uses the engine list-valued table variable format', () => {
    const table = makeWidget(game, manifest.widgets.find(b => b.name === 'table')!)
    expect(table.vars).toEqual(['hp'])
    const h = updateWidgets(createHistory(game), list => { list.push(table) })
    expect(validateDocument(h.game, manifest, engineValidator)).toEqual([])
  })
})
