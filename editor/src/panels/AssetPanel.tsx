import type { Assets } from '../io/workspace'

export function AssetPanel({ assets, urls, onImport }: { assets: Assets; urls: Record<string, string>; onImport: (files: File[]) => void }) {
  return <section className="asset-panel" onDragOver={e => e.preventDefault()} onDrop={e => { e.preventDefault(); onImport(Array.from(e.dataTransfer.files)) }}>
    <h2>Assets</h2>
    <label>Import files<input type="file" multiple accept="image/*,audio/*" onChange={e => { onImport(Array.from(e.target.files ?? [])); e.target.value = '' }}/></label>
    <p className="muted">Drop assets here.</p>
    <ul className="asset-list">{Object.entries(assets).map(([path, blob]) => {
      const image = blob.type.startsWith('image/') || /\.(png|jpe?g|gif|webp|bmp|svg|avif|ico)$/i.test(path)
      const audio = blob.type.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(path)
      return <li key={path} title={path}>
        {image && urls[path] ? <img src={urls[path]} alt="" loading="lazy" className="asset-thumbnail"/> : <span className="asset-thumbnail asset-placeholder" aria-hidden="true">{audio ? '♪' : 'FILE'}</span>}
        <span className="asset-name">{path.slice('assets/'.length)}</span>
      </li>
    })}</ul>
  </section>
}
