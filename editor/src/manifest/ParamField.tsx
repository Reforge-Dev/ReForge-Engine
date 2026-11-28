import type { GameDocument, Json } from '../document'
import { choices, type Param } from './model'
import { useAssetPaths } from '../io/asset-context'
import { useId } from 'react'

export function ParamField({ param, game, value, onChange, errors = [] }: { param: Param; game: GameDocument; value: Json | undefined; errors?: string[]; onChange: (value: Json) => void }) {
  const paths = useAssetPaths()
  const listId = useId()
  const label = param.label
  const string = typeof value === 'string' ? value : ''
  const options = choices(param, game)
  return <label className="param-field" title={param.help}>{label}
    {param.type === 'boolean' ? <input type="checkbox" checked={value === true} onChange={e => onChange(e.target.checked)} />
    : param.type === 'number' ? <input type="number" min={param.min} max={param.max} step="any" value={typeof value === 'number' ? value : ''} onChange={e => { if (e.target.value !== '' && Number.isFinite(e.target.valueAsNumber)) onChange(e.target.valueAsNumber) }} />
    : param.type === 'color' ? <input type="color" value={/^#[0-9a-f]{6}$/i.test(string) ? string : '#ffffff'} onChange={e => onChange(e.target.value)} />
    : ['select', 'entityType', 'tag', 'variable', 'scene', 'target'].includes(param.type) ? <select value={string} onChange={e => onChange(e.target.value)}>
      <option value="">Choose...</option>{string && !options.includes(string) && <option value={string}>{string} (unlisted)</option>}{options.map(option => <option key={option}>{option}</option>)}
    </select> : param.type === 'asset' ? <><input list={listId} value={string} onChange={e => onChange(e.target.value)} /><datalist id={listId}>{paths.map(path => <option key={path} value={path}/>)}</datalist></> : <input type="text" value={string} onChange={e => onChange(e.target.value)} />}
    {errors.map(message => <span className="field-error" role="alert" key={message}>{message}</span>)}
  </label>
}
