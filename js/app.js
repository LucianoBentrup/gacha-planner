import { JOGOS, jogoPorId } from './jogos.js';
import { diasMarcados, trocarMarca } from './conta.js';
import { contaNova, gravarEstado, lerEstado, validar } from './estado.js';
import { textos } from './textos.js';
import { ligarFeedback, traduzirFeedback } from './feedback.js';
import { eventosDe, faixa, jogosAtivos, previsaoDe, telaAjustes, telaEventos, telaPrazos, telaPulls } from './telas.js';

const TELAS = { prazos: telaPrazos, eventos: telaEventos, pulls: telaPulls, ajustes: telaAjustes };

const abas = document.querySelector('nav');
const topo = document.querySelector('#faixa');
const tela = document.querySelector('main');
const aviso = document.querySelector('#aviso');
const idioma = document.querySelector('#idioma');

const dados = {};
let estado = lerEstado();
let aba = Object.values(estado.jogos).some((conta) => conta.ativo) ? 'prazos' : 'ajustes';
let filtro = '';
let anterior = null;
let fechaAviso;
let editando = '';
let variacao = {};
let fechaVariacao;
let jaMarcados;
const abertos = new Set();

// Só o que já estava marcado ao abrir a tela sai do lugar. O resto fica parado enquanto a pessoa marca.
const guardarMarcados = () =>
  (jaMarcados = new Set(Object.keys(estado.marcas).filter((chave) => estado.marcas[chave].estado)));
guardarMarcados();

const contexto = () => ({ estado, dados, filtro, editando, variacao, jaMarcados, abertos, agora: Date.now() });

function desenhar() {
  const t = textos(estado.idioma);
  const foco = document.activeElement?.id;

  document.documentElement.lang = estado.idioma === 'pt' ? 'pt-BR' : 'en';
  idioma.textContent = estado.idioma === 'pt' ? 'EN' : 'PT';
  document.querySelector('#assinatura').textContent = t.assinatura;
  document.querySelector('#rodape p').textContent = t.aviso;
  traduzirFeedback(estado.idioma);
  abas.innerHTML = Object.keys(TELAS)
    .map((nome) => `<button id="aba-${nome}" data-acao="aba" data-aba="${nome}" ${nome === aba ? 'aria-current="page"' : ''}>${t[nome]}</button>`)
    .join('');

  const faltando = JOGOS.filter((jogo) => estado.jogos[jogo.id]?.ativo && !dados[jogo.id]);
  tela.innerHTML =
    faltando.map((jogo) => `<p class="erro">${t.semDados(jogo.nome)}</p>`).join('') +
    TELAS[aba](contexto());
  topo.innerHTML = faixa(contexto());

  if (foco) document.getElementById(foco)?.focus({ preventScroll: true });
}

function avisar(texto, podeDesfazer = false) {
  aviso.replaceChildren(texto);
  if (podeDesfazer) {
    const botao = document.createElement('button');
    botao.textContent = textos(estado.idioma).desfazer;
    botao.dataset.acao = 'desfazer';
    aviso.append(' ', botao);
  }
  aviso.hidden = false;
  clearTimeout(fechaAviso);
  fechaAviso = setTimeout(() => (aviso.hidden = true), 6000);
}

const pullsDeHoje = () => Object.fromEntries(jogosAtivos(contexto()).map((jogo) => [jogo.id, previsaoDe(jogo, contexto()).hoje]));

function salvar(mudar) {
  anterior = structuredClone(estado);
  const antes = pullsDeHoje();
  mudar(estado);
  variacao = {};
  for (const [id, hoje] of Object.entries(pullsDeHoje())) {
    // Diferença entre os números que aparecem, que são cortados em uma casa.
    const mudou = (Math.floor(hoje * 10) - Math.floor(antes[id] * 10)) / 10;
    if (mudou) variacao[id] = mudou;
  }
  clearTimeout(fechaVariacao);
  fechaVariacao = setTimeout(() => {
    variacao = {};
    if (!topo.contains(document.activeElement)) topo.innerHTML = faixa(contexto());
  }, 4000);
  if (!gravarEstado(estado)) avisar(textos(estado.idioma).naoGravou);
  desenhar();
}

function importar(texto) {
  const t = textos(estado.idioma);
  const novo = validar(texto);
  if (!novo) return avisar(t.importErro);
  salvar(() => (estado = novo));
  guardarMarcados();
  avisar(textos(estado.idioma).importado, true);
}

function marcar(chave, mudar) {
  const jogo = jogoPorId(chave.split('/')[0]);
  const evento = eventosDe(jogo, contexto()).find((e) => e.chave === chave);
  const marca = mudar(evento);
  salvar(({ jogos, marcas }) => {
    jogos[jogo.id] = trocarMarca(jogos[jogo.id], evento, marca);
    if (marca) marcas[chave] = marca;
    else delete marcas[chave];
  });
}

function marcaDeLogin(evento, quantos) {
  const em = Date.now();
  const antes = diasMarcados(evento);
  const dias = Array.from({ length: quantos }, (_, i) => antes[i] ?? em);
  if (!quantos) return undefined;
  return { ...(quantos === evento.login && { estado: 'feito' }), dias, em };
}

