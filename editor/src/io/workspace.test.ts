import { describe, expect, it } from 'vitest'
import sample from '../../fixtures/game.json'
import { parseGame } from '../document'
import { assetPath, importAssets, exportZip, openZip } from './workspace'
const game = parseGame(JSON.stringify(sample))
describe('game asset workspace', () => {
  it('imports an asset and preserves its bytes and relative reference through ZIP', async () => {
    const file = new File([new Uint8Array([137, 80, 78, 71, 1, 2, 3])], 'ghost art.png', { type: 'image/png' })
    const assets = importAssets({}, [file])
    const edited = structuredClone(game)
    edited.entityTypes.player.components = { sprite: { image: 'assets/ghost-art.png', w: 16, h: 16 } }
    const zip = await exportZip({ game: edited, assets })
    const reopened = await openZip(zip)
    expect(reopened.game).toEqual(edited)
    expect(new Uint8Array(await reopened.assets['assets/ghost-art.png'].arrayBuffer())).toEqual(new Uint8Array(await file.arrayBuffer()))
    expect(zip.type).toBe('application/zip')
    expect(new DataView(await zip.arrayBuffer()).getUint32(0, true)).toBe(0x04034b50)
  })
  it('rejects duplicate asset names and invalid archives', async () => {
    const file = new File(['a'], 'same.png')
    expect(() => importAssets(importAssets({}, [file]), [file])).toThrow('already exists')
    expect(() => assetPath('..')).toThrow()
    await expect(openZip(new Blob(['not a zip']))).rejects.toThrow()
    const zip = new Uint8Array(await (await exportZip({ game, assets: {} })).arrayBuffer())
    zip[45] ^= 1
    await expect(openZip(new Blob([zip]))).rejects.toThrow()
  })
})
