export const version: string
export function validateGame(game: unknown): { ok: boolean; errors: { path: string; message: string }[] }
