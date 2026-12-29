import { JOGOS } from './jogos.js';
import { DIA, diaDoJogo } from './tempo.js';
import { bannersDoJogo, diasMarcados, diasPossiveis, eventosDoJogo, patchAtual, preverPulls } from './conta.js';
import { linkAgenda } from './agenda.js';
import { textos, numero, dataCurta, duracao } from './textos.js';

const ENTIDADES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (texto) => String(texto).replace(/[&<>"]/g, (c) => ENTIDADES[c]);

export const jogosAtivos = ({ estado, dados }) => JOGOS.filter((jogo) => estado.jogos[jogo.id]?.ativo && dados[jogo.id]);

export const eventosDe = (jogo, { estado, dados, agora }) =>
  eventosDoJogo(jogo, dados[jogo.id], estado.jogos[jogo.id].servidor, estado.marcas, agora);

export const previsaoDe = (jogo, ctx) =>
  preverPulls(jogo, ctx.dados[jogo.id], ctx.estado.jogos[jogo.id], eventosDe(jogo, ctx), ctx.agora);

const etiqueta = (jogo) => `<span class="jogo" style="--cor:${jogo.cor}">${jogo.sigla}</span>`;

const emQuantosPulls = (evento, ctx) => {
  const t = textos(ctx.estado.idioma);
  if (evento.sorteio) return t.sorteio;
  if (evento.valor === null) return t.valorDesconhecido;
  if (!evento.valor && !evento.tiros) return t.semPulls;
  const pulls = evento.valor / evento.jogo.custo + (evento.tiros ?? 0);
  return `<b>+${numero(pulls, ctx.estado.idioma)} pull${pulls >= 2 ? 's' : ''}</b>`;
};

function moedas({ valor, tiros, jogo }, ctx) {
  const partes = [];
  if (valor) partes.push(`${numero(valor, ctx.estado.idioma)} ${jogo.moeda}`);
  if (tiros) partes.push(`${tiros} ${jogo.tiro}`);
  return partes.join(' + ');
}

function quanto(evento, { agora, estado }) {
  const t = textos(estado.idioma);
  const cerca = evento.previsto ? '≈ ' : '';
  if (evento.inicio > agora) return `<span>${t.comecaEm(cerca + duracao(evento.inicio - agora))}</span>`;
  if (evento.fim === null) return `<span>${evento.semData ? t.semData : t.semPrazo}</span>`;
  const resta = evento.fim - agora;
  return `<span class="${resta < 3 * DIA ? 'urgente' : ''}">${cerca}${duracao(resta)}</span>`;
}

const data = ({ inicio, fim }, { agora, estado }) => {
  const quando = inicio > agora ? inicio : fim;
  return quando === null ? '' : dataCurta(quando, estado.idioma);
};

// Tudo que abre e fecha passa por aqui, porque a tela é redesenhada inteira e perderia o que estava aberto.
const dobra = (ctx, id, resumo, conteudo, classe = '') => `
  <details id="${id}" class="${classe}" ${ctx.abertos.has(id) ? 'open' : ''}>
    <summary id="${id}-resumo">${resumo}</summary>
    ${conteudo}
  </details>`;

// Arredonda pra baixo: 9,96 não é 10.
const emPulls = (n, idioma) => numero(Math.floor(n * 10) / 10, idioma);

export function faixa(ctx) {
  const { estado, editando, variacao } = ctx;
  const t = textos(estado.idioma);
  const n = (valor) => numero(valor, estado.idioma);

  const saldo = (jogo) => {
    const { hoje, tem } = previsaoDe(jogo, ctx);
    const { extra, arma } = estado.jogos[jogo.id];
    const mudou = variacao[jogo.id];
    return `
      <button id="faixa-${jogo.id}" class="saldo" data-acao="editar" data-jogo="${jogo.id}" aria-expanded="${jogo.id === editando}" title="${t.corrigir(jogo.nome)}">
        ${etiqueta(jogo)}
        <strong>${emPulls(hoje, estado.idioma)}</strong>
        <span class="${mudou ? 'mudou' : ''}">${mudou ? `${mudou > 0 ? '+' : '−'}${n(Math.abs(mudou))}` : 'pulls'}</span>
        <small>${[
          `${n(tem.moeda)} ${jogo.moeda}`,
          `${tem.tiros} ${jogo.tiro}`,
          jogo.extra && extra && `${n(extra)} ${jogo.extra.nome}`,
          jogo.arma && arma && `${n(arma)} ${jogo.arma.nome} (${t.arma})`,
        ]
          .filter(Boolean)
          .join('<br>')}</small>
      </button>`;
  };

  const editor = (jogo) => {
    const { tem } = previsaoDe(jogo, ctx);
    const { extra, arma } = estado.jogos[jogo.id];
    const campo = (qual, rotulo, valor) => `
      <label for="${qual}-${jogo.id}">${rotulo}
        <input id="${qual}-${jogo.id}" data-campo="${qual}" data-jogo="${jogo.id}" type="number" inputmode="numeric" min="0" step="1" value="${valor}">
      </label>`;
    return `
      <div class="editor">
        ${campo('saldo', jogo.moeda, tem.moeda)}${campo('tiros', jogo.tiro, tem.tiros)}
        ${jogo.extra ? campo('extra', jogo.extra.nome, extra) : ''}${jogo.arma ? campo('arma', `${jogo.arma.nome} (${t.arma})`, arma) : ''}
        <button id="fechar-faixa" class="leve" data-acao="editar" data-jogo="${jogo.id}">${t.fechar}</button>
        <small>${t.saldoDica}</small>
      </div>`;
  };

  const jogos = jogosAtivos(ctx);
  if (!jogos.length) return '';
  return `<div class="saldos" aria-live="polite">${jogos.map(saldo).join('')}</div>${jogos.filter(({ id }) => id === editando).map(editor).join('')}`;
}

const botaoMarca = (evento, acao, texto) =>
  `<button class="discreto" id="${acao}-${esc(evento.chave)}" data-acao="${acao}" data-chave="${esc(evento.chave)}">${texto}</button>`;

// Login marca um dia por toque; os outros, uma caixa só.
function marcador(evento, { estado, agora }) {
  const t = textos(estado.idioma);
  const chave = esc(evento.chave);
  const feito = evento.marca?.estado === 'feito';
  if (evento.inicio > agora && !evento.marca) return '<span class="marcar"></span>';
  if (evento.login > 1 && !feito) {
    const pegos = diasMarcados(evento).length;
    return `<button class="marcar" id="feito-${chave}" data-acao="maisUmDia" data-chave="${chave}" aria-label="${t.maisUmDia(esc(evento.nome))}"><b>${pegos}/${evento.login}</b></button>`;
  }
  return `<label class="marcar"><input type="checkbox" id="feito-${chave}" data-acao="feito" data-chave="${chave}" aria-label="${esc(evento.nome)}" ${feito ? 'checked' : ''}></label>`;
}

function alertaDeLogin(evento, { estado, agora }) {
  if (!(evento.login > 1) || evento.inicio > agora) return '';
  const t = textos(estado.idioma);
  const faltam = evento.login - diasMarcados(evento).length;
  const possiveis = diasPossiveis(evento, evento.jogo.servidores[estado.jogos[evento.jogo.id].servidor], agora);
  if (!faltam || possiveis > faltam) return '';
  return `<span class="urgente">${possiveis < faltam ? t.soMais(possiveis) : t.todoDia}</span>`;
}

const legenda = (evento, ctx) => {
  const t = textos(ctx.estado.idioma);
  const login = evento.login ? `<span>${t.login}</span>` : '';
  return `${etiqueta(evento.jogo)} ${evento.patch ? '' : `<span>${emQuantosPulls(evento, ctx)}</span>`} ${alertaDeLogin(evento, ctx) || login}`;
};

function detalhes(evento, ctx) {
  const { estado, agora } = ctx;
  const t = textos(estado.idioma);
  const chave = esc(evento.chave);
  const linhas = [moedas(evento, ctx), data(evento, ctx)].filter(Boolean).map((linha) => `<p>${linha}</p>`);
  if (evento.login > 1 && !(evento.inicio > agora)) {
    const pegos = diasMarcados(evento).length;
    const opcoes = Array.from({ length: evento.login + 1 }, (_, n) => `<option value="${n}" ${n === pegos ? 'selected' : ''}>${t.diasLogin(n, evento.login)}</option>`);
    linhas.push(`<label class="dias">${t.login} <select id="dias-${chave}" data-acao="dias" data-chave="${chave}">${opcoes.join('')}</select></label>`);
  }
  const acoes = [];
  if (evento.fim !== null) acoes.push(`<a href="${esc(linkAgenda(evento, estado.idioma, agora))}" target="_blank" rel="noopener">${t.agenda}</a>`);
  if (evento.marca?.estado === 'pulado') acoes.push(`<span>${t.pulado}</span> ${botaoMarca(evento, 'voltar', t.voltar)}`);
  else if (!evento.marca?.estado) acoes.push(botaoMarca(evento, 'pular', t.pular));
  return `<div class="detalhes">${linhas.join('')}<div class="acoes">${acoes.join('')}</div></div>`;
}

function proximoPatch(jogo, { estado, dados, agora }) {
  const { fim, seguinte } = patchAtual(dados[jogo.id], jogo.servidores[estado.jogos[jogo.id].servidor], agora);
  return { jogo, patch: true, nome: textos(estado.idioma).patch(seguinte), inicio: fim, fim: null, previsto: true };
}

export function telaPrazos(ctx) {
  const t = textos(ctx.estado.idioma);
  const jogos = jogosAtivos(ctx);
  if (!jogos.length) return `<p class="vazio">${t.semJogos}</p>`;

  const pendentes = jogos
    .flatMap((jogo) => eventosDe(jogo, ctx))
    .filter((e) => !e.venceu && !ctx.jaMarcados.has(e.chave))
    .sort((a, b) => (a.fim ?? Infinity) - (b.fim ?? Infinity));
  if (!pendentes.length) return `<p class="vazio">${t.nadaPendente}</p>`;

  const comecaram = pendentes.filter((e) => !(e.inicio > ctx.agora));
  const comPrazo = comecaram.filter((e) => e.fim !== null);
  const fechaEm = (de, ate) => comPrazo.filter((e) => e.fim - ctx.agora >= de * DIA && e.fim - ctx.agora < ate * DIA);
  const logo = fechaEm(0, 3);
  const futuros = [...pendentes.filter((e) => e.inicio > ctx.agora), ...jogos.map((jogo) => proximoPatch(jogo, ctx))].sort((a, b) => a.inicio - b.inicio);

  const linha = (e) => {
    const resumo = `
      <span class="oque"><strong>${esc(e.nome)}</strong><span class="legenda">${legenda(e, ctx)}</span></span>
      <span class="quando">${quanto(e, ctx)}<small>${data(e, ctx)}</small></span>`;
    return `
    <li class="evento ${e.marca?.estado ?? ''}">
      ${e.patch ? '<span class="marcar"></span>' : marcador(e, ctx)}
      ${e.patch ? `<div class="resumo">${resumo}</div>` : dobra(ctx, `mais-${esc(e.chave)}`, resumo, detalhes(e, ctx))}
    </li>`;
  };
  const lista = (eventos) => `<ul class="lista">${eventos.map(linha).join('')}</ul>`;
  const secao = (titulo, eventos, classe = '') => (eventos.length ? `<section class="${classe}"><h2>${titulo}</h2>${lista(eventos)}</section>` : '');
  const fechada = (id, titulo, eventos) =>
    eventos.length ? dobra(ctx, id, `<h2>${titulo}</h2> <small>${eventos.length}</small>`, lista(eventos), 'secao') : '';

  return (
    (secao(t.fechaLogo, logo, 'logo') || `<p class="calmo">${t.nadaLogo}</p>`) +
    secao(t.fechaDepois, fechaEm(3, 14)) +
    fechada('longe', t.fechaLonge, fechaEm(14, Infinity)) +
    fechada('sem-prazo', t.semPressa, comecaram.filter((e) => e.fim === null)) +
    fechada('vem-ai', t.vaiComecar, futuros)
  );
}

export function telaEventos(ctx) {
  const t = textos(ctx.estado.idioma);
  const jogos = jogosAtivos(ctx);
  if (!jogos.length) return `<p class="vazio">${t.semJogos}</p>`;

  const cartao = (e) => `
    <article class="${e.marca?.estado ?? ''}">
      <div class="arte" style="--cor:${e.jogo.cor}">
        <span>${e.jogo.sigla}</span>
        ${e.imagem ? `<img src="${esc(e.imagem)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
      </div>
      <div class="evento">
        ${marcador(e, ctx)}
        ${dobra(
          ctx,
          `cartao-${esc(e.chave)}`,
          `<span class="oque"><strong>${esc(e.nome)}</strong><span class="legenda">${legenda(e, ctx)}</span></span>
           <span class="quando">${quanto(e, ctx)}</span>`,
          detalhes(e, ctx),
        )}
      </div>
    </article>`;

  const filtro = jogos.some((jogo) => jogo.id === ctx.filtro) ? ctx.filtro : '';
  const opcoes = [{ id: '', sigla: t.todos }, ...jogos];
  const eventos = jogos
    .filter((jogo) => !filtro || jogo.id === filtro)
    .flatMap((jogo) => eventosDe(jogo, ctx))
    .filter((e) => !e.venceu)
    .sort((a, b) => (a.fim ?? Infinity) - (b.fim ?? Infinity));

  const marcados = eventos.filter((e) => ctx.jaMarcados.has(e.chave));
  const futuros = eventos.filter((e) => e.inicio > ctx.agora && !marcados.includes(e));
  const abertos = eventos.filter((e) => !marcados.includes(e) && !futuros.includes(e));
  const cartoes = (lista) => `<div class="cartoes">${lista.map(cartao).join('')}</div>`;
  const fechada = (id, titulo, lista) => (lista.length ? dobra(ctx, id, `<h2>${titulo}</h2> <small>${lista.length}</small>`, cartoes(lista), 'secao') : '');

  return `
    <div class="filtros">${opcoes
      .map(({ id, sigla }) => `<button id="filtro-${id}" data-acao="filtrar" data-jogo="${id}" aria-pressed="${id === filtro}">${sigla}</button>`)
      .join('')}</div>
    ${abertos.length ? cartoes(abertos) : `<p class="vazio">${t.semEventos}</p>`}
    ${fechada('eventos-vem-ai', t.vaiComecar, futuros)}
    ${fechada('eventos-marcados', t.jaMarcados, marcados)}`;
}

export function telaPulls(ctx) {
  const { estado, dados, agora } = ctx;
  const t = textos(estado.idioma);
  const jogos = jogosAtivos(ctx);
  if (!jogos.length) return `<p class="vazio">${t.semJogos}</p>`;
  const n = (valor) => numero(valor, estado.idioma);

  return `<div class="previsoes">${jogos
    .map((jogo) => {
      const conta = estado.jogos[jogo.id];
      const info = dados[jogo.id];
      const p = previsaoDe(jogo, ctx);
      const hoje = diaDoJogo(agora, jogo.servidores[conta.servidor]);
      const banner = ({ inicio, fim, previsto, semData, outroTiro, nomes, armas }) => {
        const cerca = previsto ? '≈ ' : '';
        const quando = inicio > agora ? t.comecaEm(cerca + duracao(inicio - agora)) : semData ? t.semData : t.acabaEm(cerca + duracao(fim - agora));
        return `
          <li class="${inicio > agora ? '' : 'aberto'}">
            <span class="oque"><strong>${esc((nomes.length ? nomes : armas).join(', '))}</strong>${nomes.length && armas.length ? `<small>${esc(armas.join(', '))}</small>` : ''}${outroTiro ? `<small>${t.outroTiro(jogo.moeda, jogo.tiro)}</small>` : ''}</span>
            <small class="quando">${quando}</small>
          </li>`;
      };
      const banners = bannersDoJogo(jogo, info, conta.servidor, agora);
      const linha = (nome, detalhe, valor) => `<tr><th>${nome}</th><td>${detalhe}</td><td>${valor}</td></tr>`;

      return `
      <section class="previsao">
        <header>${etiqueta(jogo)}<h2>${jogo.nome}</h2></header>
        <p class="total"><strong>${p.noFim}</strong> ${t.noFim}</p>
        <p class="sub">${t.hoje(emPulls(p.hoje, estado.idioma))}. ${t.patchAcaba(p.patch.nome, duracao(p.patch.fim - agora))}${p.patch.previsto ? ` (${t.dataPrevista})` : ''}${p.arma ? `. ${t.maisArma(n(p.arma))}` : ''}</p>

        ${banners.length ? `<div class="banners"><h3>Banners</h3><ul>${banners.map(banner).join('')}</ul></div>` : ''}

        <table>
          ${linha(t.jaTem, '', n(p.tem.moeda))}
          ${p.extra ? linha(jogo.extra.nome, n(conta.extra), `+${n(p.extra)}`) : ''}
          ${conta.diariaAuto ? linha(t.diarias, t.dias(p.diasPrevistos), `+${n(p.falta.diarias)}`) : ''}
          ${linha(t.semanais, t.semanas(p.semanasFaltam), `+${n(p.falta.semanais)}`)}
          ${linha(t.eventosEndgame, t.pendentes(p.pendentes), `+${n(p.falta.eventos)}`)}
          ${p.tem.tiros + p.falta.tiros ? linha(t.tiros, '', `${p.tem.tiros}${p.falta.tiros ? ` +${p.falta.tiros}` : ''}`) : ''}
        </table>
        ${p.semValor ? `<small>${t.semValor(p.semValor)}</small>` : ''}

        ${dobra(ctx, `ajuste-${jogo.id}`, t.ajustarConta, `
        <div class="opcoes">
          <label><input type="checkbox" id="auto-${jogo.id}" data-acao="diaria-auto" data-jogo="${jogo.id}" ${conta.diariaAuto ? 'checked' : ''}> ${t.contarDiaria}</label>
          ${
            conta.diariaAuto
              ? `<div><button class="leve" id="perdi-${jogo.id}" data-acao="perdi-dia" data-jogo="${jogo.id}" ${p.podePerder ? '' : 'disabled'}>${t.perdiDia}</button>
                 ${conta.diasPerdidos ? `<small>${t.perdidos(conta.diasPerdidos)}</small> <button class="leve" id="achei-${jogo.id}" data-acao="desfazer-dia" data-jogo="${jogo.id}">${t.desfazer}</button>` : ''}</div>`
              : `<div><button class="leve" id="hoje-${jogo.id}" data-acao="diaria-hoje" data-jogo="${jogo.id}" data-dia="${hoje}" aria-pressed="${hoje in conta.diasMarcados}">${hoje in conta.diasMarcados ? t.feitaHoje : t.fizHoje}</button></div>`
          }
          ${info.semanais
            .map(
              (item) => `<label><input type="checkbox" id="semanal-${jogo.id}-${esc(item.id)}" data-acao="semanal" data-jogo="${jogo.id}" data-item="${esc(item.id)}" ${
                conta.semanaisFora.includes(item.id) ? '' : 'checked'
              }> ${esc(item.nome)} <small>+${item.valor}</small></label>`,
            )
            .join('')}
        </div>`)}
        <p class="bloqueado"><span>${t.pity}</span><em>${t.emBreve}</em></p>
      </section>`;
    })
    .join('')}</div>`;
}

export function telaAjustes(ctx) {
  const { estado, dados } = ctx;
  const t = textos(estado.idioma);

  const opcao = (jogo) => {
    const conta = estado.jogos[jogo.id];
    const ativo = Boolean(conta?.ativo);
    return `
      <li>
        <label><input type="checkbox" id="jogo-${jogo.id}" data-acao="jogo" data-jogo="${jogo.id}" ${ativo ? 'checked' : ''}>${etiqueta(jogo)} ${jogo.nome}</label>
        ${
          ativo
            ? `<label class="servidor"><span>${t.servidor}</span> <select id="servidor-${jogo.id}" aria-label="${t.servidor}" data-acao="servidor" data-jogo="${jogo.id}">${Object.keys(jogo.servidores)
                .map((s) => `<option value="${s}" ${s === conta.servidor ? 'selected' : ''}>${t[s]}</option>`)
                .join('')}</select></label>`
            : ''
        }
      </li>`;
  };
  const fonte = (jogo) => {
    const info = dados[jogo.id];
    if (!info) return '';
    const links = info.fontes.map((url) => `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(new URL(url).hostname.replace('www.', ''))}</a>`);
    return `<li>${etiqueta(jogo)} <div>${[...new Set(links)].join(', ')}${info.credito ? ` (${esc(info.credito)})` : ''} <small>${t.atualizado(estado.idioma === 'pt' ? info.atualizado.split('-').reverse().join('/') : info.atualizado)}</small></div></li>`;
  };

  return `
    <section>
      <h2>${t.quaisJogos}</h2>
      <p class="calmo">${t.quaisJogosDica}</p>
      <ul class="lista escolha">${JOGOS.map(opcao).join('')}</ul>
      ${jogosAtivos(ctx).length ? `<button id="comecar" data-acao="aba" data-aba="prazos">${t.comecar}</button>` : ''}
    </section>
    ${dobra(
      ctx,
      'levar',
      `<h2>${t.backup}</h2>`,
      `
      <p class="calmo">${t.backupDica}</p>
      <div class="linha">
        <button id="copiar" data-acao="copiar">${t.copiar}</button>
        <button id="baixar" class="leve" data-acao="baixar">${t.baixar}</button>
        <label class="botao leve" for="arquivo">${t.abrirArquivo}</label>
        <input id="arquivo" data-acao="arquivo" type="file" accept=".json,application/json">
      </div>
      <label for="colado">${t.colar}</label>
      <textarea id="colado" rows="3" spellcheck="false"></textarea>
      <button id="importar" class="leve" data-acao="importar">${t.importar}</button>`,
      'secao',
    )}
    ${dobra(ctx, 'fontes', `<h2>${t.fontes}</h2>`, `<ul class="lista fontes">${JOGOS.map(fonte).join('')}</ul>`, 'secao')}`;
}
