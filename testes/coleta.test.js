import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { mesclar } from '../scripts/mesclar.js';
import { starRail, zzz, zzzAnuncio } from '../scripts/fontes/hoyo.js';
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
  const noticeContent = '<Title2>◇ Event Duration</>\n<Text>◆ From server launch until 2027/01/24 03:59:59 (server time).</>\n<Title2>◇ Event Rewards</>\n<Text>◆ Judgement Shot ×10</>\n<Title2>◇ Event Details</>\n<Text>Upon completing 7 cumulative days of logins, you can claim a total of Judgement Shot ×10.</>';
  const aviso = (shortTitle, texto = noticeContent) => ({ contentList: [{ languageType: 'en_US', shortTitle, noticeContent: texto }] });
  const { eventos } = silverPalace.ler({ rsp: { ret: { data: [aviso('"Opening Sign In" Event Details'), aviso('Known Issues', 'Fixed until 2027/01/24 03:59:59 (server time).')] } } });
  assert.deepEqual(eventos, [{ nome: 'Opening Sign In', fim: '2027-01-24T03:59', valor: 0, tiros: 10, login: 7 }]);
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

test('sorteio de skin do Silver Palace sai da lista de prêmio a confirmar', () => {
  const noticeContent = '◇ Event Duration\n◆ From launch until 2027/01/25 05:59:59 (UTC+8).\n◇ Prize Pool Details\n◆ Judgement Shot ×10';
  const { eventos } = silverPalace.ler({ rsp: { ret: { data: [{ contentList: [{ languageType: 'en_US', shortTitle: '"Starlight Gleaning" Event Details', noticeContent }] }] } } });
  const dados = { ...base(), eventos: [{ id: 'starlight', nome: 'Starlight Gleaning', valor: null }] };
  mesclar(dados, { eventos }, AGORA);
  assert.deepEqual([dados.eventos[0].valor, dados.eventos[0].sorteio], [0, true]);
});

test('anúncio da versão do ZZZ traz os logins com prêmio e prazo', () => {
  const p = (linha) => `<p style="line-height: 2;">${linha}</p>`;
  const anuncio = {
    sTitle: 'Version 3.4 "The Finality of the Day" Update Announcement',
    dtStartTime: '2026-12-02 07:00:00',
    sContent: [
      p('Please note that Version 3.4 will run for 42 days, ending on 2027/01/13 06:00 (UTC+8).'),
      '<h4>7. New Events</h4>',
      p('• Surprises Are on the Way'),
      p('Log in for a total of 7 days to obtain Polychrome ×1,600!'),
      p('Event Duration: 2027/01/01 10:00 (server time) – 2027/01/12 03:59 (server time)'),
      p('• All-New Program'),
      p('Log in for a total of 7 days to obtain Encrypted Master Tape ×10!'),
      p('Event Duration: After the Version 3.4 update – End of Version 3.4'),
      p('• Unbelievable Heart!'),
      p('Check love notes to obtain Polychromes, Boopons and more.'),
      p('Event Duration: 2026/12/16 10:00 (server time) – 2027/01/04 03:59 (server time)'),
      p('• Data Bounty: Combat Simulation'),
      p('During the event, Combat Simulation rewards will be doubled.'),
      p('Event Duration: 2027/01/07 04:00 (server time) – 2027/01/12 03:59 (server time)'),
      '<h4>8. New Gameplay</h4>',
      p('• Bang-Boom Cannon'),
    ].join(''),
  };
  const velho = { sTitle: 'Version 3.3 "X" Update Announcement', dtStartTime: '2026-10-21 07:00:00', sContent: '' };
  const { eventos, patch, patchFim } = zzzAnuncio.ler({ data: { list: [velho, { sTitle: 'Signal Search', dtStartTime: '2027-01-01 00:00:00' }, anuncio] } });
  assert.deepEqual([patch, patchFim], ['3.4', '2027-01-13T06:00+08:00']);
  assert.deepEqual(eventos.map((e) => [e.nome, e.inicio, e.fim, e.login, e.valor, e.tiros]), [
    ['Surprises Are on the Way', '2027-01-01T10:00', '2027-01-12T03:59', 7, 1600, undefined],
    ['All-New Program', undefined, '2027-01-13T06:00+08:00', 7, 0, 10],
    ['Unbelievable Heart!', '2026-12-16T10:00', '2027-01-04T03:59', undefined, undefined, undefined],
  ]);
});

