import { isObject, type GameDocument, type JsonObject, type Json } from '../document'
import type { History } from '../history'
import type { Manifest } from '../manifest/model'
import type { Issue } from '../runtime/validation'
import { BehaviorFields } from './BehaviorFields'
import { addRule, catalogFor, discriminator, duplicateRule, makeClause, moveItem, previewRule, rulesOf, updateRule, updateRules, type ClauseKind } from './rule-model'

export function RuleEditor({ game, manifest, issues, update }: { game: GameDocument; manifest: Manifest; issues: Issue[]; update: (command: (history: History) => History) => void }) {
  const rules = rulesOf(game)
  return <section className="panel rule-editor" aria-label="Rule builder">
    <h2>Rule builder</h2><p className="muted">Connect events, conditions and actions to define gameplay.</p>
    <button onClick={() => update(h => addRule(h, manifest))}>+ Rule</button>
    {rules.map((rule, i) => {
      if (!isObject(rule)) return <div key={i}><p>Invalid rule</p><button onClick={() => update(h => updateRules(h, r => { r.splice(i, 1) }))}>Remove</button></div>
      const change = (command: (r: JsonObject) => void) => update(h => updateRule(h, i, command))
      const ruleIssues = issues.filter(issue => issue.path[0] === 'rules' && issue.path[1] === i)
      return <details key={i} className="rule-card" open>
        <summary>{String(rule.id ?? 'Unnamed rule')} - {rule.enabled === false ? 'Disabled' : ruleIssues.length ? ruleIssues.length + ' issue(s)' : 'Ready'}</summary>
        <div className="rule-toolbar">
          <label>ID <input value={String(rule.id ?? '')} onChange={e => change(r => { r.id = e.target.value })}/></label>
          <label><input type="checkbox" checked={rule.enabled !== false} onChange={e => change(r => { r.enabled = e.target.checked })}/> Enabled</label>
          <button disabled={i === 0} onClick={() => update(h => updateRules(h, r => moveItem(r, i, -1)))}>Up</button>
          <button disabled={i === rules.length - 1} onClick={() => update(h => updateRules(h, r => moveItem(r, i, 1)))}>Down</button>
          <button onClick={() => update(h => duplicateRule(h, i))}>Duplicate</button>
          <button onClick={() => update(h => updateRules(h, r => { r.splice(i, 1) }))}>Remove</button>
        </div>
        <div className="rule-columns">
          {(['when', 'if', 'then'] as ClauseKind[]).map(kind => {
            const catalog = catalogFor(manifest, kind)
            const raw = rule[kind]
            const clauses = kind === 'when' ? [raw] : Array.isArray(raw) ? raw : []
            return <div className="rule-column" key={kind}>
              <h3>{kind.toUpperCase()}</h3>
              {clauses.map((clause, j) => {
                const path = kind === 'when' ? ['rules', i, kind] : ['rules', i, kind, j]
                const write = (value: JsonObject) => change(r => {
                  if (kind === 'when') r.when = value
                  else if (Array.isArray(r[kind])) (r[kind] as Json[])[j] = value
                })
                return <div className="clause" key={j}>
                  <BehaviorFields game={game} value={isObject(clause) ? clause : {}} catalog={catalog} discriminator={discriminator[kind]} path={path} issues={issues}
                    onSelect={b => write(makeClause(game, kind, b))}
                    onChange={(key, value) => write({ ...(isObject(clause) ? clause : {}), [key]: value })}/>
                  {kind !== 'when' && <div className="rule-toolbar">
                    <button disabled={j === 0} onClick={() => change(r => { if (Array.isArray(r[kind])) moveItem(r[kind] as Json[], j, -1) })}>Up</button>
                    <button disabled={j === clauses.length - 1} onClick={() => change(r => { if (Array.isArray(r[kind])) moveItem(r[kind] as Json[], j, 1) })}>Down</button>
                    <button onClick={() => change(r => { if (Array.isArray(r[kind])) (r[kind] as Json[]).splice(j + 1, 0, structuredClone(clause)) })}>Copy</button>
                    <button onClick={() => change(r => { if (Array.isArray(r[kind])) (r[kind] as Json[]).splice(j, 1) })}>Remove</button>
                  </div>}
                </div>
              })}
              {kind !== 'when' && <button disabled={!catalog.length} onClick={() => change(r => { if (!Array.isArray(r[kind])) r[kind] = []; (r[kind] as typeof clauses).push(makeClause(game, kind, catalog[0])) })}>+ {kind === 'if' ? 'Condition' : 'Action'}</button>}
            </div>
          })}
        </div>
        <p className="rule-preview">{previewRule(rule, manifest)}</p>
        {ruleIssues.length > 0 && <ul className="field-error">{ruleIssues.map((issue, j) => <li key={j}>{issue.path.slice(2).join('.')}: {issue.message}</li>)}</ul>}
      </details>
    })}
  </section>
}
