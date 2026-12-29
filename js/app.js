import { JOGOS, jogoPorId } from './jogos.js';
import { preverPulls } from './conta.js';
import { contaNova, gravarEstado, lerEstado, validar } from './estado.js';
import { textos } from './textos.js';
import { eventosDe, telaAjustes, telaEventos, telaPrazos, telaPulls } from './telas.js';

const TELAS = { prazos: telaPrazos, eventos: telaEventos, pulls: telaPulls, ajustes: telaAjustes };

const abas = document.querySelector('nav');
const tela = document.querySelector('main');
const aviso = document.querySelector('#aviso');
const idioma = document.querySelector('#idioma');

const dados = {};
let estado = lerEstado();
let aba = Object.values(estado.jogos).some((conta) => conta.ativo) ? 'prazos' : 'ajustes';
let filtro = '';
let anterior = null;
let fechaAviso;

function desenhar() {
  const t = textos(estado.idioma);
  const foco = document.activeElement?.id;

  document.documentElement.lang = estado.idioma === 'pt' ? 'pt-BR' : 'en';
  idioma.textContent = estado.idioma === 'pt' ? 'EN' : 'PT';
  document.querySelector('#assinatura').textContent = t.assinatura;
  document.querySelector('#rodape').textContent = t.aviso;
  abas.innerHTML = Object.keys(TELAS)
    .map((nome) => `<button id="aba-${nome}" data-acao="aba" data-aba="${nome}" ${nome === aba ? 'aria-current="page"' : ''}>${t[nome]}</button>`)
    .join('');

  const faltando = JOGOS.filter((jogo) => estado.jogos[jogo.id]?.ativo && !dados[jogo.id]);
  tela.innerHTML =
    faltando.map((jogo) => `<p class="erro">${t.semDados(jogo.nome)}</p>`).join('') +
    TELAS[aba]({ estado, dados, filtro, agora: Date.now() });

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

function salvar(mudar) {
  anterior = structuredClone(estado);
  mudar(estado);
  if (!gravarEstado(estado)) avisar(textos(estado.idioma).naoGravou);
  desenhar();
}

function importar(texto) {
  const t = textos(estado.idioma);
  const novo = validar(texto);
  if (!novo) return avisar(t.importErro);
  salvar(() => (estado = novo));
  avisar(textos(estado.idioma).importado, true);
}

const acoes = {
  aba({ aba: nova }) {
    aba = nova;
    desenhar();
    scrollTo(0, 0);
  },
  filtrar({ jogo }) {
    filtro = jogo;
    desenhar();
  },
  marcar({ chave, nome, estado: novo }) {
    salvar(({ marcas }) => {
      if (novo === 'nada') delete marcas[chave];
      else marcas[chave] = { estado: novo, em: Date.now() };
    });
    const t = textos(estado.idioma);
    if (novo === 'feito') avisar(t.foiFeito(nome), true);
    if (novo === 'pulado') avisar(t.foiPulado(nome), true);
  },
  desfazer() {
    estado = anterior;
    gravarEstado(estado);
    aviso.hidden = true;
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
  const jogo = jogoPorId(id);
  const agora = Date.now();
  const { tem } = preverPulls(jogo, dados[id], estado.jogos[id], eventosDe(jogo, { estado, dados, agora }), agora);
  const digitado = Math.max(0, Math.floor(Number(value) || 0));
  salvar(({ jogos }) =>
    Object.assign(jogos[id], { saldo: tem.moeda, tiros: tem.tiros, saldoEm: agora, diasPerdidos: 0, [campo]: digitado }),
  );
}

tela.addEventListener('change', ({ target }) => {
  if (target.dataset.campo) corrigirSaldo(target);
  else mudancas[target.dataset.acao]?.(target);
});

// Imagem que não carrega sai e deixa à mostra a cor do jogo.
tela.addEventListener('error', ({ target }) => target.tagName === 'IMG' && target.remove(), true);

idioma.addEventListener('click', () => salvar((e) => (e.idioma = e.idioma === 'pt' ? 'en' : 'pt')));

// Sem redesenhar no meio da digitação.
setInterval(() => !document.activeElement?.matches('input, select, textarea') && desenhar(), 60e3);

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
