import { quantidade } from '../premios.js';

// Avisos de dentro do jogo, arquivados pelo daydreamer-json.
const URL_AVISOS =
  'https://raw.githubusercontent.com/daydreamer-json/silver-palace-api-archive/archive/output/api/game/notice/NA/latest.json';

const PRAZO = /(?:until|before) (\d{4})\/(\d\d)\/(\d\d),? (\d\d:\d\d)(?::\d\d)? \((server time|UTC\+8)\)/i;

function lerPrazo(texto) {
  const [, ano, mes, dia, hora, fuso] = texto.match(PRAZO) ?? [];
  return ano && `${ano}-${mes}-${dia}T${hora}${fuso === 'UTC+8' ? '+08:00' : ''}`;
}

function banner(texto, titulo) {
  if (!/^Limited-Time (Repertoire|Monologue)/.test(titulo)) return null;
  const [, tipo, nome] = texto.match(/limited 5-star (character|Motive) "([^"]+)"/i) ?? [];
  const fim = lerPrazo(texto);
  return nome && fim ? { nome, ...(tipo === 'Motive' && { arma: true }), fim } : null;
}

function evento(texto, titulo) {
  const fim = lerPrazo(texto);
  // Passe e pacote pago usam outros títulos de seção, então ficam de fora.
  const premios = texto.split('◇').find((parte) => /^\s*(Event Rewards|Issued Items)/.test(parte)) ?? '';
  const quantos = (item) => quantidade(premios.match(new RegExp(`${item} ×([\\d,]+)`)));
  const valor = quantos('Reactor Crystal');
  const tiros = quantos('Judgement Shot');

  const nome = titulo.match(/^"(.+)" Event Details$/)?.[1] ?? ((valor || tiros) && titulo);
  if (!nome || !fim) return null;

  // Sorteio de skin até tem tiro no meio, mas a chave é comprada.
  const sorteio = texto.includes('◇ Prize Pool');
  return {
    nome,
    fim,
    ...(sorteio && { sorteio }),
    valor: valor ?? ((tiros || sorteio) && 0),
    tiros,
    login: Number(texto.match(/(\d+) cumulative days of logins/)?.[1]) || undefined,
  };
}

function passe(texto, titulo) {
  if (titulo !== '"Truthfinder\'s Warrant" Details') return null;
  const id = texto.match(/From the Version ([\d.]+) update/)?.[1];
  const fim = lerPrazo(texto);
  return id && fim ? { id, fim } : null;
}

export const silverPalace = {
  url: URL_AVISOS,
  ler({ rsp }) {
    const avisos = rsp.ret.data
      .map((aviso) => aviso.contentList.find((c) => c.languageType === 'en_US'))
      .filter(Boolean)
      .map(({ noticeContent, shortTitle }) => [noticeContent.replace(/<[^>]*>/g, ''), shortTitle]);
    // O aviso da temporada passada pode continuar no arquivo.
    const temporada = avisos.map((aviso) => passe(...aviso)).filter(Boolean).sort((a, b) => b.fim.localeCompare(a.fim))[0];
    return {
      eventos: avisos.map((aviso) => evento(...aviso)).filter(Boolean),
      banners: avisos.map((aviso) => banner(...aviso)).filter(Boolean),
      ...(temporada && { passe: temporada }),
    };
  },
};
