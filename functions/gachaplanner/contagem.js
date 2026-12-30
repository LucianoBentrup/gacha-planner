import { diaDe, periodosDe, somarDias } from '../../js/periodos.js';

const VISITA = /^(abriu|usou)$/;
const EVENTO = /^(zzz|hsr|silver-palace|endfield|wuthering-waves)\/[\p{L}\p{N}_.@-]{1,80}$/u;
const POR_PEDIDO = 50;
const POR_DIA = 2000;

const TABELAS = [
  'CREATE TABLE IF NOT EXISTS contagem (periodo TEXT, item TEXT, quem TEXT, PRIMARY KEY (periodo, item, quem)) WITHOUT ROWID',
  'CREATE TABLE IF NOT EXISTS contagem_segredo (periodo TEXT PRIMARY KEY, segredo TEXT, fim TEXT, pedidos INTEGER DEFAULT 0)',
  'CREATE TABLE IF NOT EXISTS contagem_total (periodo TEXT, item TEXT, total INTEGER, PRIMARY KEY (periodo, item)) WITHOUT ROWID',
];

const VENCIDOS = 'periodo IN (SELECT periodo FROM contagem_segredo WHERE fim <= ?1)';

// Do período que acabou fica só o total. Sem o segredo não dá pra testar IP por IP até achar de quem era o código.
const FECHAR = [
  `INSERT INTO contagem_total SELECT periodo, item, COUNT(*) FROM contagem WHERE ${VENCIDOS} GROUP BY periodo, item
   ON CONFLICT DO UPDATE SET total = total + excluded.total`,
  `DELETE FROM contagem WHERE ${VENCIDOS}`,
  'DELETE FROM contagem_segredo WHERE fim <= ?1',
];

export const fecharVencidos = (banco, hoje) =>
  banco.batch([...TABELAS.map((sql) => banco.prepare(sql)), ...FECHAR.map((sql) => banco.prepare(sql).bind(hoje))]);

const responder = (status) => new Response(null, { status });

// Em IPv6 a segunda metade muda sozinha todo dia no mesmo aparelho.
export function rede(ip) {
  if (!ip.includes(':')) return ip;
  const [antes, depois] = ip.split('::').map((lado) => lado.split(':'));
  const zeros = depois ? Array(8 - antes.length - depois.length).fill('0') : [];
  return [...antes, ...zeros, ...(depois ?? [])].slice(0, 4).join(':');
}

async function misturar(segredo, texto) {
  const bytes = (t) => new TextEncoder().encode(t);
  const chave = await crypto.subtle.importKey('raw', bytes(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const saida = new Uint8Array(await crypto.subtle.sign('HMAC', chave, bytes(texto)));
  return [...saida].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function abrirPeriodos(banco, hoje, { dia, semana, mes }) {
  const proximoMes = `${somarDias(`${hoje.slice(0, 7)}-28`, 4).slice(0, 7)}-01`;
  const fins = [[dia, somarDias(hoje, 1)], [semana, somarDias(semana.slice(-10), 7)], [mes, proximoMes]];
  await banco.batch(
    fins.map(([periodo, fim]) =>
      banco
        .prepare('INSERT OR IGNORE INTO contagem_segredo (periodo, segredo, fim) VALUES (?1, ?2, ?3)')
        .bind(periodo, crypto.randomUUID(), fim),
    ),
  );
  const { pedidos } = await banco
    .prepare('UPDATE contagem_segredo SET pedidos = pedidos + 1 WHERE periodo = ?1 RETURNING pedidos')
    .bind(dia)
    .first();
  const { results } = await banco
    .prepare('SELECT periodo, segredo FROM contagem_segredo WHERE periodo IN (?1, ?2, ?3)')
    .bind(dia, semana, mes)
    .all();
  return { pedidos, segredos: Object.fromEntries(results.map(({ periodo, segredo }) => [periodo, segredo])) };
}

export async function onRequestPost({ request, env }) {
  if (!env.BANCO) return responder(404);
  if (request.headers.get('Origin') !== new URL(request.url).origin) return responder(403);

  const corpo = await request.json().catch(() => null);
  if (!Array.isArray(corpo?.itens) || corpo.itens.length > POR_PEDIDO) return responder(400);
  const hoje = diaDe(Date.now());
  const periodos = periodosDe(hoje);
  const itens = corpo.itens
    .map((texto) => /^([^/]+)\/(.+)$/.exec(texto)?.slice(1) ?? [])
    .filter(([periodo, item]) => (Object.values(periodos).includes(periodo) && VISITA.test(item)) || (periodo === periodos.mes && EVENTO.test(item)));
  if (!itens.length) return responder(400);

  await fecharVencidos(env.BANCO, hoje);
  const { pedidos, segredos } = await abrirPeriodos(env.BANCO, hoje, periodos);
  // O teto evita que alguém encha o banco.
  if (pedidos > POR_DIA) return responder(429);

  const pessoa = `${rede(request.headers.get('CF-Connecting-IP') ?? '')}|${request.headers.get('User-Agent')}`;
  // O item entra na mistura pra não dar pra juntar tudo que a mesma pessoa fez.
  const linhas = await Promise.all(
    itens.map(async ([periodo, item]) => [periodo, item, await misturar(segredos[periodo], `${item}|${pessoa}`)]),
  );
  await env.BANCO.prepare('INSERT OR IGNORE INTO contagem SELECT value ->> 0, value ->> 1, value ->> 2 FROM json_each(?1)')
    .bind(JSON.stringify(linhas))
    .run();
  return responder(204);
}
