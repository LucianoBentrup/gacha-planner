import { quantidade } from '../premios.js';

// Avisos de dentro do jogo, arquivados pelo daydreamer-json.
const URL_AVISOS =
  'https://raw.githubusercontent.com/daydreamer-json/silver-palace-api-archive/archive/output/api/game/notice/NA/latest.json';

const PRAZO = /(?:until|before) (\d{4})\/(\d\d)\/(\d\d),? (\d\d:\d\d)(?::\d\d)? \((server time|UTC\+8)\)/i;

function evento(texto, titulo) {
  const prazo = texto.match(PRAZO);
  // Passe e pacote pago usam outros títulos de seção, então ficam de fora.
  const premios = texto.split('◇').find((parte) => /^\s*(Event Rewards|Issued Items)/.test(parte)) ?? '';
  const quantos = (item) => quantidade(premios.match(new RegExp(`${item} ×([\\d,]+)`)));
  const valor = quantos('Reactor Crystal');
  const tiros = quantos('Judgement Shot');

  const nome = titulo.match(/^"(.+)" Event Details$/)?.[1] ?? ((valor || tiros) && titulo);
  if (!nome || !prazo) return null;

  const [, ano, mes, dia, hora, fuso] = prazo;
  return {
    nome,
    fim: `${ano}-${mes}-${dia}T${hora}${fuso === 'UTC+8' ? '+08:00' : ''}`,
    valor: valor ?? (tiros && 0),
    tiros,
    login: Number(texto.match(/(\d+) cumulative days of logins/)?.[1]) || undefined,
  };
}

export const silverPalace = {
  url: URL_AVISOS,
  ler: ({ rsp }) => ({
    eventos: rsp.ret.data
      .map((aviso) => aviso.contentList.find((c) => c.languageType === 'en_US'))
      .map((aviso) => aviso && evento(aviso.noticeContent.replace(/<[^>]*>/g, ''), aviso.shortTitle))
      .filter(Boolean),
  }),
};
