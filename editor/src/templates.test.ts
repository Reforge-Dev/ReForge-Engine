import { describe, expect, it } from 'vitest'
import { createTemplate, templateOptions } from './templates'
import { manifest, engineValidator } from './runtime/engine'
import { validateDocument } from './runtime/validation'
import { createSimulation, EMPTY_INPUT } from '../vendor/reforge-engine.js'
import { parseGame } from './document'
import { serializeGame } from './game-file'
describe('starter templates', () => {
  it.each(templateOptions)('validates and round trips $label', ({ id }) => {
    const game = createTemplate(id)
    expect(validateDocument(game, manifest, engineValidator)).toEqual([])
    expect(parseGame(serializeGame(game))).toEqual(game)
  })
  it('top-down starter is winnable using the real simulation', () => {
    const sim = createSimulation(createTemplate('topdown'))
    for (let n = 0; n < 200; n++) sim.step({ ...EMPTY_INPUT, down: ['ArrowRight'] })
    expect(sim.getState().ended).toBe('win')
  })
  it('click starter is winnable using the real simulation', () => {
    const sim = createSimulation(createTemplate('click'))
    for (const [x, y] of [[65,85], [165,125], [245,75]]) sim.step({ ...EMPTY_INPUT, clicks: [{ x, y, button: 0 }] })
    expect(sim.getState().vars.score).toBe(3)
    expect(sim.getState().ended).toBe('win')
  })
})
function luminance(hex: string) {
  const channels = hex.match(/.{2}/g)!.map(n => parseInt(n, 16) / 255).map(n => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4)
  return channels[0] * .2126 + channels[1] * .7152 + channels[2] * .0722
}
it.each([['f0ebf6','1e1c23'], ['b6aebd','1e1c23'], ['c7b3fb','332a49'], ['211730','c7b3fb'], ['ffc3d2','39232d']])('core text contrast %s on %s meets AA', (a,b) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x,y) => x-y)
  expect((light + .05) / (dark + .05)).toBeGreaterThanOrEqual(4.5)
})
