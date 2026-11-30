import type { Workspace } from './workspace'
import { serializeGame } from '../game-file'

type Writable = { write(data: Blob | string): Promise<void>; close(): Promise<void> }
type FileHandle = { getFile(): Promise<File>; createWritable(): Promise<Writable> }
type DirectoryHandle = { getDirectoryHandle(name: string, options: { create: boolean }): Promise<DirectoryHandle>; getFileHandle(name: string, options: { create: boolean }): Promise<FileHandle> }
export const fileAccess = window as typeof window & {
  showOpenFilePicker?: () => Promise<FileHandle[]>
  showSaveFilePicker?: (options: { suggestedName: string }) => Promise<FileHandle>
  showDirectoryPicker?: () => Promise<DirectoryHandle>
}
async function write(handle: FileHandle, data: Blob | string) {
  const stream = await handle.createWritable()
  await stream.write(data); await stream.close()
}
export async function saveFolder(workspace: Workspace) {
  if (!fileAccess.showDirectoryPicker) throw Error('Folder access unavailable.')
  const directory = await fileAccess.showDirectoryPicker()
  await write(await directory.getFileHandle('game.json', { create: true }), serializeGame(workspace.game))
  if (Object.keys(workspace.assets).length) {
    const assets = await directory.getDirectoryHandle('assets', { create: true })
    for (const [path, blob] of Object.entries(workspace.assets)) await write(await assets.getFileHandle(path.slice(7), { create: true }), blob)
  }
}
export async function saveFile(workspace: Workspace, filename: string) {
  if (!fileAccess.showSaveFilePicker) throw Error('File access unavailable.')
  await write(await fileAccess.showSaveFilePicker({ suggestedName: filename }), serializeGame(workspace.game))
}