test('evento que a fonte passa a chamar por um nome maior não entra de novo', () => {
  const dados = { ...base(), eventos: [{ id: 'sync', nome: 'Sync Simulation', inicio: '2027-01-14T10:00', fim: '2027-02-01T03:59', valor: 500 }] };
  const lido = { nome: 'Sync Simulation Combat Event', inicio: '2027-01-14T10:00+08:00', fim: '2027-02-01T03:59+08:00' };
  assert.deepEqual(mesclar(dados, { eventos: [lido] }, AGORA), []);
  assert.deepEqual(dados.eventos.map((e) => [e.id, e.valor]), [['sync', 500]]);
  assert.deepEqual(mesclar(dados, { eventos: [{ ...lido, inicio: '2027-02-10T10:00', fim: '2027-02-20T10:00' }] }, AGORA), ['novo: Sync Simulation Combat Event']);
});

test('login que volta no patch seguinte entra como outro evento', () => {
  const dados = base();
  dados.eventos = [{ id: 'all-new-program', nome: 'All-New Program', fim: '2027-01-12T03:59', valor: 0, tiros: 10, login: 7, porDia: [1, 1, 2, 1, 1, 1, 3] }];
  const lido = { nome: 'All-New Program', fim: '2027-02-23T03:59', valor: 0, tiros: 10, login: 7 };
  mesclar(dados, { eventos: [lido] }, Date.parse('2027-01-13T04:00Z'));
  mesclar(dados, { eventos: [lido] }, Date.parse('2027-01-13T10:00Z'));
  assert.deepEqual(dados.eventos.map((e) => e.id), ['all-new-program', 'all-new-program-2027-02-23']);
  assert.deepEqual(dados.eventos[1].porDia, [1, 1, 2, 1, 1, 1, 3]);
});

test('fim de patch novo passa a valer pro patch seguinte', () => {
  const dados = { ...base(), proximos: [{ nome: '2.0' }] };
  mesclar(dados, { eventos: [], patchFim: '2027-02-18T06:00+08:00' }, Date.parse('2027-02-10T00:00Z'));
  assert.deepEqual([dados.patch, dados.proximos], [{ nome: '2.0', fim: '2027-02-18T06:00+08:00' }, []]);
});

test('banner novo entra, o conhecido só muda de data e o que acabou sai', () => {
  const dados = {
    ...base(),
    banners: [
      { nome: 'Red Rose', inicio: '2027-01-04T12:00', fim: '2027-01-25T06:00', previsto: true },
      { id: 'Meow', nome: 'Lucielle', fim: '2027-02-01T11:59' },
      { nome: 'Velho', fim: '2026-12-20T11:59' },
    ],
  };
  const banners = [
    { nome: 'Red Rose', fim: '2027-01-26T06:00' },
    { nome: 'Red Rose', arma: true, fim: '2027-01-26T06:00' },
    { id: 'Meow', fim: '2027-02-02T11:59' },
    { id: 'Sem página', fim: '2027-02-02T11:59' },
    { nome: 'Sem data' },
  ];
  assert.deepEqual(mesclar(dados, { eventos: [], banners }, AGORA), ['banner novo: Red Rose']);
  assert.deepEqual(dados.banners, [
    { nome: 'Red Rose', inicio: '2027-01-04T12:00', fim: '2027-01-26T06:00' },
    { id: 'Meow', nome: 'Lucielle', fim: '2027-02-02T11:59' },
    { nome: 'Red Rose', arma: true, fim: '2027-01-26T06:00' },
  ]);
});

