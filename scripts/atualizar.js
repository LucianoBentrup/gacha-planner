import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as esperar } from 'node:timers/promises';
import { achar, acharBanner, ignorado, mesclar } from './mesclar.js';
import { zzz, zzzAnuncio, starRail } from './fontes/hoyo.js';
import { silverPalace } from './fontes/silver-palace.js';
import { endfield } from './fontes/endfield.js';
import { wuthering } from './fontes/wuthering.js';
import { passe } from './fontes/passe.js';

const FONTES = [
  ['zzz', zzz],
  ['zzz', zzzAnuncio, 'anúncio da versão'],
  ['hsr', starRail],
  ['silver-palace', silverPalace],
  ['endfield', endfield],
  ['wuthering-waves', wuthering],
  ['zzz', passe('zzz', 'New Eridu City Fund'), 'passe'],
  ['hsr', passe('hsr', 'Nameless Honor'), 'passe'],
  ['wuthering-waves', passe('wuwa', 'Pioneer Podcast'), 'passe'],
];

const AGENTE = 'GachaPlanner/1.0 (fan project)';

async function baixar(url) {
  const resposta = await fetch(url, { headers: { 'User-Agent': AGENTE }, signal: AbortSignal.timeout(30_000) });
  if (!resposta.ok) throw new Error(`${resposta.status} em ${url}`);
  return resposta;
}

const baixarJson = async (url) => (await baixar(url)).json();

// Só abre a página de quem ainda está sem prêmio, uma por segundo.
async function completarPremios(eventos, dados, premio) {
  for (const evento of eventos) {
    const atual = achar(dados, evento, Date.now());
    if (!evento.pagina || ignorado(dados, evento) || (atual && atual.valor !== null)) continue;
    await esperar(1000);
    try {
      Object.assign(evento, premio(await (await baixar(evento.pagina)).text(), evento));
      if (evento.valor === undefined) console.log(`  sem prêmio pra ${evento.nome}: a página não diz`);
    } catch (erro) {
      console.log(`  sem prêmio pra ${evento.nome}: ${erro.message}`);
    }
  }
}

async function nomearBanners(banners, dados, personagem) {
  for (const banner of banners) {
    const { pagina } = banner;
    delete banner.pagina;
    if (!pagina || acharBanner(dados, banner, Date.now())) continue;
    await esperar(1000);
    try {
      banner.nome = personagem(await (await baixar(pagina)).text());
      if (!banner.nome) console.log(`  sem personagem pro banner ${banner.id}: a página não diz`);
    } catch (erro) {
      console.log(`  sem personagem pro banner ${banner.id}: ${erro.message}`);
    }
  }
}

for (const [id, { url, ler, premio, personagem }, detalhe] of FONTES) {
  const nome = detalhe ? `${id} (${detalhe})` : id;
  const arquivo = new URL(`../dados/${id}.json`, import.meta.url);
  const dados = JSON.parse(await readFile(arquivo));
  try {
    const colhido = await ler(await baixarJson(url), dados, Date.now(), baixarJson);
    if (colhido.eventos?.length === 0) throw new Error('a fonte veio sem eventos');
    if (premio) await completarPremios(colhido.eventos, dados, premio);
    if (personagem) await nomearBanners(colhido.banners, dados, personagem);
    const antes = JSON.stringify(dados);
    const avisos = mesclar(dados, colhido, Date.now());
    const mudou = JSON.stringify(dados) !== antes;
    if (mudou) {
      dados.atualizado = new Date().toISOString().slice(0, 10);
      await writeFile(arquivo, JSON.stringify(dados, null, 2) + '\n');
    }
    console.log([`${nome}: ok, ${mudou ? 'mudou' : 'nada novo'}`, ...avisos].join('\n  '));
  } catch (erro) {
    // O arquivo fica como estava, pra uma fonte fora do ar não apagar o que já tem.
    console.error(`${nome}: falhou, ${erro.message}`);
    process.exitCode = 1;
  }
}
