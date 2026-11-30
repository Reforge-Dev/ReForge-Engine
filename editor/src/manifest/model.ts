import type { GameDocument, Json } from '../document'
import { isObject } from '../document'

export type ParamType = 'number' | 'string' | 'boolean' | 'select' | 'color' | 'entityType' | 'tag' | 'variable' | 'scene' | 'asset' | 'target'
export type Param = { name: string; label: string; type: ParamType; required?: boolean; default?: Json; min?: number; max?: number; options?: string[]; help?: string }
export type Behavior = { name: string; label: string; params: Param[] }
export type Manifest = { engineVersion: string; components: Behavior[]; events: Behavior[]; conditions: Behavior[]; actions: Behavior[]; widgets: Behavior[] }
export function choices(param: Param, game: GameDocument): string[] {
  const types = Object.keys(game.entityTypes)
  const tags = [...new Set(Object.values(game.entityTypes).flatMap(type => Array.isArray(type.tags) ? type.tags.filter((v): v is string => typeof v === 'string') : []))]
  switch (param.type) {
    case 'entityType': return types
    case 'tag': return tags
    case 'variable': return Object.keys(isObject(game.variables) ? game.variables : {})
    case 'scene': return game.scenes.map(scene => scene.id)
    case 'target': return [...new Set(['self', 'other', ...(param.options ?? []), ...tags.map(tag => 'tag:' + tag), ...types])]
    default: return param.options ?? []
  }
}
export function defaultValue(param: Param, game: GameDocument): Json {
  if (param.default !== undefined) return param.default
  switch (param.type) {
    case 'number': return Math.min(param.max ?? Infinity, Math.max(param.min ?? -Infinity, 0))
    case 'boolean': return false
    case 'color': return '#ffffff'
    case 'string': case 'asset': return ''
    default: return choices(param, game)[0] ?? ''
  }
}
export function defaults(behavior: Behavior, game: GameDocument) {
  return Object.fromEntries(behavior.params.filter(p => p.required || p.default !== undefined).map(p => [p.name, defaultValue(p, game)]))
}
