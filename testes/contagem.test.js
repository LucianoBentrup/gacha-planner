import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { onRequestPost, rede } from '../functions/gachaplanner/contagem.js';
import { onRequestGet } from '../functions/gachaplanner/numeros.js';
import { diaDe, periodosDe } from '../js/periodos.js';

function bancoFalso() {
  const db = new DatabaseSync(':memory:');
  const preparar = (sql, valores = []) => ({
    bind: (...novos) => preparar(sql, novos),
    run: async () => ({ meta: { changes: Number(db.prepare(sql).run(...valores).changes) } }),
    all: async () => ({ results: db.prepare(sql).all(...valores) }),
    first: async () => db.prepare(sql).get(...valores) ?? null,
  });
  return {
    prepare: (sql) => preparar(sql),
    batch: async (lista) => {
      for (const comando of lista) await comando.run();
    },
    ler: (sql) => db.prepare(sql).all().map((linha) => ({ ...linha })),
  };
}

const CASA = { ip: '203.0.113.7', navegador: 'Firefox' };
const QUARTA = Date.parse('2026-12-30T15:00Z');

const enviar = (BANCO, itens, { ip, navegador } = CASA, origem = 'https://x.test') =>
  onRequestPost({
    env: { BANCO },
    request: new Request('https://x.test/gachaplanner/contagem', {
      method: 'POST',
      headers: { Origin: origem, 'CF-Connecting-IP': ip, 'User-Agent': navegador },
      body: JSON.stringify({ itens }),
    }),
  });

const usou = () => Object.values(periodosDe(diaDe(Date.now()))).map((periodo) => `${periodo}/usou`);

const contados = (BANCO) =>
  Object.fromEntries(BANCO.ler('SELECT periodo, item, COUNT(*) AS n FROM contagem GROUP BY periodo, item').map(({ periodo, item, n }) => [`${periodo}/${item}`, n]));

const fechados = (BANCO) =>
  Object.fromEntries(BANCO.ler('SELECT periodo, item, total FROM contagem_total').map(({ periodo, item, total }) => [`${periodo}/${item}`, total]));

const relogio = (t, agora) => t.mock.timers.enable({ apis: ['Date'], now: agora });

test('o dia vira em São Paulo e a semana começa na segunda', () => {
  assert.equal(diaDe(Date.parse('2027-01-01T02:59Z')), '2026-12-31');
  assert.equal(diaDe(Date.parse('2027-01-01T03:00Z')), '2027-01-01');
  assert.deepEqual(periodosDe('2027-01-03'), { dia: 'dia 2027-01-03', semana: 'semana 2026-12-28', mes: 'mes 2027-01' });
  assert.equal(periodosDe('2027-01-04').semana, 'semana 2027-01-04');
});

test('a mesma pessoa conta uma vez, e outra rede ou outro navegador conta de novo', async (t) => {
  relogio(t, QUARTA);
  const BANCO = bancoFalso();
  for (let i = 0; i < 3; i++) assert.equal((await enviar(BANCO, [...usou(), 'mes 2026-12/zzz/5000175'])).status, 204);
  assert.deepEqual(contados(BANCO), {
    'dia 2026-12-30/usou': 1, 'semana 2026-12-28/usou': 1, 'mes 2026-12/usou': 1, 'mes 2026-12/zzz/5000175': 1,
  });
  await enviar(BANCO, usou(), { ...CASA, ip: '198.51.100.4' });
  await enviar(BANCO, usou(), { ...CASA, navegador: 'Chrome' });
  assert.equal(contados(BANCO)['mes 2026-12/usou'], 3);
});

test('IPv6 vale pela rede, porque o resto muda no mesmo aparelho', () => {
  assert.equal(rede('2001:db8:1:2:aaaa:bbbb:cccc:dddd'), rede('2001:db8:1:2::9'));
  assert.notEqual(rede('2001:db8:1:2::9'), rede('2001:db8:1:3::9'));
  assert.equal(rede('2001:db8::9'), '2001:db8:0:0');
  assert.equal(rede('203.0.113.7'), '203.0.113.7');
});

