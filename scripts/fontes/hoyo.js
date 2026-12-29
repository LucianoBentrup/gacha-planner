import { paraLinhas, quantidade } from '../premios.js';

const API = 'https://api.ennead.cc/mihoyo';
const MODOS = { ChallengeTypeStory: 'Pure Fiction', ChallengeTypeChasm: 'Memory of Chaos', ChallengeTypeBoss: 'Apocalyptic Shadow' };

// A API responde ZZZ no horário do servidor da Ásia e Star Rail no da Europa.
const FUSO = { zzz: 8, hsr: 1 };
const HORAS_DE_SERVIDOR = ['03:59', '04:00', '10:00', '11:59', '12:00', '14:59'];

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

const banners = (lista, fuso, campos, raridade) =>
  lista.flatMap((banner) =>
    Object.entries(campos).flatMap(([campo, arma]) =>
      (banner[campo] ?? [])
        .filter((item) => item.rarity === raridade)
        .map(({ name }) => ({ nome: name, ...(arma && { arma }), inicio: relogio(banner.start_time, fuso), fim: relogio(banner.end_time, fuso) })),
    ),
  );

export const zzz = {
  url: `${API}/zenless/calendar`,
  ler: ({ events, challenges, banners: lista = [] }, dados) => ({
    // O nome dos W-Engines na API não é o do jogo, então eles entram à mão.
    banners: banners(lista, FUSO.zzz, { agents: false }, 'S'),
    eventos: [
      ...events.map((e) => ({ ...evento(e, FUSO.zzz), valor: e.polychrome || undefined })),
      ...challenges
        .filter((c) => dados.endgame.some((modo) => modo.id === c.type_name))
        .map((c) => ({ ...evento(c, FUSO.zzz), id: c.type_name })),
    ],
  }),
};

const CANAL = 'https://sg-public-api-static.hoyoverse.com/content_v2_user/app/3e9196a4b9274bd7/getContentList';
const DATA = /(\d{4})\/(\d\d)\/(\d\d) (\d\d:\d\d) \((server time|UTC\+8)\)/;

function data(texto = '') {
  const [, ano, mes, dia, hora, fuso] = texto.match(DATA) ?? [];
  return ano && `${ano}-${mes}-${dia}T${hora}${fuso === 'UTC+8' ? '+08:00' : ''}`;
}

function lerAnuncio(linhas, fimDaVersao) {
  const eventos = [];
  for (const linha of linhas) {
    const nome = linha.match(/^• (.+)$/)?.[1];
    if (nome) eventos.push({ nome, texto: '' });
    else if (eventos.length) eventos.at(-1).texto += `${linha}\n`;
  }
  return eventos.flatMap(({ nome, texto }) => {
    const [inicio, fim] = (texto.match(/Event Duration: (.+)/)?.[1] ?? '').split(' – ');
    const prazo = /^End of Version/.test(fim) ? fimDaVersao : data(fim);
    const login = Number(texto.match(/Log in for a total of (\d+) days/)?.[1]) || undefined;
    if (!prazo || /top-up/i.test(texto) || !(login || /Polychrome|Encrypted Master Tape/.test(texto))) return [];
    const valor = quantidade(texto.match(/Polychrome ×([\d,]+)/));
    const tiros = quantidade(texto.match(/Encrypted Master Tape ×(\d+)/));
    // Fora do login, o anúncio só cita um teto ou uma parte do prêmio.
    return { nome, inicio: data(inicio), fim: prazo, login, ...(login && { valor: valor ?? 0, tiros }) };
  });
}

// A API não traz os logins, e o anúncio oficial de cada versão traz.
export const zzzAnuncio = {
  url: `${CANAL}?iPage=1&iPageSize=50&sLangKey=en-us&iChanId=296`,
  ler({ data: { list } }) {
    const anuncio = list
      .filter(({ sTitle }) => /^Version [\d.]+ .*Update Announcement$/.test(sTitle))
      .sort((a, b) => b.dtStartTime.localeCompare(a.dtStartTime))[0];
    if (!anuncio) throw new Error('sem o anúncio da versão');
    const novos = anuncio.sContent.split(/<h[34]\b[^>]*>/).find((parte) => /^[^<]*New Events/.test(parte)) ?? '';
    const patchFim = data(anuncio.sContent.match(/ending on ([^<]+)/)?.[1]);
    return {
      eventos: lerAnuncio(paraLinhas(novos), patchFim),
      patch: anuncio.sTitle.match(/[\d.]+/)[0],
      patchFim,
    };
  },
};

export const starRail = {
  url: `${API}/starrail/calendar`,
  ler: ({ events, challenges, banners: lista = [] }) => ({
    banners: banners(lista, FUSO.hsr, { characters: false, light_cones: true }, 5),
    eventos: [
      ...events
        .filter((e) => e.type_name !== 'ActivityTypeDouble')
        .map((e) => ({
          ...evento(e, FUSO.hsr),
          valor: premio(e.rewards, 'Stellar Jade') ?? (premio(e.rewards, 'Star Rail Special Pass') && 0),
          tiros: premio(e.rewards, 'Star Rail Special Pass'),
          login: e.type_name === 'ActivityTypeSign' ? 7 : undefined,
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
