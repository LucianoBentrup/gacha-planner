const API = 'https://api.ennead.cc/mihoyo';
const MODOS = { ChallengeTypeStory: 'Pure Fiction', ChallengeTypeChasm: 'Memory of Chaos', ChallengeTypeBoss: 'Apocalyptic Shadow' };

// A API responde ZZZ no horário do servidor da Ásia e Star Rail no da Europa.
const FUSO = { zzz: 8, hsr: 1 };
const HORAS_DE_SERVIDOR = ['03:59', '04:00', '10:00', '12:00'];

function relogio(segundos, fuso) {
  const local = new Date((segundos + fuso * 3600) * 1000).toISOString().slice(0, 16);
  if (HORAS_DE_SERVIDOR.includes(local.slice(11))) return local;
  return new Date(segundos * 1000).toISOString().slice(0, 16) + 'Z';
}

const premio = (rewards, nome) => rewards?.find((r) => r.name === nome)?.amount || undefined;

const evento = (e, fuso) => ({
  id: String(e.id),
  nome: e.name,
  inicio: relogio(e.start_time, fuso),
  fim: relogio(e.end_time, fuso),
  imagem: e.image_url ?? undefined,
});

export const zzz = {
  url: `${API}/zenless/calendar`,
  ler: ({ events, challenges }, dados) => ({
    eventos: [
      ...events.map((e) => ({ ...evento(e, FUSO.zzz), valor: e.polychrome || undefined })),
      ...challenges
        .filter((c) => dados.endgame.some((modo) => modo.id === c.type_name))
        .map((c) => ({ ...evento(c, FUSO.zzz), id: c.type_name })),
    ],
  }),
};

export const starRail = {
  url: `${API}/starrail/calendar`,
  ler: ({ events, challenges }) => ({
    eventos: [
      ...events
        .filter((e) => e.type_name !== 'ActivityTypeDouble')
        .map((e) => ({
          ...evento(e, FUSO.hsr),
          valor: premio(e.rewards, 'Stellar Jade') ?? (premio(e.rewards, 'Star Rail Special Pass') && 0),
          tiros: premio(e.rewards, 'Star Rail Special Pass'),
        })),
      ...challenges
        .filter((c) => c.type_name in MODOS)
        .map((c) => ({
          ...evento(c, FUSO.hsr),
          nome: `${MODOS[c.type_name]}: ${c.name}`,
          valor: premio(c.rewards, 'Stellar Jade'),
          endgame: true,
        })),
    ],
  }),
};
