export const version: string
export function validateGame(game: unknown): { ok: boolean; errors: { path: string; message: string }[] }
export type GameEvent = 'win' | 'lose' | 'sceneChanged' | 'error' | 'sound' | 'text'
export interface Game {
  start(): void
  stop(): void
  restart(): void
  destroy(): void
  setScene(id: string): void
  getState(): unknown
  on(event: GameEvent, cb: (payload: unknown) => void): void
  off(event: GameEvent, cb: (payload: unknown) => void): void
}
export function createGame(game: unknown, canvas: HTMLCanvasElement, opts?: { assetBase?: string; seed?: number; debug?: boolean }): Game
