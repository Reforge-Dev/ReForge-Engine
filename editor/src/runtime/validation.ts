import { isObject, type GameDocument, type Json } from '../document'
import { choices, type Behavior, type Manifest, type Param } from '../manifest/model'

export type Path = (string | number)[]
export type Issue = { path: Path; message: string }
export type EngineValidator = (game: GameDocument) => Issue[]
export const messagesAt = (issues: Issue[], path: Path) => issues.filter(issue => issue.path.length === path.length && path.every((part, i) => part === issue.path[i])).map(issue => issue.message)

export function parameterError(param: Param, value: Json | undefined, game: GameDocument): string | undefined {
  if (value === undefined || value === null || value === '') return param.required ? 'Required value.' : undefined
  switch (param.type) {
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) return 'Enter a finite number.'
      if (param.min !== undefined && value < param.min) return 'Minimum: ' + param.min
      if (param.max !== undefined && value > param.max) return 'Maximum: ' + param.max
      break
    case 'boolean': if (typeof value !== 'boolean') return 'Expected a boolean.'; break
    case 'color': if (typeof value !== 'string' || !/^#[0-9a-f]{6}$/i.test(value)) return 'Expected a hex color.'; break
    case 'string': case 'asset': if (typeof value !== 'string') return 'Expected text.'; break
    default: if (typeof value !== 'string' || !choices(param, game).includes(value)) return 'Choose an available value.'
  }
}

export function validateDocument(game: GameDocument, manifest: Manifest, engine?: EngineValidator): Issue[] {
  const issues: Issue[] = []
  const add = (path: Path, message: string) => issues.push({ path, message })
  function fields(descriptor: Behavior | undefined, value: Json, path: Path) {
    if (!isObject(value)) { add(path, 'Expected an object.'); return }
    if (!descriptor) return // fixture is incomplete; preserve unknown behaviors
    for (const p of descriptor.params) {
      const raw = value[p.name] === undefined ? p.default : value[p.name]
      const error = descriptor.name === 'table' && value.widget === 'table' && p.name === 'vars'
        ? !Array.isArray(raw) || !raw.length || raw.some(v => parameterError(p, v, game)) ? 'Choose one or more available variables.' : undefined
        : parameterError(p, raw, game)
      if (error) add([...path, p.name], error)
    }
  }
  function components(value: Json | undefined, path: Path, inherited?: Json) {
    if (value === undefined) return
    if (!isObject(value)) { add(path, 'Expected components object.'); return }
    for (const [name, own] of Object.entries(value)) {
      const base = isObject(inherited) ? inherited[name] : undefined
      const merged = isObject(base) && isObject(own) ? { ...base, ...own } : own
      fields(manifest.components.find(c => c.name === name), merged, [...path, name])
    }
  }
  for (const [name, prefab] of Object.entries(game.entityTypes)) {
    const path = ['entityTypes', name]
    if (prefab.tags !== undefined && (!Array.isArray(prefab.tags) || prefab.tags.some(tag => typeof tag !== 'string' || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tag)))) add([...path, 'tags'], 'Use nonempty kebab-case tags.')
    components(prefab.components, [...path, 'components'])
  }
  game.scenes.forEach((scene, i) => scene.entities.forEach((entity, j) => components(entity.components, ['scenes', i, 'entities', j, 'components'], game.entityTypes[entity.type]?.components)))
  function clause(value: Json, path: Path, catalog: Behavior[], key: string) {
    if (!isObject(value)) { add(path, 'Expected an object.'); return }
    if (typeof value[key] !== 'string') { add([...path, key], 'Choose a behavior.'); return }
    fields(catalog.find(b => b.name === value[key]), value, path)
  }
  if (Array.isArray(game.rules)) game.rules.forEach((rule, i) => {
    const path = ['rules', i]
    if (!isObject(rule)) { add(path, 'Expected a rule object.'); return }
    clause(rule.when, [...path, 'when'], manifest.events, 'event')
    for (const [key, catalog, discriminator] of [['if', manifest.conditions, 'cond'], ['then', manifest.actions, 'do']] as const) {
      const list = rule[key]
      if (Array.isArray(list)) list.forEach((value, j) => clause(value, [...path, key, j], catalog, discriminator))
      else if (key === 'then' || list !== undefined) add([...path, key], 'Expected an array.')
    }
  })
  if (Array.isArray(game.ui)) game.ui.forEach((widget, i) => clause(widget, ['ui', i], manifest.widgets, 'widget'))
  if (engine) {
    try { issues.push(...engine(game)) }
    catch { add([], 'Engine validator failed; local validation is still available.') }
  }
  return issues
}