test('banner sai da fonte de cada jogo', async () => {
  const datas = { start_time: 1798776000, end_time: 1799737199 };
  const api = { events: [], challenges: [] };
  const agentes = [{ name: 'Alice', rarity: 'S' }, { name: 'Piper', rarity: 'A' }];
  assert.deepEqual(zzz.ler({ ...api, banners: [{ agents: agentes, w_engines: [], ...datas }, { agents: [], w_engines: [{ name: 'X', rarity: 'S' }], ...datas }] }, base()).banners, [
    { nome: 'Alice', inicio: '2027-01-01T12:00', fim: '2027-01-12T14:59' },
  ]);
  const cones = [{ name: 'Rise and Sing', rarity: 5 }, { name: 'Concert for Two', rarity: 4 }];
  assert.deepEqual(starRail.ler({ ...api, banners: [{ characters: [], light_cones: cones, start_time: 1797991200, end_time: 1799837940 }] }).banners, [
    { nome: 'Rise and Sing', arma: true, inicio: '2026-12-23T02:00Z', fim: '2027-01-13T11:59' },
  ]);

  const noticeContent = 'The limited 5-star Motive "The Burning Stone Mystery" is here!\n◇ Event Duration\n◆ From server launch until 2027/01/04 11:59:59 (server time).';
  const data = [{ contentList: [{ languageType: 'en_US', shortTitle: 'Limited-Time Monologue "Her Heart" Now Open', noticeContent }] }];
  assert.deepEqual(silverPalace.ler({ rsp: { ret: { data } } }), { eventos: [], banners: [{ nome: 'The Burning Stone Mystery', arma: true, fim: '2027-01-04T11:59' }] });

  const linhas = [
    ...NOTAS,
    '■ New Headhunting Events and Issues',
    '1. [Scarlet] Chartered Headhunting',
    '· Availability: Dec. 16, 2026 at 12:00 (server time) – Before version update and maintenance',
    '· Details: features the Rate-UP 6★ operator [Rossi].',
    '2. [RE-Factor] Arsenal Issue',
    '· Availability: Dec. 16, 2026 at 12:00 (server time) – Before version update and maintenance',
  ];
  const { banners } = await lerEndfield([{ title: '[Shrooms] Version Update Notes', linhas }]);
  assert.deepEqual(banners, [{ nome: 'Rossi', inicio: '2026-12-16T12:00', fim: '2027-01-07T06:00+08:00', previsto: true }]);

  const evento = (nome) => ({ id: `wuwa/${nome}/2027-01-14`, game: 'wuwa', name: nome, start: '2027-01-14 10:00', startZone: null, end: '2027-02-01 11:59', endZone: null });
  const lido = wuthering.ler({ events: [evento('Absolute Pulsation: Meow'), evento('Aubade of Sands and Tears')] });
  assert.deepEqual([lido.eventos, lido.banners.map(({ id, nome, arma }) => [id, nome, arma])], [[], [[undefined, 'Meow', true], ['Aubade of Sands and Tears', undefined, undefined]]]);
  assert.equal(wuthering.personagem('<b>5-star Resonator:</b> <a>Lucielle</a> <b>4-star Resonators:</b> A, B'), 'Lucielle');
});

test('dados cadastrados têm prêmio ou nulo, e o prêmio por dia fecha com o total', () => {
  for (const id of ['zzz', 'hsr', 'silver-palace', 'endfield', 'wuthering-waves']) {
    const { eventos, endgame } = JSON.parse(readFileSync(new URL(`../dados/${id}.json`, import.meta.url)));
    for (const e of [...eventos, ...endgame]) assert.ok(e.valor === null || Number.isInteger(e.valor), e.nome);
    for (const e of eventos.filter((e) => e.porDia)) {
      assert.equal(e.porDia.length, e.login, e.nome);
      assert.equal(e.porDia.reduce((soma, n) => soma + n), e.tiros || e.valor, e.nome);
    }
  }
});
