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
                cardio: {
                  type: 'object',
                  description: 'SÓ para exercícios do grupo Cardio: tempo × intensidade (aí sets=1, reps="N min", rest=0)',
                  properties: {
                    mode: { type: 'string', enum: ['intervalado', 'continuo'] },
                    totalMin: { type: 'integer', description: 'Duração total em minutos, com aquecimento e desaquecimento' },
                    warmupMin: { type: 'integer' }, cooldownMin: { type: 'integer' },
                    intensity: { type: 'string', description: 'Contínuo: ex. "6,5 km/h · inclinação 8%"' },
                    workSec: { type: 'integer', description: 'Intervalado: segundos de estímulo forte' },
                    recSec: { type: 'integer', description: 'Intervalado: segundos de recuperação' },
                    workIntensity: { type: 'string', description: 'ex. "8 km/h · correndo"' },
                    recIntensity: { type: 'string', description: 'ex. "5 km/h · andando"' },
                  },
                  required: ['mode', 'totalMin'],
                },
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
