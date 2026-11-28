import type { GameDocument } from './document'
export const templateOptions = [
  { id: 'blank', label: 'Blank' },
  { id: 'topdown', label: 'Top-down' },
  { id: 'click', label: 'Click-and-manage' },
] as const
export type TemplateId = typeof templateOptions[number]['id']
export function createTemplate(id: TemplateId): GameDocument {
  const base: GameDocument = {
    meta: { title: 'New game', version: 1, startScene: 'room' },
    variables: {}, entityTypes: {}, scenes: [{ id: 'room', size: [320, 240], entities: [] }], rules: [], ui: [],
  }
  if (id === 'blank') return base
  if (id === 'topdown') return {
    ...base, meta: { ...base.meta, title: 'Top-down starter' },
    entityTypes: {
      player: { tags: ['player'], components: { shape: { kind: 'rect', color: '#65caba', w: 16, h: 16 }, collider: { w: 16, h: 16 }, mover: { mode: 'topdown', speed: 90 } } },
      goal: { tags: ['goal'], components: { shape: { kind: 'circle', color: '#e1ae69', w: 20, h: 20 }, collider: { w: 20, h: 20 } } },
    },
    scenes: [{ id: 'room', size: [320, 240], entities: [{ type: 'player', x: 40, y: 120 }, { type: 'goal', x: 260, y: 120 }] }],
    rules: [{ id: 'reach-goal', when: { event: 'collide', a: 'player', b: 'goal' }, then: [{ do: 'win' }] }],
    ui: [{ widget: 'text', text: 'Move with the arrow keys to reach the gold goal.', pos: 'top-left' }],
  }
  return {
    ...base, meta: { ...base.meta, title: 'Click-and-manage starter' },
    variables: { score: 0 },
    entityTypes: { token: { tags: ['token'], components: { shape: { kind: 'circle', color: '#9b86cf', w: 32, h: 32 }, collider: { w: 32, h: 32 } } } },
    scenes: [{ id: 'room', size: [320, 240], entities: [{ type: 'token', x: 60, y: 80 }, { type: 'token', x: 160, y: 120 }, { type: 'token', x: 240, y: 70 }] }],
    rules: [
      { id: 'collect', when: { event: 'click', target: 'token' }, then: [{ do: 'addVar', var: 'score', by: 1 }, { do: 'destroy', target: 'self' }] },
      { id: 'finish', when: { event: 'varChanged', var: 'score' }, if: [{ cond: 'varGt', var: 'score', value: 2 }], then: [{ do: 'win' }] },
    ],
    ui: [{ widget: 'text', text: 'Click all three tokens.' }, { widget: 'bar', var: 'score', max: 3, label: 'Collected', pos: 'top-right' }],
  }
}
