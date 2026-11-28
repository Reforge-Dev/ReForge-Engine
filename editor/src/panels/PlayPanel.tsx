import { useEffect, useRef, useState } from 'react'
import type { GameDocument } from '../document'
import type { Assets } from '../io/workspace'
import { createPlaySession } from '../runtime/play'
import '../../vendor/reforge-engine.css'

export function PlayPanel({ game, assets, scene, onClose }: { game: GameDocument; assets: Assets; scene: string; onClose: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const session = useRef<ReturnType<typeof createPlaySession> | null>(null)
  const [debug, setDebug] = useState(false)
  const [startScene, setStartScene] = useState(scene)
  const [messages, setMessages] = useState<string[]>([])
  const [running, setRunning] = useState(false)
  const [state, setState] = useState('')
  const [generation, setGeneration] = useState(0)
  useEffect(() => {
    let current: ReturnType<typeof createPlaySession> | undefined
    try {
      current = createPlaySession(game, assets, canvas.current!, { scene: startScene, debug }, (event, payload) => {
        setMessages(previous => [...previous.slice(-99), event + ': ' + (typeof payload === 'string' ? payload : JSON.stringify(payload))])
      })
      session.current = current
      current.game.start()
      setRunning(true)
    } catch (error) { setMessages(previous => [...previous, String(error)]); setRunning(false) }
    return () => { current?.close(); session.current = null }
  }, [game, assets, startScene, debug, generation])
  return <section className="play-overlay" role="dialog" aria-label="Play game" aria-modal="true">
    <div className="panel play-panel">
      <h2>Playtest</h2>
      <div className="rule-toolbar">
        <button disabled={running} onClick={() => { setGeneration(n => n + 1) }}>Start</button>
        <button disabled={!running} onClick={() => { session.current?.close(); session.current = null; setRunning(false) }}>Stop</button>
        <button onClick={() => { session.current?.game.restart(); if (!session.current) setGeneration(n => n + 1) }}>Restart</button>
        <label>Start scene <select value={startScene} onChange={e => setStartScene(e.target.value)}>{game.scenes.map(s => <option key={s.id}>{s.id}</option>)}</select></label>
        <label><input type="checkbox" checked={debug} onChange={e => setDebug(e.target.checked)}/> Debug</label>
        <button onClick={onClose}>Close Play</button>
      </div>
      <div className="play-canvas"><canvas ref={canvas} tabIndex={0} aria-label="Game canvas"/></div>
      <div className="rule-toolbar"><button onClick={() => setState(JSON.stringify(session.current?.game.getState(), null, 2) ?? 'Stopped')}>Inspect state</button><button onClick={() => setMessages([])}>Clear console</button></div>
      <pre className="play-console" aria-label="Runtime console">{messages.join('\n') || 'No runtime messages.'}</pre>
      {state && <pre className="play-console">{state}</pre>}
    </div>
  </section>
}
