import test from 'node:test';
import assert from 'node:assert/strict';
import { mesclar } from '../scripts/mesclar.js';
import { silverPalace } from '../scripts/fontes/silver-palace.js';
import { endfield } from '../scripts/fontes/endfield.js';
import { wuthering } from '../scripts/fontes/wuthering.js';
import { patchAtual } from '../js/conta.js';

const AGORA = Date.parse('2026-12-29T12:00Z');
const base = () => ({
  patch: { nome: '1.7', fim: '2027-01-07T06:00+08:00', previsto: true },
  eventos: [{ id: 'arena', nome: 'RISE! MEGA ARENA!', fim: '2027-01-07T06:00+08:00', valor: 1200, previsto: true }],
  endgame: [],
});

test('fonte sem prêmio corrige a data e mantém o valor cadastrado', () => {
  const dados = base();
  mesclar(dados, { eventos: [{ nome: 'Rise! Mega Arena', fim: '2027-01-08T04:00' }] }, AGORA);
  assert.deepEqual(dados.eventos.map(({ id, valor, fim, previsto }) => [id, valor, fim, previsto]), [['arena', 1200, '2027-01-08T04:00', undefined]]);
});

test('evento novo entra com valor a confirmar, e o ignorado não entra', () => {
  const dados = { ...base(), ignorar: ['Double Drops'] };
  const avisos = mesclar(dados, { eventos: [{ nome: 'New One', fim: '2027-01-08T04:00' }, { nome: 'Double Drops' }] }, AGORA);
  assert.deepEqual(avisos, ['novo: New One']);
  assert.equal(dados.eventos[1].valor, null);
});

test('data estranha e imagem sem https são descartadas', () => {
  const dados = base();
  mesclar(dados, { eventos: [{ nome: 'A', fim: 'soon' }, { nome: 'B', imagem: 'javascript:alert(1)' }] }, AGORA);
  assert.deepEqual(dados.eventos.map((e) => e.nome), ['RISE! MEGA ARENA!', 'B']);
  assert.equal(dados.eventos[1].imagem, undefined);
});

test('aviso do Silver Palace vira evento com prazo e prêmio', () => {
  const noticeContent = '<Title2>◇ Event Duration</>\n<Text>◆ From server launch until 2027/01/24 03:59:59 (server time).</>\n<Title2>◇ Event Rewards</>\n<Text>◆ Judgement Shot ×10</>\n<Title2>◇ Event Details</>';
  const aviso = (shortTitle, texto = noticeContent) => ({ contentList: [{ languageType: 'en_US', shortTitle, noticeContent: texto }] });
  const { eventos } = silverPalace.ler({ rsp: { ret: { data: [aviso('"Opening Sign In" Event Details'), aviso('Known Issues', 'Fixed until 2027/01/24 03:59:59 (server time).')] } } });
  assert.deepEqual(eventos, [{ nome: 'Opening Sign In', fim: '2027-01-24T03:59', valor: 0, tiros: 10 }]);
});

const MANUTENCAO = ['■ Update & Maintenance Time', 'Asia Server:', 'Nov. 25, 2026 at 06:00 – Nov. 25, 2026 at 12:00 (UTC+8)'];
const NOTAS = [
  ...MANUTENCAO,
  '■ New Events',
  "1. [Workers' Guards: Roll Call] Giveaway Event",
  '· Event Time: Dec. 16, 2026 at 12:00 (server time) – Before version update and maintenance',
  '2. [Sanity Supply] Limited-Time Event',
  '· Event Time:',
  'Asia Server:',
  'Dec. 9, 2026 at 04:00 – Dec. 16, 2026 at 04:00 (server time)',
  'Dec. 31, 2026 at 04:00 – Jan. 7, 2027 at 04:00 (server time)',
  'Americas / Europe Server:',
  'Dec. 31, 2026 at 04:00 – Jan. 6, 2027 at 17:00 (server time)',
  '· Event Details: earn [Oroberyl]×50',
  '3. [Roaming Wilderpaw] Sign-In Event',
  '· Event Time: After [Shrooms] version update – Dec. 23, 2026 at 11:59 (server time)',
  '4. [Honey Waffles] Narrative Event',
  '· Event Time: Throughout the [Shrooms] version',
  '■ Event & Gameplay Updates',
  '1. [Echoes of War] Permanent Challenge Mode Update',
  '○[Season of Wariness]',
  '· Season Update: Dec. 16, 2026 at 12:00 (server time) – Before version update and maintenance',
  '· Update Notes: claim rewards including [Oroberyl]×300.',
  '■ Events & Gameplay',
  '1. [Fixed Bug] text',
  '· Event Time: Throughout the version',
];

// Imita as duas respostas da API: a lista de notícias e a página de cada uma.
function lerEndfield(noticias, agora = AGORA) {
  const lista = { data: { list: noticias.map(({ title }, cid) => ({ cid, title })) } };
  const abrir = async (url) => {
    const { linhas } = noticias[url.match(/bulletin\/(\d+)/)[1]];
    return { data: { data: linhas.map((l) => `<p><span><strong>${l.replace(/&/g, '&amp;')}</strong></span></p>`).join('') } };
  };
  return endfield.ler(lista, base(), agora, abrir);
}

