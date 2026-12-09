// Mesmo formato de ficha usado pelo app (src/ai.ts)
export const SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', description: 'Nome curto da ficha' },
    notes: { type: 'string', description: 'Explicação da divisão, frequência e progressão (2 a 5 frases)' },
    workouts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Ex.: "Treino A — Inferiores"' },
          items: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                exerciseId: { type: 'string', description: 'ID exato do catálogo' },
                sets: { type: 'integer' },
                reps: { type: 'string', description: 'Ex.: "8-12" ou "10"' },
                rest: { type: 'integer', description: 'Descanso em segundos' },
                notes: { type: 'string', description: 'Dica curta opcional' },
              },
              required: ['exerciseId', 'sets', 'reps', 'rest'],
            },
          },
        },
        required: ['name', 'items'],
      },
    },
  },
  required: ['name', 'workouts'],
}