const acoes = {
  aba({ aba: nova }) {
    aba = nova;
    guardarMarcados();
    desenhar();
    scrollTo(0, 0);
  },
  filtrar({ jogo }) {
    filtro = jogo;
    guardarMarcados();
    desenhar();
  },
  editar({ jogo }) {
    editando = editando === jogo ? '' : jogo;
    desenhar();
    document.querySelector(editando ? `#saldo-${jogo}` : `#faixa-${jogo}`).focus();
  },
  maisUmDia: ({ chave }) => marcar(chave, (evento) => marcaDeLogin(evento, diasMarcados(evento).length + 1)),
  pular: ({ chave }) => marcar(chave, ({ marca }) => ({ ...marca, estado: 'pulado', em: Date.now() })),
  voltar: ({ chave }) => marcar(chave, ({ marca }) => marca.dias && { dias: marca.dias, em: marca.em }),
  desfazer() {
    estado = anterior;
    gravarEstado(estado);
    aviso.hidden = true;
    guardarMarcados();
    desenhar();
  },
  'perdi-dia': ({ jogo }) => salvar(({ jogos }) => jogos[jogo].diasPerdidos++),
  'desfazer-dia': ({ jogo }) => salvar(({ jogos }) => jogos[jogo].diasPerdidos--),
  'diaria-hoje': ({ jogo, dia }) =>
    salvar(({ jogos }) => {
      const { diasMarcados } = jogos[jogo];
      if (dia in diasMarcados) delete diasMarcados[dia];
      else diasMarcados[dia] = Date.now();
    }),
  async copiar() {
    const t = textos(estado.idioma);
    try {
      await navigator.clipboard.writeText(JSON.stringify(estado));
      avisar(t.copiado);
    } catch {
      avisar(t.naoCopiou);
    }
  },
  baixar() {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([JSON.stringify(estado)], { type: 'application/json' }));
    link.download = 'gacha-planner.json';
    link.click();
    URL.revokeObjectURL(link.href);
  },
  importar: () => importar(document.querySelector('#colado').value),
};

const mudancas = {
  feito: ({ dataset: { chave }, checked }) =>
    marcar(chave, (evento) => {
      if (evento.login > 1) return marcaDeLogin(evento, checked ? evento.login : 0);
      return checked ? { estado: 'feito', em: Date.now() } : undefined;
    }),
  dias: ({ dataset: { chave }, value }) => marcar(chave, (evento) => marcaDeLogin(evento, Number(value))),
  jogo: ({ dataset: { jogo }, checked }) =>
    salvar(({ jogos }) => (jogos[jogo] = { ...(jogos[jogo] ?? contaNova(jogo)), ativo: checked })),
  servidor: ({ dataset: { jogo }, value }) => salvar(({ jogos }) => (jogos[jogo].servidor = value)),
  'diaria-auto': ({ dataset: { jogo }, checked }) => salvar(({ jogos }) => (jogos[jogo].diariaAuto = checked)),
  semanal: ({ dataset: { jogo, item }, checked }) =>
    salvar(({ jogos }) => {
      const fora = jogos[jogo].semanaisFora.filter((id) => id !== item);
      jogos[jogo].semanaisFora = checked ? fora : [...fora, item];
    }),
  arquivo: async ({ files }) => files[0] && importar(await files[0].text()),
};

document.addEventListener('click', ({ target }) => {
  const botao = target.closest('button[data-acao]');
  if (botao) acoes[botao.dataset.acao](botao.dataset);
});

// Corrigir um dos campos recomeça a conta, então o outro precisa guardar o que já tinha acumulado.
function corrigirSaldo({ dataset: { campo, jogo: id }, value }) {
  const { tem } = previsaoDe(jogoPorId(id), contexto());
  const digitado = Math.max(0, Math.floor(Number(value) || 0));
  salvar(({ jogos }) =>
    Object.assign(jogos[id], { saldo: tem.moeda, tiros: tem.tiros, saldoEm: Date.now(), diasPerdidos: 0, [campo]: digitado }),
  );
}

document.addEventListener('change', ({ target }) => {
  // Espera o foco chegar no próximo campo, que o redesenho troca de elemento.
  if (target.dataset.campo) setTimeout(corrigirSaldo, 0, target);
  else mudancas[target.dataset.acao]?.(target);
});

document.addEventListener('toggle', ({ target }) => (target.open ? abertos.add(target.id) : abertos.delete(target.id)), true);

// Imagem que não carrega sai e deixa à mostra a cor do jogo.
tela.addEventListener('error', ({ target }) => target.tagName === 'IMG' && target.remove(), true);

// O site aberto em duas abas: a que ficou parada gravaria o estado velho por cima do novo.
addEventListener('storage', () => {
  estado = lerEstado();
  desenhar();
});

idioma.addEventListener('click', () => salvar((e) => (e.idioma = e.idioma === 'pt' ? 'en' : 'pt')));

// Sem redesenhar no meio da digitação.
setInterval(() => !document.activeElement?.matches('input:not([type=checkbox]), select, textarea') && desenhar(), 60e3);

await Promise.all(
  JOGOS.map(async ({ id }) => {
    try {
      const resposta = await fetch(`dados/${id}.json`);
      if (resposta.ok) dados[id] = await resposta.json();
    } catch {
      dados[id] = null;
    }
  }),
);
desenhar();
ligarFeedback(() => ({ tela: aba, idioma: estado.idioma }), avisar);
