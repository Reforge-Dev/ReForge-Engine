import { StrictMode, useEffect, useMemo, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import sample from '../fixtures/game.json'
import { parseGame } from './document'
import { entityColor, SceneView } from './SceneView'
import { createHistory, editScene, editSelection, moveSelection, placeEntity, redo, undo, type Point } from './history'
import { downloadGame } from './game-file'
import { importAssets, exportZip, openZip, downloadBlob, type Assets, type Workspace } from './io/workspace'
import { loadDraft, saveDraft } from './io/recovery'
import { fileAccess, saveFile, saveFolder } from './io/native-files'
import { AssetPaths } from './io/asset-context'
import './style.css'
import { Inspector } from './panels/Inspector'
import { RuleEditor } from './panels/RuleEditor'
import { HudEditor } from './panels/HudEditor'
import { AssetPanel } from './panels/AssetPanel'
import { PlayPanel } from './panels/PlayPanel'
import { createTemplate, templateOptions, type TemplateId } from './templates'
import { editPrefab } from './history'
import { validateDocument } from './runtime/validation'
import { manifest, engineValidator, engineVersion } from './runtime/engine'

function App() {
  const [history, setHistory] = useState(() => createHistory(parseGame(JSON.stringify(sample))))
  const { game } = history
  const issues = useMemo(() => validateDocument(game, manifest, engineValidator), [game])
  const [filename, setFilename] = useState('game.json')
  const [assets, setAssets] = useState<Assets>({})
  const [playing, setPlaying] = useState(false)
  const [template, setTemplate] = useState<TemplateId>('blank')
  const [recovery, setRecovery] = useState<Workspace | null>(null)
  const [ready, setReady] = useState(false)
  const [draftStatus, setDraftStatus] = useState('')
  const [assetUrls, setAssetUrls] = useState<Record<string, string>>({})
  useEffect(() => {
    let active = true
    loadDraft().then(draft => { if (active) { setRecovery(draft ?? null); setReady(!draft) } }).catch(() => { if (active) { setReady(true); setDraftStatus('Recovery unavailable') } })
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (!ready) return
    const timer = setTimeout(() => { saveDraft({ game, assets }).then(() => setDraftStatus('Draft saved')).catch(() => setDraftStatus('Draft save failed')) }, 400)
    return () => clearTimeout(timer)
  }, [game, assets, ready])
  useEffect(() => {
    const urls = Object.fromEntries(Object.entries(assets).map(([path, blob]) => [path, URL.createObjectURL(blob)]))
    setAssetUrls(urls)
    return () => Object.values(urls).forEach(url => URL.revokeObjectURL(url))
  }, [assets])
  const [error, setError] = useState('')
  const request = useRef(0)
  const [activeScene, setActiveScene] = useState<number | null>(null)
  const [selected, setSelected] = useState<number[]>([])
  const [placement, setPlacement] = useState<string | null>(null)
  const [zoom, setZoom] = useState(1)
  const [snap, setSnap] = useState(false)
  const [pan, setPan] = useState(false)
  const [sceneForm, setSceneForm] = useState<'add' | 'rename' | null>(null)
  const [sceneName, setSceneName] = useState('')
  const [sceneError, setSceneError] = useState('')
  const startIndex = game.scenes.findIndex(({ id }) => id === game.meta.startScene)
  const sceneIndex = activeScene !== null && game.scenes[activeScene] ? activeScene : startIndex
  const scene = game.scenes[sceneIndex]
  const types = Object.keys(game.entityTypes)
  const [prefab, setPrefab] = useState('')
  const inspectorRef = useRef<HTMLElement>(null)
  function showPrefab(name: string) { setPrefab(name); setSelected([]); setPlacement(null); requestAnimationFrame(() => inspectorRef.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })) }
  const [newPrefab, setNewPrefab] = useState('')
  const chosen = selected.length === 1 ? scene.entities[selected[0]] : undefined

  function changeScene(index: number | null) {
    setActiveScene(index)
    setSelected([])
    setPlacement(null)
    setSceneForm(null)
    setSceneError('')
  }

  function submitScene(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = sceneName.trim()
    const next = editScene(history, sceneForm === 'add' ? null : sceneIndex, name)
    if (next === history) {
      setSceneError('Use a unique scene ID with lowercase letters, numbers, or hyphens.')
      return
    }
    setHistory(next)
    changeScene(sceneForm === 'add' ? game.scenes.length : sceneIndex)
  }

  function applySelection(action: 'delete' | 'duplicate' | 'front' | 'back') {
    if (!selected.length) return
    setHistory((current) => editSelection(current, sceneIndex, selected, action, snap ? 16 : 8))
    if (action === 'duplicate') setSelected(selected.map((_, index) => scene.entities.length + index))
    else if (action === 'front') setSelected(selected.map((_, index) => scene.entities.length - selected.length + index))
    else if (action === 'back') setSelected(selected.map((_, index) => index))
    else setSelected([])
  }

  function rewind(action: typeof undo) {
    setHistory(action)
    setSelected([])
    setPlacement(null)
  }

  function move(indices: number[], shift: Point) {
    setHistory((current) => current.game === game ? moveSelection(current, sceneIndex, indices, shift) : current)
  }

  function place(type: string, point: Point) {
    setHistory((current) => placeEntity(current, sceneIndex, type, point))
    setSelected([scene.entities.length])
    setPlacement(null)
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (playing) return
      if (event.altKey || (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]'))) return
      const key = event.key.toLowerCase()
      if (event.ctrlKey || event.metaKey) {
        if (key === 'z' || key === 'y') {
          event.preventDefault()
          rewind(key === 'y' || event.shiftKey ? redo : undo)
        } else if (key === 'd' && selected.length) {
          event.preventDefault()
          applySelection('duplicate')
        }
        return
      }
      if (key === 'escape') {
        setSelected([])
        setPlacement(null)
        setPan(false)
        return
      }
      if (!selected.length) return
      if (key === 'delete' || key === 'backspace') {
        event.preventDefault()
        applySelection('delete')
        return
      }
      const step = snap ? 16 : 1
      const nudges: Record<string, Point> = {
        arrowleft: { x: -step, y: 0 }, arrowright: { x: step, y: 0 },
        arrowup: { x: 0, y: -step }, arrowdown: { x: 0, y: step },
      }
      if (Object.hasOwn(nudges, key)) {
        event.preventDefault()
        setHistory((current) => moveSelection(current, sceneIndex, selected, nudges[key]))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  function newGame() {
    if (!window.confirm('Replace the current game? Save or export your work first.')) return
    request.current++
    setHistory(createHistory(createTemplate(template)))
    setAssets({}); setRecovery(null); setReady(true); setFilename('game.json')
    setPrefab(''); changeScene(null); setError('')
  }
  async function openGame(file: File) {
    const current = ++request.current
    try {
      const workspace = file.name.toLowerCase().endsWith('.zip') ? await openZip(file) : { game: parseGame(await file.text()), assets: {} }
      const nextGame = workspace.game
      if (current !== request.current) return
      setHistory(createHistory(nextGame))
      setAssets(workspace.assets); setRecovery(null); setReady(true)
      changeScene(null)
      setFilename(file.name.toLowerCase().endsWith('.zip') ? 'game.json' : file.name)
      setError('')
    } catch (failure) {
      if (current !== request.current) return
      setError(failure instanceof Error ? failure.message : 'Could not open the file.')
    }
  }

  function importFiles(files: File[]) {
    try { setAssets(importAssets(assets, files)); setError('') }
    catch (failure) { setError(String(failure)) }
  }
  async function fileOperation(operation: () => Promise<void>) {
    try { await operation(); setError('') }
    catch (failure) { if (!(failure instanceof DOMException && failure.name === 'AbortError')) setError(String(failure)) }
  }
  return (
    <AssetPaths.Provider value={Object.keys(assets)}>
    <main>
      <header className="top">
        <div className="brand"><span className="mark" aria-hidden="true">R</span><h1>ReForge Editor</h1></div>
        <div className="file">
          <span className="filename">{filename}</span><label className="starter-control">Starter <select aria-label="Starter template" value={template} onChange={e => setTemplate(e.target.value as TemplateId)}>{templateOptions.map(t => <option key={t.id} value={t.id}>{t.label}</option>)}</select></label><button type="button" onClick={newGame}>New game</button><button className="save" type="button" onClick={() => setPlaying(true)}>Play</button>
          <button type="button" className="save" onClick={() => fileAccess.showSaveFilePicker ? void fileOperation(() => saveFile({ game, assets }, filename)) : downloadGame(game, filename)}>Save game</button>
          <button type="button" onClick={() => void fileOperation(async () => downloadBlob(await exportZip({ game, assets }), 'reforge-game.zip'))}>Export ZIP</button>{fileAccess.showDirectoryPicker && <button type="button" onClick={() => void fileOperation(() => saveFolder({ game, assets }))}>Save folder</button>}{fileAccess.showOpenFilePicker && <button type="button" onClick={() => void fileOperation(async () => { const handles = await fileAccess.showOpenFilePicker!(); if (handles[0]) await openGame(await handles[0].getFile()) })}>Open file</button>}<label className="open">
            Open game
            <input type="file" accept=".json,.zip,application/json,application/zip" onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (file) void openGame(file)
            }} />
          </label>
        </div>
      </header>
      {error && <p className="error" role="alert">{error}</p>}{issues.length > 0 && <details className="validation-summary"><summary>{issues.length} validation issue(s)</summary><ul>{issues.map((issue, i) => <li key={i}>{issue.path.join('.') || 'Game'}: {issue.message}</li>)}</ul></details>}
      {recovery && <div className="panel"><p>Recover the previous draft?</p><button onClick={() => { setHistory(createHistory(recovery.game)); setAssets(recovery.assets); changeScene(null); setRecovery(null); setReady(true) }}>Recover</button><button onClick={() => { setRecovery(null); setReady(true) }}>Discard draft</button></div>}<small>{draftStatus}</small>
      <div className="workspace">
        <aside className="panel" aria-label="Entity types">
          <AssetPanel assets={assets} urls={assetUrls} onImport={importFiles} /><h2>Entity types</h2><p className="muted">Place an entity, or select Edit to configure its components in the inspector.</p><small>Engine {engineVersion}</small><form onSubmit={e => { e.preventDefault(); const next = editPrefab(history, newPrefab); if (next !== history) { setHistory(next); showPrefab(newPrefab); setNewPrefab('') } }}><input aria-label="New prefab ID" placeholder="new-prefab" value={newPrefab} onChange={e => setNewPrefab(e.target.value)} /><button type="submit">Add prefab</button></form>
          {types.length ? (
            <ul className="types">{types.map((name) => (
              <li key={name}><button type="button" aria-pressed={placement === name} onClick={() => {
                setPrefab(name); setSelected([]); setPlacement(placement === name ? null : name)
                setPan(false)
              }}>
                <span style={{ background: entityColor(game.entityTypes, name) }} />{name}
              </button><button type="button" className="prefab-edit" aria-label={'Edit prefab ' + name} onClick={() => showPrefab(name)}>Edit</button></li>
            ))}</ul>
          ) : <p className="muted">No entity types.</p>}
        </aside>
        <section className="panel scene" aria-label="Scene editor">
          <nav className="scene-tabs" aria-label="Scenes">
            {game.scenes.map(({ id }, index) => (
              <button type="button" key={index} aria-current={index === sceneIndex ? 'true' : undefined}
                onClick={() => changeScene(index)}>{id}</button>
            ))}
            <button type="button" onClick={() => { setSceneForm('add'); setSceneName(''); setSceneError('') }}>+ Scene</button>
            <button type="button" onClick={() => { setSceneForm('rename'); setSceneName(scene.id); setSceneError('') }}>Rename</button>
          </nav>
          {sceneForm && <form className="scene-form" onSubmit={submitScene}>
            <label>Scene ID <input value={sceneName} onChange={(event) => setSceneName(event.target.value)} autoFocus /></label>
            <button type="submit">{sceneForm === 'add' ? 'Add scene' : 'Rename scene'}</button>
            <button type="button" onClick={() => setSceneForm(null)}>Cancel</button>
            {sceneError && <span role="alert">{sceneError}</span>}
          </form>}
          <div className="scene-title"><h2>{scene.id}</h2><span className="muted">{scene.size.join(' × ')}</span></div>
          <div className="history" role="group" aria-label="Edit history">
            <button type="button" disabled={!history.past.length} onClick={() => rewind(undo)}>Undo</button>
            <button type="button" disabled={!history.future.length} onClick={() => rewind(redo)}>Redo</button>
            <button type="button" aria-pressed={snap} onClick={() => setSnap(!snap)}>Snap to grid</button>
            <button type="button" aria-pressed={pan} onClick={() => { setPan(!pan); setPlacement(null) }}>Pan</button>
            <label>Zoom <select value={zoom} onChange={(event) => setZoom(Number(event.target.value))}>
              <option value={0.5}>50%</option><option value={1}>100%</option>
              <option value={1.5}>150%</option><option value={2}>200%</option>
            </select></label>
          </div>
          {placement && <p className="placement-hint">Click the grid to place {placement}, or <button onClick={() => place(placement, { x: Math.floor(scene.size[0] / 2 / (snap ? 16 : 1)) * (snap ? 16 : 1), y: Math.floor(scene.size[1] / 2 / (snap ? 16 : 1)) * (snap ? 16 : 1) })}>Place at center</button>. Esc cancels.</p>}
          <SceneView key={sceneIndex + ':' + scene.id + ':' + filename} scene={scene} types={game.entityTypes}
            selected={selected} onSelect={setSelected} onMove={move} onPlace={place}
            placement={placement} snap={snap} zoom={zoom} pan={pan} assetUrls={assetUrls} />
        </section>
        <aside ref={inspectorRef} className="panel details" aria-label="Scene details"><h2 className="inspector-heading">Inspector</h2>
          <h2>{game.meta.title}</h2>
          <p className="muted">{scene.entities.length} entities</p>
          <div className="selection-tools" role="group" aria-label="Selected entities">
            <button type="button" disabled={!selected.length} onClick={() => applySelection('duplicate')}>Duplicate</button>
            <button type="button" disabled={!selected.length} onClick={() => applySelection('delete')}>Delete</button>
            <button type="button" disabled={!selected.length} onClick={() => applySelection('back')}>Send back</button>
            <button type="button" disabled={!selected.length} onClick={() => applySelection('front')}>Bring front</button>
          </div>
          {chosen ? <Inspector key={sceneIndex + ':' + selected[0]} game={game} target={{ type: chosen.type, scene: sceneIndex, entity: selected[0] }} manifest={manifest} issues={issues} update={setHistory} /> : game.entityTypes[prefab] && <Inspector key={prefab} game={game} target={{ type: prefab }} manifest={manifest} issues={issues} update={setHistory} />}<ol className="instances">
            {scene.entities.map((entity, index) => (
              <li key={index}><button type="button" aria-pressed={selected.includes(index)} onClick={(event) => {
                setSelected(event.shiftKey
                  ? selected.includes(index) ? selected.filter((item) => item !== index) : [...selected, index]
                  : [index])
              }}><span>{entity.type}</span><span className="muted">{entity.x}, {entity.y}</span></button></li>
            ))}
          </ol>
        </aside>
      </div>
      <HudEditor game={game} manifest={manifest} issues={issues} update={setHistory} />
      <RuleEditor game={game} manifest={manifest} issues={issues} update={setHistory} />
      {playing && <PlayPanel game={game} assets={assets} scene={scene.id} onClose={() => setPlaying(false)} />}
    </main>
    </AssetPaths.Provider>
  )
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>)
