import { patchAtual } from '../../js/conta.js';
import { instante } from '../../js/tempo.js';
import { paraLinhas, quantidade, secao } from '../premios.js';

const API = 'https://web-news.gryphline.com/api/bulletin';
const CANAL = 'lang=en-us&code=arknights_endfield_official';

const TITULO = /^\[(.+)\] Version (Update Notes|Pre-Download & Update Notice)$/;
const DATA = /([A-Z][a-z]{2})[a-z]*\.? (\d{1,2}), (\d{4}) at (\d{1,2}:\d\d)/g;

const datas = (texto = '') =>
  [...texto.matchAll(DATA)].map(([, mes, dia, ano, hora]) => new Date(`${mes} ${dia}, ${ano} ${hora} UTC`).toISOString().slice(0, 16));

function manutencao(linhas) {
  const secaoDela = linhas.slice(linhas.findIndex((l) => /Maintenance Time/i.test(l)));
  const [inicio, fim] = datas(secaoDela.find((l) => l.includes('(UTC+8)')));
  if (!fim) throw new Error('notícia sem horário de manutenção');
  return { inicio: `${inicio}+08:00`, abre: `${fim}+08:00` };
}

// "A – B", onde A pode ser "After ... version update" e B pode ser "Before version update".
function prazo(linha, abre) {
  if (/Throughout/.test(linha)) return { inicio: abre, ateOFim: true };
  const [de, ate = ''] = linha.split(' – ');
  const inicio = datas(de)[0] ?? (/version update/.test(de) ? abre : undefined);
  const [fim] = datas(ate);
  const ateOFim = /version update/.test(ate);
  return fim || ateOFim ? { inicio, fim, ateOFim } : null;
}

function lerNotas(linhas, abre) {
  const eventos = [];
  let dentro, endgame, grupo, evento, lendoPrazo;
  const abrir = (nome) => eventos.push((evento = { nome, endgame, prazos: [] }));

  for (const linha of linhas) {
    if (linha.startsWith('■')) {
      endgame = /^■ ?Events? & Gameplay Updates/.test(linha);
      dentro = endgame || /^■ ?New Events/.test(linha);
      evento = null;
      continue;
    }
    if (!dentro) continue;

    const item = linha.match(/^\d+\. ?\[([^\]]+)\]/);
    const temporada = linha.match(/^○ ?\[([^\]]+)\]/);
    const avulso = endgame && linha.match(/^\[([^\]]+)\] limited-time/);
    if (item) abrir((grupo = item[1]));
    else if (temporada) abrir(`${grupo}: ${temporada[1]}`);
    else if (avulso) abrir(avulso[1]);
    if (!evento) continue;

    const campo = linha.match(/^· ?([^:]+):/);
    if (campo) lendoPrazo = ['Event Time', 'Season Update'].includes(campo[1]);
    const lido = lendoPrazo && prazo(linha, abre);
    if (lido) evento.prazos.push(lido);
    if (endgame) evento.valor ??= quantidade(linha.match(/\[Oroberyls?\] ?×([\d,]+)/));
  }
  return eventos;
}

// Os "Issue" dessa mesma seção são de arma e não gastam pull.
function lerBanners(linhas, abre) {
  const banners = [];
  let dentro;
  for (const linha of linhas) {
    if (linha.startsWith('■')) dentro = /^■ ?New Headhunting/.test(linha);
    if (!dentro) continue;
    if (/^\d+\. ?\[/.test(linha)) banners.push({});
    const banner = banners.at(-1);
    if (!banner) continue;
    banner.nome ??= linha.match(/Rate-UP 6★ operator \[([^\]]+)\]/i)?.[1];
    if (/^· ?Availability:/.test(linha)) banner.prazo = prazo(linha, abre);
  }
  return banners.filter((b) => b.nome && b.prazo);
}

const pagina = (nome) => {
  const slug = nome.toLowerCase().replace(/['’]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `https://endsync.vercel.app/events/${slug}/`;
};

// As datas são da notícia oficial. Ela quase nunca diz quanto Oroberyl o evento dá, o EndSync diz.
export const endfield = {
  url: `${API}?${CANAL}&page=1&pageSize=20`,
  async ler({ data }, dados, agora, abrirJson) {
    const versoes = [];
    for (const { cid, title } of data.list) {
      const [, nome, tipo] = title.trim().match(TITULO) ?? [];
      if (!nome) continue;
      const linhas = paraLinhas((await abrirJson(`${API}/${cid}?${CANAL}`)).data.data);
      versoes.push({ ...manutencao(linhas), linhas: tipo === 'Update Notes' ? linhas : [] });
    }
    if (!versoes.some((v) => v.linhas.length)) throw new Error('sem as notas da versão');

    const patchFim = versoes.map((v) => v.inicio).find((inicio) => Date.parse(inicio) > agora);
    const fimDaVersao = patchFim ?? new Date(patchAtual(dados, 8, agora).fim + 8 * 3600e3).toISOString().slice(0, 16) + '+08:00';

    const eventos = versoes.flatMap(({ inicio, abre, linhas }) => {
      const futura = Date.parse(inicio) > agora;
      return lerNotas(linhas, abre).flatMap(({ nome, endgame, valor, prazos }) => {
        // Evento que abre duas vezes, ou em hora diferente por servidor: vale o próximo prazo a fechar.
        const [atual] = prazos
          .map((p) => ({ ...p, fim: p.ateOFim && !futura ? fimDaVersao : p.fim }))
          .filter((p) => !p.fim || instante(p.fim, 8) > agora)
          .sort((a, b) => (a.fim ?? '').localeCompare(b.fim ?? ''));
        if (!atual) return [];
        return {
          nome,
          inicio: atual.inicio,
          fim: atual.fim,
          semData: !atual.fim || undefined,
          previsto: (atual.ateOFim && !patchFim) || undefined,
          endgame,
          valor,
          pagina: pagina(nome),
        };
      });
    });
    const banners = versoes.flatMap(({ inicio, abre, linhas }) => {
      const futura = Date.parse(inicio) > agora;
      return lerBanners(linhas, abre).map((b) => ({
        nome: b.nome,
        inicio: b.prazo.inicio,
        fim: b.prazo.ateOFim && !futura ? fimDaVersao : b.prazo.fim,
        previsto: (b.prazo.ateOFim && !patchFim) || undefined,
      }));
    });
    return { eventos, banners, patchFim };
  },
  premio: (html) => ({ valor: quantidade(secao(html, 'Rewards').match(/Oroberyl × ?([\d,]+)/)) }),
};
