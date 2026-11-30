import { isObject, type GameDocument, type JsonObject } from '../document'
import { edit, type History } from '../history'
import { defaults, type Behavior, type Manifest } from '../manifest/model'

export const rulesOf = (game: GameDocument) => Array.isArray(game.rules) ? game.rules : []
export type ClauseKind = 'when' | 'if' | 'then'
export const discriminator = { when: 'event', if: 'cond', then: 'do' } as const
export const catalogFor = (manifest: Manifest, kind: ClauseKind) => manifest[{ when: 'events', if: 'conditions', then: 'actions' }[kind] as 'events' | 'conditions' | 'actions']
export function makeClause(game: GameDocument, kind: ClauseKind, behavior: Behavior): JsonObject {
  return { ...defaults(behavior, game), [discriminator[kind]]: behavior.name }
}
export function updateRules(history: History, change: (rules: ReturnType<typeof rulesOf>) => void): History {
  return edit(history, draft => {
    const game = draft as unknown as GameDocument
    if (!Array.isArray(game.rules)) game.rules = []
    change(game.rules)
  })
}
function uniqueId(rules: ReturnType<typeof rulesOf>, base: string) {
  let id = base, i = 2
  while (rules.some(r => isObject(r) && r.id === id)) id = base + '-' + i++
  return id
}
export function addRule(history: History, manifest: Manifest): History {
  const event = manifest.events.find(b => b.name === 'start') ?? manifest.events[0]
  if (!event) return history
  return updateRules(history, rules => rules.push({ id: uniqueId(rules, 'rule'), enabled: true, when: makeClause(history.game, 'when', event), if: [], then: [] }))
}
export function updateRule(history: History, index: number, change: (rule: JsonObject) => void): History {
  return updateRules(history, rules => { if (isObject(rules[index])) change(rules[index]) })
}
export function moveItem<T>(list: T[], index: number, shift: number) {
  const next = index + shift
  if (index < 0 || index >= list.length || next < 0 || next >= list.length) return
  const item = list.splice(index, 1)[0]
  list.splice(next, 0, item)
}
export function duplicateRule(history: History, index: number): History {
  const original = rulesOf(history.game)[index]
  if (!isObject(original)) return history
  return updateRules(history, rules => {
    const copy = structuredClone(original)
    copy.id = uniqueId(rules, String(copy.id ?? 'rule') + '-copy')
    rules.splice(index + 1, 0, copy)
  })
}
export function previewRule(rule: JsonObject, manifest: Manifest) {
  const describe = (value: unknown, kind: ClauseKind) => {
    if (!isObject(value)) return 'Choose a behavior'
    const name = value[discriminator[kind]]
    const behavior = catalogFor(manifest, kind).find(b => b.name === name)
    const params = Object.entries(value).filter(([key]) => key !== discriminator[kind]).map(([key, value]) => key + ': ' + String(value))
    return (behavior?.label ?? String(name ?? 'Choose a behavior')) + (params.length ? ' (' + params.join(', ') + ')' : '')
  }
  return 'WHEN ' + describe(rule.when, 'when') + (Array.isArray(rule.if) && rule.if.length ? ', IF ' + rule.if.map(v => describe(v, 'if')).join(' AND ') : '') + ', THEN ' + (Array.isArray(rule.then) && rule.then.length ? rule.then.map(v => describe(v, 'then')).join('; ') : 'nothing yet')
}
