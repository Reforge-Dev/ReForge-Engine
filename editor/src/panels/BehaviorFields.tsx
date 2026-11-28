import { isObject, type GameDocument, type JsonObject } from '../document'
import type { Behavior } from '../manifest/model'
import { ParamField } from '../manifest/ParamField'
import { messagesAt, type Issue, type Path } from '../runtime/validation'

export function BehaviorFields({ game, value, catalog, discriminator, path, issues, onSelect, onChange }: {
  game: GameDocument; value: JsonObject; catalog: Behavior[]; discriminator: string; path: Path; issues: Issue[];
  onSelect: (behavior: Behavior) => void; onChange: (name: string, value: JsonObject[string]) => void
}) {
  const name = typeof value[discriminator] === 'string' ? value[discriminator] : ''
  const descriptor = catalog.find(b => b.name === name)
  return <div className="behavior-fields">
    <label>Behavior <select value={String(name)} onChange={e => { const selected = catalog.find(b => b.name === e.target.value); if (selected) onSelect(selected) }}>
      <option value="">Choose...</option>{name && !descriptor && <option value={String(name)}>{String(name)} (unregistered)</option>}
      {catalog.map(b => <option key={b.name} value={b.name}>{b.label}</option>)}
    </select></label>
    {descriptor?.params.map(param => <ParamField key={param.name} param={param} game={game} value={value[param.name] ?? param.default} errors={messagesAt(issues, [...path, param.name])} onChange={v => onChange(param.name, v)} />)}
    {!descriptor && <p className="field-error">Select a registered behavior.</p>}
    {messagesAt(issues, path).concat(messagesAt(issues, [...path, discriminator])).map((message, i) => <p key={i} className="field-error">{message}</p>)}
  </div>
}
