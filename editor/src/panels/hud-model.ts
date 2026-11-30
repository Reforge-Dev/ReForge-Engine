import { isObject, type GameDocument, type Json, type JsonObject } from '../document'
import { edit, type History } from '../history'
import { defaults, type Behavior } from '../manifest/model'

export const variablesOf = (game: GameDocument) => isObject(game.variables) ? game.variables : {}
export const widgetsOf = (game: GameDocument) => Array.isArray(game.ui) ? game.ui : []
export function setVariable(history: History, name: string, value?: Json): History {
  if (!/^[a-zA-Z][a-zA-Z0-9]*(?:-[a-z0-9]+)*$/.test(name) || ['constructor', 'prototype', '__proto__'].includes(name)) return history
  return edit(history, draft => {
    const game = draft as unknown as GameDocument
    if (!isObject(game.variables)) game.variables = {}
    if (value === undefined) delete game.variables[name]
    else game.variables[name] = value
  })
}
export function updateWidgets(history: History, change: (widgets: Json[]) => void): History {
  return edit(history, draft => {
    const game = draft as unknown as GameDocument
    if (!Array.isArray(game.ui)) game.ui = []
    change(game.ui)
  })
}
export function makeWidget(game: GameDocument, behavior: Behavior): JsonObject {
  const fields = defaults(behavior, game)
  // v0.1.0 describes the table's list-valued variable parameter as type variable.
  if (behavior.name === 'table') fields.vars = fields.vars ? [fields.vars] : []
  return { ...fields, widget: behavior.name }
}
