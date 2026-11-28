import { describe, expect, it } from 'vitest'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import sample from '../../fixtures/game.json'
import { parseGame, isObject } from '../document'
import { createHistory, undo, redo } from '../history'
import { manifest, engineValidator } from '../runtime/engine'
import { validateDocument } from '../runtime/validation'
import { serializeGame } from '../game-file'
import { RuleEditor } from './RuleEditor'
import { addRule, makeClause, updateRule, duplicateRule, rulesOf, updateRules, moveItem, previewRule } from './rule-model'

const game = parseGame(JSON.stringify(sample))
describe('rule authoring', () => {
  it('creates a contract-shaped pickup rule and renders its manifest fields', () => {
    const h = addRule(createHistory(game), manifest)
    const pickup = updateRule(h, 0, rule => {
      rule.id = 'pickup-key'
      rule.when = { ...makeClause(game, 'when', manifest.events.find(b => b.name === 'collide')!), a: 'player', b: 'key' }
      rule.if = [{ ...makeClause(game, 'if', manifest.conditions.find(b => b.name === 'varLt')!), var: 'hp', value: 20 }]
      rule.then = [{ ...makeClause(game, 'then', manifest.actions.find(b => b.name === 'addVar')!), var: 'hp', by: 1 }, { do: 'destroy', target: 'other' }]
    })
    const issues = validateDocument(pickup.game, manifest, engineValidator)
    expect(issues).toEqual([])
    expect(parseGame(serializeGame(pickup.game))).toEqual(pickup.game)
    const rule = rulesOf(pickup.game)[0]
    if (!isObject(rule)) throw Error('missing rule')
    expect(previewRule(rule, manifest)).toContain('Two things touch')
    const html = renderToStaticMarkup(createElement(RuleEditor, { game: pickup.game, manifest, issues, update: () => {} }))
    expect(html).toContain('pickup-key')
    expect(html).toContain('WHEN')
    expect(html).toContain('THEN')
    expect(html).toContain('Ready')
    expect(undo(pickup).game).toEqual(h.game)
    expect(redo(undo(pickup)).game).toEqual(pickup.game)
  })
  it('duplicates independently, moves, disables and removes rules', () => {
    const h = addRule(createHistory(game), manifest)
    const copied = duplicateRule(h, 0)
    expect(rulesOf(copied.game)).toHaveLength(2)
    const disabled = updateRule(copied, 1, rule => { rule.enabled = false })
    const reordered = updateRules(disabled, rules => moveItem(rules, 1, -1))
    expect(rulesOf(reordered.game)[0]).toMatchObject({ id: 'rule-copy', enabled: false })
    expect(rulesOf(reordered.game)[1]).toMatchObject({ id: 'rule', enabled: true })
    expect(engineValidator(reordered.game)).toEqual([])
    expect(rulesOf(updateRules(reordered, rules => { rules.splice(0, 1) }).game)).toEqual(rulesOf(h.game))
  })
})
