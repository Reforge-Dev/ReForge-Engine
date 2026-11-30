import { useState } from 'react'
import { isObject, type GameDocument, type Json } from '../document'
import type { History } from '../history'
import type { Manifest } from '../manifest/model'
import type { Issue } from '../runtime/validation'
import { BehaviorFields } from './BehaviorFields'
import { makeWidget, setVariable, updateWidgets, variablesOf, widgetsOf } from './hud-model'
import { moveItem } from './rule-model'

function VariableValue({ value, onChange }: { value: Json; onChange: (v: Json) => void }) {
  const kind = value === null ? 'null' : typeof value === 'object' ? 'json' : typeof value
  const [error, setError] = useState('')
  return <div className="variable-value">
    <select aria-label="Variable type" value={kind} onChange={event => { setError(''); const next = event.target.value; onChange(next === 'number' ? 0 : next === 'boolean' ? false : next === 'null' ? null : next === 'json' ? [] : '') }}>
      {['number', 'string', 'boolean', 'null', 'json'].map(type => <option key={type}>{type}</option>)}
    </select>
    {kind === 'boolean' ? <input aria-label="Variable value" type="checkbox" checked={value === true} onChange={e => onChange(e.target.checked)}/>
      : kind === 'number' ? <input aria-label="Variable value" type="number" step="any" value={Number(value)} onChange={e => { if (Number.isFinite(e.target.valueAsNumber)) onChange(e.target.valueAsNumber) }}/>
      : kind === 'string' ? <input aria-label="Variable value" value={String(value)} onChange={e => onChange(e.target.value)}/>
      : kind === 'json' ? <textarea aria-label="Variable JSON" key={JSON.stringify(value)} defaultValue={JSON.stringify(value)} onBlur={e => { try { onChange(JSON.parse(e.target.value)); setError('') } catch { setError('Invalid JSON') } }}/>: null}
    {error && <span className="field-error">{error}</span>}
  </div>
}
export function HudEditor({ game, manifest, issues, update }: { game: GameDocument; manifest: Manifest; issues: Issue[]; update: (command: (history: History) => History) => void }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [widgetType, setWidgetType] = useState('')
  const variables = variablesOf(game)
  const widgets = widgetsOf(game)
  return <div className="hud-editor">
    <section className="panel" aria-label="Variables">
      <h2>Variables</h2><p className="muted">Initial values shared by rules and widgets.</p>
      <form className="rule-toolbar" onSubmit={e => {
        e.preventDefault()
        if (!/^[a-zA-Z][a-zA-Z0-9]*(?:-[a-z0-9]+)*$/.test(name) || ['constructor', 'prototype', '__proto__'].includes(name) || Object.hasOwn(variables, name)) { setError('Enter a unique variable name.'); return }
        update(h => setVariable(h, name, 0)); setName(''); setError('')
      }}>
        <input aria-label="New variable name" placeholder="health" value={name} onChange={e => setName(e.target.value)}/><button>Add variable</button>
      </form>
      {error && <p className="field-error" role="alert">{error}</p>}
      {Object.entries(variables).map(([key, value]) => <div className="variable-row" key={key}>
        <strong>{key}</strong><VariableValue value={value} onChange={v => update(h => setVariable(h, key, v))}/><button onClick={() => update(h => setVariable(h, key))}>Remove</button>
      </div>)}
    </section>
    <section className="panel" aria-label="UI widgets">
      <h2>UI widgets</h2><p className="muted">Configure the in-game HUD and interface.</p>
      <div className="rule-toolbar"><select aria-label="Widget type" value={widgetType} onChange={e => setWidgetType(e.target.value)}><option value="">Choose widget...</option>{manifest.widgets.map(b => <option key={b.name} value={b.name}>{b.label}</option>)}</select>
        <button disabled={!widgetType} onClick={() => { const b = manifest.widgets.find(x => x.name === widgetType); if (b) update(h => updateWidgets(h, list => { list.push(makeWidget(game, b)) })); setWidgetType('') }}>Add widget</button></div>
      {widgets.map((widget, i) => <details className="rule-card" key={i} open>
        <summary>{isObject(widget) ? String(widget.widget ?? 'Widget') : 'Invalid widget'}</summary>
        <BehaviorFields game={game} value={isObject(widget) ? widget : {}} catalog={manifest.widgets} discriminator="widget" path={['ui', i]} issues={issues}
          onSelect={b => update(h => updateWidgets(h, list => { list[i] = makeWidget(game, b) }))}
          onChange={(key, value) => update(h => updateWidgets(h, list => { list[i] = { ...(isObject(list[i]) ? list[i] : {}), [key]: value } }))}/>
        <div className="rule-toolbar">
          <button disabled={i === 0} onClick={() => update(h => updateWidgets(h, list => moveItem(list, i, -1)))}>Up</button>
          <button disabled={i === widgets.length - 1} onClick={() => update(h => updateWidgets(h, list => moveItem(list, i, 1)))}>Down</button>
          <button onClick={() => update(h => updateWidgets(h, list => { list.splice(i + 1, 0, structuredClone(widget)) }))}>Duplicate</button>
          <button onClick={() => update(h => updateWidgets(h, list => { list.splice(i, 1) }))}>Remove</button>
        </div>
      </details>)}
    </section>
  </div>
}