test('não grava IP nem navegador, e o código muda em cada período e item', async (t) => {
  relogio(t, QUARTA);
  const BANCO = bancoFalso();
  await enviar(BANCO, [...usou(), 'mes 2026-12/abriu']);
  const gravado = JSON.stringify([BANCO.ler('SELECT * FROM contagem'), BANCO.ler('SELECT * FROM contagem_segredo')]);
  assert.ok(!gravado.includes(CASA.ip) && !gravado.includes(CASA.navegador));
  assert.equal(new Set(BANCO.ler('SELECT quem FROM contagem').map(({ quem }) => quem)).size, 4);
  assert.equal(new Set(BANCO.ler('SELECT segredo FROM contagem_segredo').map(({ segredo }) => segredo)).size, 3);
});

test('a semana que cruza o ano conta a pessoa uma vez, e cada período fecha na sua hora', async (t) => {
  relogio(t, QUARTA);
  const BANCO = bancoFalso();
  await enviar(BANCO, usou());
  await enviar(BANCO, usou(), { ...CASA, navegador: 'Chrome' });

  t.mock.timers.setTime(Date.parse('2027-01-01T15:00Z'));
  await enviar(BANCO, usou());
  assert.deepEqual(contados(BANCO), { 'dia 2027-01-01/usou': 1, 'semana 2026-12-28/usou': 2, 'mes 2027-01/usou': 1 });
  assert.deepEqual(fechados(BANCO), { 'dia 2026-12-30/usou': 2, 'mes 2026-12/usou': 2 });

  t.mock.timers.setTime(Date.parse('2027-01-04T15:00Z'));
  await enviar(BANCO, usou());
  assert.equal(fechados(BANCO)['semana 2026-12-28/usou'], 2);
  assert.deepEqual(
    BANCO.ler('SELECT periodo FROM contagem_segredo ORDER BY periodo').map(({ periodo }) => periodo),
    ['dia 2027-01-04', 'mes 2027-01', 'semana 2027-01-04'],
  );
});

test('recusa outro site, lista grande, período que não é o de agora e item que não existe', async (t) => {
  relogio(t, QUARTA);
  const BANCO = bancoFalso();
  assert.equal((await enviar(undefined, usou())).status, 404);
  assert.equal((await enviar(BANCO, usou(), CASA, 'https://y.test')).status, 403);
  const errados = ['abriu', 'mes 2026-11/usou', 'dia 2026-12-30/zzz/1', 'mes 2026-12/xadrez/1', 'mes 2026-12/zzz/<b>', 'mes 2026-12/', {}, null];
  for (const itens of [undefined, 'abriu', [], errados, Array(51).fill(usou()[0])]) {
    assert.equal((await enviar(BANCO, itens)).status, 400);
  }
  await enviar(BANCO, ['mes 2026-12/usou', ...errados]);
  assert.deepEqual(contados(BANCO), { 'mes 2026-12/usou': 1 });
});

test('passou do teto do dia, para de gravar até o dia seguinte', async (t) => {
  relogio(t, QUARTA);
  const BANCO = bancoFalso();
  await enviar(BANCO, usou());
  await BANCO.prepare("UPDATE contagem_segredo SET pedidos = 2000 WHERE periodo LIKE 'dia%'").run();
  assert.equal((await enviar(BANCO, usou())).status, 429);
  t.mock.timers.setTime(QUARTA + 864e5);
  assert.equal((await enviar(BANCO, usou())).status, 204);
});