test('notícia do Endfield vira evento com prazo', async () => {
  const { eventos, patchFim } = await lerEndfield([{ title: 'Account Suspension Notice' }, { title: '[Shrooms] Version Update Notes', linhas: NOTAS }]);
  assert.equal(patchFim, undefined);
  assert.deepEqual(eventos.map((e) => [e.nome, e.inicio, e.fim, e.previsto, e.valor]), [
    ["Workers' Guards: Roll Call", '2026-12-16T12:00', '2027-01-07T06:00+08:00', true, undefined],
    ['Sanity Supply', '2026-12-31T04:00', '2027-01-06T17:00', undefined, undefined],
    ['Honey Waffles', '2026-11-25T12:00+08:00', '2027-01-07T06:00+08:00', true, undefined],
    ['Echoes of War: Season of Wariness', '2026-12-16T12:00', '2027-01-07T06:00+08:00', true, 300],
  ]);
});

test('aviso de manutenção do Endfield confirma o fim do patch', async () => {
  const { eventos, patchFim } = await lerEndfield([
    { title: "[The Pallid's End] Version Pre-Download & Update Notice", linhas: ['▼// Version Maintenance Time', 'Asia server: Jan. 8, 2027 at 06:00 – Jan. 8, 2027 at 12:00 (UTC+8)'] },
    { title: '[Shrooms] Version Update Notes', linhas: NOTAS },
  ]);
  assert.equal(patchFim, '2027-01-08T06:00+08:00');
  assert.deepEqual([eventos[0].fim, eventos[0].previsto], ['2027-01-08T06:00+08:00', undefined]);
});

test('notas da versão seguinte do Endfield entram sem data de fim', async () => {
  const { eventos } = await lerEndfield([{ title: '[Shrooms] Version Update Notes', linhas: NOTAS }], Date.parse('2026-11-24T12:00Z'));
  const waffles = eventos.find((e) => e.nome === 'Honey Waffles');
  assert.deepEqual([waffles.fim, waffles.semData], [undefined, true]);
});

test('Endfield sem as notas da versão dá erro em vez de apagar', async () => {
  await assert.rejects(lerEndfield([{ title: 'Account Suspension Notice' }]), /sem as notas/);
});

test('acabou o patch, segue pro próximo com data estimada', () => {
  const p = patchAtual({ ...base(), proximos: [{ nome: '2.0' }] }, 8, Date.parse('2027-01-10T00:00Z'));
  assert.equal(p.nome, '2.0');
  assert.equal(p.previsto, true);
  assert.equal(p.fim, Date.parse('2027-02-18T06:00+08:00'));
});

test('prêmio da fonte preenche o vazio, mas não troca o que já foi conferido', () => {
  const dados = base();
  dados.eventos.push({ id: 'vazio', nome: 'Vazio', valor: null });
  const avisos = mesclar(dados, { eventos: [{ nome: 'RISE! MEGA ARENA!', valor: 900 }, { nome: 'Vazio', valor: 300 }] }, AGORA);
  assert.deepEqual(dados.eventos.map((e) => e.valor), [1200, 300]);
  assert.deepEqual(avisos, ['prêmio diferente em RISE! MEGA ARENA!: aqui 1200 + 0, na fonte 900 + 0']);
});

test('prêmio do Wuthering sai da seção Total Rewards', () => {
  const pagina = `<li><a href="#Total_Rewards">Total Rewards</a></li><h2><span id="Total_Rewards">Total Rewards</span></h2>
    <p>December 22, 2026 10:00 UTC+8</p><div><span>1,200</span> <a>Astrite</a></div><div>? <a>Modifier</a></div><div>5 <a>Radiant Tide</a></div><h2>Stages</h2><p>60 Astrite</p>`;
  assert.deepEqual(wuthering.premio(pagina, { inicio: '2026-12-22T11:00+08:00' }), { valor: 1200, tiros: 5 });
  assert.deepEqual(wuthering.premio(pagina, { inicio: '2027-08-28T10:00' }), {});
  assert.equal(wuthering.premio('<h2>Duration</h2><p>2026/12/22, earn Astrite rewards</p>', { inicio: '2026-12-22T11:00' }).valor, undefined);
});

test('prêmio do Endfield sai da seção Rewards', () => {
  assert.equal(endfield.premio('<h2>Rewards</h2><ul><li>Oroberyl <b>×1200</b></li></ul><h2>More</h2>').valor, 1200);
});

test('item pago do Silver Palace não vira prêmio', () => {
  const noticeContent = '◇ Event Duration\n◆ From launch until 2027/02/17 03:59:59 (server time).\n◇ Reward Details\n◆ Reactor Crystal ×680';
  const data = [{ contentList: [{ languageType: 'en_US', shortTitle: '"Truthfinder\'s Warrant" Details', noticeContent }] }];
  assert.deepEqual(silverPalace.ler({ rsp: { ret: { data } } }).eventos, []);
});
