import { JOGOS } from '../../js/jogos.js';
import { diaDe, periodosDe, somarDias } from '../../js/periodos.js';
import { fecharVencidos } from './contagem.js';

const ESTILO = `
  :root { color-scheme: light dark; }
  body { max-width: 640px; margin: 0 auto; padding: 24px 20px 48px; font: 16px/1.45 system-ui, sans-serif; }
  h1 { margin: 0 0 16px; font-size: 22px; }
  .resumo { display: grid; grid-template-columns: repeat(3, 1fr); gap: 16px; margin-bottom: 24px; }
  .resumo b { display: block; font-size: 40px; line-height: 1.1; }
  .resumo small { display: block; }
  summary { padding: 12px 0; font-size: 18px; font-weight: 600; cursor: pointer; }
  h2 { margin: 20px 0 4px; font-size: 16px; }
  ul { margin: 0; padding: 0; list-style: none; }
  li { display: flex; justify-content: space-between; gap: 16px; padding: 6px 0; border-bottom: 1px solid light-dark(#ddd, #3a3a3a); }
  p, small { color: light-dark(#555, #b0b0b0); }`;

const limpar = (texto) => String(texto).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const nomeDoMes = (mes) => new Date(`${mes}-01T12:00Z`).toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });

async function lerTotais(banco) {
  const { results } = await banco
    .prepare(
      `SELECT periodo, item, SUM(total) AS total FROM (
         SELECT periodo, item, total FROM contagem_total
         UNION ALL SELECT periodo, item, COUNT(*) FROM contagem GROUP BY periodo, item
       ) GROUP BY periodo, item ORDER BY periodo DESC, total DESC, item`,
    )
    .all();
  return results;
}

async function nomesDosEventos(env, url) {
  const nomes = {};
  for (const { id } of JOGOS) {
    const dados = await env.ASSETS.fetch(new URL(`dados/${id}.json`, url)).then((r) => r.json(), () => null);
    for (const evento of [...(dados?.eventos ?? []), ...(dados?.endgame ?? [])]) nomes[`${id}/${evento.id}`] = evento.nome;
  }
  return nomes;
}

function resumo(linhas, hoje) {
  const total = (periodo, item) => linhas.find((linha) => linha.periodo === periodo && linha.item === item)?.total ?? 0;
  const agora = periodosDe(hoje);
  const segunda = agora.semana.slice(-10);
  const colunas = [
    ['Hoje', agora.dia, 'Ontem', `dia ${somarDias(hoje, -1)}`],
    ['Esta semana', agora.semana, 'Semana passada', `semana ${somarDias(segunda, -7)}`],
    ['Este mês', agora.mes, 'Mês passado', periodosDe(somarDias(`${hoje.slice(0, 7)}-01`, -1)).mes],
  ];
  return colunas
    .map(
      ([nome, periodo, nomeAntes, antes]) => `<div>${nome}<b>${total(periodo, 'usou')}</b>
      <small>${nomeAntes}: ${total(antes, 'usou')}</small><small>Só abriram: ${Math.max(0, total(periodo, 'abriu') - total(periodo, 'usou'))}</small></div>`,
    )
    .join('');
}

function blocoDoMes(mes, linhas, nomes, aberto) {
  const jogos = JOGOS.map((jogo) => {
    const eventos = linhas.filter(({ item }) => item.startsWith(`${jogo.id}/`));
    if (!eventos.length) return '';
    const lista = eventos.map(({ item, total }) => {
      // O endgame que repete leva a data da rodada depois do @.
      const [chave, rodada] = item.split('@');
      const data = rodada ? ` <small>${limpar(`${rodada.slice(8)}/${rodada.slice(5, 7)}`)}</small>` : '';
      return `<li><span>${limpar(nomes[chave] ?? chave)}${data}</span><b>${total}</b></li>`;
    });
    return `<h2>${jogo.nome}</h2><ul>${lista.join('')}</ul>`;
  });
  return `<details ${aberto ? 'open' : ''}>
    <summary>Eventos feitos em ${nomeDoMes(mes)}</summary>
    ${jogos.join('') || '<p>Nenhum evento marcado.</p>'}
  </details>`;
}

export async function onRequestGet({ request, env }) {
  const { searchParams } = new URL(request.url);
  if (!env.BANCO || !env.CHAVE_NUMEROS || searchParams.get('chave') !== env.CHAVE_NUMEROS) return new Response(null, { status: 404 });

  const hoje = diaDe(Date.now());
  await fecharVencidos(env.BANCO, hoje);
  const linhas = await lerTotais(env.BANCO);
  const nomes = await nomesDosEventos(env, request.url);
  const meses = [...new Set(linhas.map(({ periodo }) => periodo))].filter((periodo) => periodo.startsWith('mes '));

  const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <title>Números do Gacha Planner</title>
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <style>${ESTILO}</style>
</head>
<body>
  <h1>Pessoas usando o Gacha Planner</h1>
  <div class="resumo">${resumo(linhas, hoje)}</div>
  ${meses.map((mes, i) => blocoDoMes(mes.slice(4), linhas.filter(({ periodo }) => periodo === mes), nomes, i === 0)).join('')}
  <p><small>Usar é ter pelo menos um jogo ligado. Conta navegadores: quem usa no PC e no celular aparece duas vezes.</small></p>
</body>
</html>`;
  return new Response(html, {
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex',
    },
  });
}
