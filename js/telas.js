import { JOGOS } from './jogos.js';
import { DIA, diaDoJogo } from './tempo.js';
import { eventosDoJogo, patchAtual, preverPulls } from './conta.js';
import { linkAgenda } from './agenda.js';
import { textos, numero, dataCurta, duracao } from './textos.js';

const ENTIDADES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const esc = (texto) => String(texto).replace(/[&<>"]/g, (c) => ENTIDADES[c]);

export const jogosAtivos = ({ estado, dados }) => JOGOS.filter((jogo) => estado.jogos[jogo.id]?.ativo && dados[jogo.id]);

export const eventosDe = (jogo, { estado, dados, agora }) =>
  eventosDoJogo(jogo, dados[jogo.id], estado.jogos[jogo.id].servidor, estado.marcas, agora);

const etiqueta = (jogo) => `<span class="jogo" style="--cor:${jogo.cor}">${jogo.sigla}</span>`;

function premio(evento, ctx) {
  const t = textos(ctx.estado.idioma);
  if (evento.valor === null) return t.valorDesconhecido;
  if (!evento.valor && !evento.tiros) return t.semPulls;
  const pulls = evento.valor / evento.jogo.custo + (evento.tiros ?? 0);
  const partes = [];
  if (evento.valor) partes.push(`${numero(evento.valor, ctx.estado.idioma)} ${evento.jogo.moeda}`);
  if (evento.tiros) partes.push(`${evento.tiros} ${evento.jogo.tiro}`);
  return `<b>+${numero(pulls, ctx.estado.idioma)} pull${pulls >= 2 ? 's' : ''}</b> <small>${partes.join(' + ')}</small>`;
}

function prazo(evento, ctx) {
  const { agora, estado } = ctx;
  const t = textos(estado.idioma);
  const cerca = evento.previsto ? '≈ ' : '';
  const agenda = evento.fim === null ? '' : ` · <a href="${esc(linkAgenda(evento, estado.idioma, agora))}" target="_blank" rel="noopener">${t.agenda}</a>`;

  if (evento.inicio > agora) return `<span>${t.comecaEm(cerca + duracao(evento.inicio - agora))}</span> <small>${dataCurta(evento.inicio, estado.idioma)}${agenda}</small>`;
  if (evento.fim === null) return evento.semData ? t.semData : t.semPrazo;
  const resta = evento.fim - agora;
  return `<span class="${resta < 3 * DIA ? 'urgente' : ''}">${cerca}${duracao(resta)}</span> <small>${dataCurta(evento.fim, estado.idioma)}${agenda}</small>`;
}

const botaoMarca = (evento, estado, texto, classe = '') =>
  `<button class="${classe}" id="${estado}-${esc(evento.chave)}" data-acao="marcar" data-chave="${esc(evento.chave)}" data-nome="${esc(evento.nome)}" data-estado="${estado}">${texto}</button>`;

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
    .filter((e) => !e.marca && !e.venceu)
    .sort((a, b) => (a.fim ?? Infinity) - (b.fim ?? Infinity));
  if (!pendentes.length) return `<p class="vazio">${t.nadaPendente}</p>`;

  const abertos = pendentes.filter((e) => !(e.inicio > ctx.agora));
  const logo = abertos.filter((e) => e.fim !== null && e.fim - ctx.agora < 3 * DIA);
  const depois = abertos.filter((e) => !logo.includes(e));
  const futuros = [...pendentes.filter((e) => e.inicio > ctx.agora), ...jogos.map((jogo) => proximoPatch(jogo, ctx))].sort((a, b) => a.inicio - b.inicio);

  const linha = (e) => `
    <li>
      ${etiqueta(e.jogo)}
      <div class="oque"><strong>${esc(e.nome)}</strong><span>${e.patch ? '' : premio(e, ctx)}</span></div>
      <div class="quando">${prazo(e, ctx)}</div>
      ${e.inicio > ctx.agora ? '' : botaoMarca(e, 'feito', t.marcarFeito)}
    </li>`;
  const secao = (titulo, lista, classe = '') =>
    lista.length ? `<section class="${classe}"><h2>${titulo}</h2><ul class="lista">${lista.map(linha).join('')}</ul></section>` : '';

  return (
    (secao(t.fechaLogo, logo, 'logo') || `<p class="calmo">${t.nadaLogo}</p>`) +
    secao(t.fechaDepois, depois) +
    secao(t.vaiComecar, futuros.filter((e) => !e.previsto)) +
    secao(t.vaiComecarEstimado, futuros.filter((e) => e.previsto))
  );
}

export function telaEventos(ctx) {
  const t = textos(ctx.estado.idioma);
  const jogos = jogosAtivos(ctx);
  if (!jogos.length) return `<p class="vazio">${t.semJogos}</p>`;

  const cartao = (e) => `
    <article class="${e.marca?.estado ?? ''}">
      <header>${etiqueta(e.jogo)}<div class="quando">${prazo(e, ctx)}</div></header>
      <div class="arte" style="--cor:${e.jogo.cor}">
        <span>${e.jogo.sigla}</span>
        ${e.imagem ? `<img src="${esc(e.imagem)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}
      </div>
      <h3>${esc(e.nome)}</h3>
      <p>${premio(e, ctx)}</p>
      <footer>${
        e.marca
          ? `<span>${t[e.marca.estado]}</span>${botaoMarca(e, 'nada', t.voltar, 'leve')}`
          : botaoMarca(e, 'feito', t.marcarFeito) + botaoMarca(e, 'pulado', t.pular, 'leve')
      }</footer>
    </article>`;

  const filtro = jogos.some((jogo) => jogo.id === ctx.filtro) ? ctx.filtro : '';
  const opcoes = [{ id: '', sigla: t.todos }, ...jogos];
  const eventos = jogos
    .filter((jogo) => !filtro || jogo.id === filtro)
    .flatMap((jogo) => eventosDe(jogo, ctx))
    .filter((e) => !e.venceu)
    .sort((a, b) => Boolean(a.marca) - Boolean(b.marca) || (a.fim ?? Infinity) - (b.fim ?? Infinity));

  return `
    <div class="filtros">${opcoes
      .map(({ id, sigla }) => `<button id="filtro-${id}" data-acao="filtrar" data-jogo="${id}" aria-pressed="${id === filtro}">${sigla}</button>`)
      .join('')}</div>
    ${eventos.length ? `<div class="cartoes">${eventos.map(cartao).join('')}</div>` : `<p class="vazio">${t.semEventos}</p>`}`;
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
      const p = preverPulls(jogo, info, conta, eventosDe(jogo, ctx), agora);
      const hoje = diaDoJogo(agora, jogo.servidores[conta.servidor]);
      const linha = (nome, detalhe, valor) => `<tr><th>${nome}</th><td>${detalhe}</td><td>${valor}</td></tr>`;
      const campo = (qual, rotulo, valor) => `
        <label for="${qual}-${jogo.id}">${rotulo}
          <input id="${qual}-${jogo.id}" data-campo="${qual}" data-jogo="${jogo.id}" type="number" inputmode="numeric" min="0" step="1" value="${valor}">
        </label>`;

      return `
      <section class="previsao">
        <header>${etiqueta(jogo)}<h2>${jogo.nome}</h2></header>
        <p class="total"><strong>${p.noFim}</strong> ${t.noFim}</p>
        <p class="sub">${t.hoje(p.hoje)}. ${t.patchAcaba(p.patch.nome, duracao(p.patch.fim - agora))}${p.patch.previsto ? ` (${t.dataPrevista})` : ''}</p>

        <fieldset>
          <legend>${t.quantoTem}</legend>
          <div class="campos">${campo('saldo', jogo.moeda, p.tem.moeda)}${campo('tiros', jogo.tiro, p.tem.tiros)}</div>
          <small>${t.saldoDica}</small>
        </fieldset>

        <table>
          ${linha(t.jaTem, '', n(p.tem.moeda))}
          ${conta.diariaAuto ? linha(t.diarias, t.dias(p.diasPrevistos), `+${n(p.falta.diarias)}`) : ''}
          ${linha(t.semanais, t.semanas(p.semanasFaltam), `+${n(p.falta.semanais)}`)}
          ${linha(t.eventosEndgame, t.pendentes(p.pendentes), `+${n(p.falta.eventos)}`)}
          ${p.tem.tiros + p.falta.tiros ? linha(t.tiros, '', `${p.tem.tiros}${p.falta.tiros ? ` +${p.falta.tiros}` : ''}`) : ''}
        </table>
        ${p.semValor ? `<small>${t.semValor(p.semValor)}</small>` : ''}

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
        </div>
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
            ? `<label class="servidor">${t.servidor} <select id="servidor-${jogo.id}" data-acao="servidor" data-jogo="${jogo.id}">${Object.keys(jogo.servidores)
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
    <section>
      <h2>${t.backup}</h2>
      <p class="calmo">${t.backupDica}</p>
      <div class="linha">
        <button id="copiar" data-acao="copiar">${t.copiar}</button>
        <button id="baixar" class="leve" data-acao="baixar">${t.baixar}</button>
        <label class="botao leve" for="arquivo">${t.abrirArquivo}</label>
        <input id="arquivo" data-acao="arquivo" type="file" accept=".json,application/json">
      </div>
      <label for="colado">${t.colar}</label>
      <textarea id="colado" rows="3" spellcheck="false"></textarea>
      <button id="importar" class="leve" data-acao="importar">${t.importar}</button>
    </section>
    <section>
      <h2>${t.fontes}</h2>
      <ul class="lista fontes">${JOGOS.map(fonte).join('')}</ul>
    </section>`;
}