test('os números só abrem com a chave e comparam com o período anterior', async (t) => {
  relogio(t, QUARTA - 864e5);
  const BANCO = bancoFalso();
  const ASSETS = { fetch: async (url) => Response.json({ eventos: url.pathname.includes('/zzz') ? [{ id: '1', nome: 'Chá & <Festa>' }] : [], endgame: [] }) };
  const abrir = (env, busca) => onRequestGet({ env: { BANCO, ASSETS, ...env }, request: new Request(`https://x.test/gachaplanner/numeros${busca}`) });
  const pagina = async () => (await abrir({ CHAVE_NUMEROS: 'certa' }, '?chave=certa')).text();

  assert.equal((await abrir({}, '')).status, 404);
  assert.equal((await abrir({}, '?chave=undefined')).status, 404);
  assert.equal((await abrir({ CHAVE_NUMEROS: 'certa' }, '')).status, 404);
  assert.equal((await abrir({ CHAVE_NUMEROS: 'certa' }, '?chave=errada')).status, 404);
  assert.match(await pagina(), /Hoje<b>0<\/b>/);

  for (const navegador of ['a', 'b', 'c']) await enviar(BANCO, usou(), { ...CASA, navegador });
  t.mock.timers.setTime(QUARTA);
  await enviar(BANCO, [...usou(), 'dia 2026-12-30/abriu', 'mes 2026-12/zzz/1', 'mes 2026-12/hsr/sumiu', 'mes 2026-12/hsr/moc@2026-12-20'], { ...CASA, navegador: 'a' });
  await enviar(BANCO, ['dia 2026-12-30/abriu'], { ...CASA, navegador: 'd' });

  const html = await pagina();
  assert.match(html, /Hoje<b>1<\/b>\s*<small>Ontem: 3<\/small><small>Só abriram: 1</);
  assert.match(html, /Esta semana<b>3<\/b>/);
  assert.match(html, /Este mês<b>3<\/b>/);
  assert.match(html, /Chá &#38; &#60;Festa&#62;<\/span><b>1</);
  assert.match(html, /hsr\/sumiu/);
  assert.match(html, /hsr\/moc <small>20\/12/);
});

test('no navegador: manda só o que falta, não mexe nas marcações e aguenta falha', async (t) => {
  relogio(t, QUARTA);
  const marcas = {
    'zzz/1': { estado: 'feito', em: QUARTA },
    'zzz/2': { estado: 'pulado', em: QUARTA },
    'zzz/3': { estado: 'feito', em: Date.parse('2026-11-20T12:00Z') },
  };
  const salvo = (mais) => JSON.stringify({ versao: 1, idioma: 'pt', jogos: { zzz: { ativo: true } }, marcas: { ...marcas, ...mais } });
  const guardado = new Map([['gacha-companion', salvo()]]);
  const enviados = [];
  let resposta = async () => new Response(null, { status: 500 });
  let aoSair;
  globalThis.localStorage = { getItem: (chave) => guardado.get(chave) ?? null, setItem: (chave, valor) => guardado.set(chave, valor) };
  globalThis.document = { visibilityState: 'hidden', addEventListener: (_, funcao) => (aoSair = funcao) };
  t.mock.method(globalThis, 'fetch', (_, { body }) => (enviados.push(JSON.parse(body).itens), resposta()));
  const sair = async () => (aoSair(), new Promise(setImmediate));
  const visita = (...periodos) => periodos.flatMap((periodo) => [`${periodo}/abriu`, `${periodo}/usou`]);

  await import('../js/contagem.js');
  await new Promise(setImmediate);
  resposta = () => Promise.reject(new TypeError('sem rede'));
  await sair();
  resposta = async () => new Response(null, { status: 204 });
  await sair();
  await sair();
  assert.deepEqual(enviados, Array(3).fill([...visita('dia 2026-12-30', 'semana 2026-12-28', 'mes 2026-12'), 'mes 2026-12/zzz/1']));

  const comMais = salvo({ 'zzz/4': { estado: 'feito', em: QUARTA } });
  guardado.set('gacha-companion', comMais);
  await sair();
  assert.deepEqual(enviados.at(-1), ['mes 2026-12/zzz/4']);

  t.mock.timers.setTime(QUARTA + 864e5);
  await sair();
  await sair();
  assert.deepEqual(enviados.slice(4), [visita('dia 2026-12-31')]);

  t.mock.timers.setTime(QUARTA + 2 * 864e5);
  await sair();
  assert.deepEqual(enviados.at(-1), visita('dia 2027-01-01', 'mes 2027-01'));
  assert.equal(guardado.get('gacha-companion'), comMais);
  assert.equal(JSON.parse(guardado.get('gacha-planner-contagem')).length, 6);
});
