import { useState } from 'react'
import { isObject, type GameDocument, type JsonObject } from '../document'
import { editComponent, editInspector, type History } from '../history'
import type { InspectorTarget } from '../inspector-target'
import { defaults, type Manifest } from '../manifest/model'
import { ParamField } from '../manifest/ParamField'
import { messagesAt, type Issue, type Path } from '../runtime/validation'

export function Inspector({ game, target, manifest, update, issues = [] }: { game: GameDocument; target: InspectorTarget; manifest: Manifest; issues?: Issue[]; update: (command: (history: History) => History) => void }) {
  const [add, setAdd] = useState('')
  const prefab = game.entityTypes[target.type]
  const instance = target.scene === undefined ? undefined : game.scenes[target.scene]?.entities[target.entity ?? -1]
  const path: Path = instance ? ['scenes', target.scene!, 'entities', target.entity!] : ['entityTypes', target.type]
  const object = instance ?? prefab
  if (!object || !prefab) return null
  const base = isObject(prefab.components) ? prefab.components : {}
  const own = isObject(object.components) ? object.components : {}
  const components = instance ? { ...base, ...own } : own
  return <section className="inspector">
    <h3>{instance ? 'Instance overrides' : 'Prefab defaults'}: {target.type}</h3>
    <div className="add-component"><select aria-label="Component to add" value={add} onChange={e => setAdd(e.target.value)}><option value="">Add component...</option>{manifest.components.filter(c => !Object.hasOwn(components, c.name)).map(c => <option key={c.name} value={c.name}>{c.label}</option>)}</select>
    <button disabled={!add || Object.hasOwn(components, add)} onClick={() => { const descriptor = manifest.components.find(c => c.name === add); if (descriptor) update(h => editComponent(h, target, add, undefined, defaults(descriptor, game))); setAdd('') }}>Add component</button></div>
    {!instance && <label>Tags (comma separated)<input value={Array.isArray(prefab.tags) ? prefab.tags.join(',') : ''} onChange={e => update(h => editInspector(h, target, o => { o.tags = e.target.value.split(',') }))} /></label>}
    {messagesAt(issues, [...path, 'tags']).map(message => <p className="field-error" key={message}>{message}</p>)}
    {Object.keys(components).map(name => {
      const descriptor = manifest.components.find(c => c.name === name)
      const inherited = isObject(base[name]) ? base[name] : {}
      const fields: JsonObject = isObject(own[name]) ? own[name] : {}
      return <fieldset key={name}><legend>{descriptor?.label ?? name}</legend>
        {descriptor?.params.map(param => <div key={param.name}>
          <ParamField param={param} game={game} value={fields[param.name] ?? inherited[param.name]} errors={messagesAt(issues, [...path, 'components', name, param.name])} onChange={value => update(h => editComponent(h, target, name, param.name, value))}/>
          {instance && Object.hasOwn(fields, param.name) && <button onClick={() => update(h => editComponent(h, target, name, param.name))}>Reset override</button>}
        </div>) ?? <p>Unrecognized component preserved.</p>}
        {Object.hasOwn(own, name) && <button onClick={() => update(h => editComponent(h, target, name))}>{instance ? 'Reset component' : 'Remove component'}</button>}
      </fieldset>
    })}

  </section>
}
