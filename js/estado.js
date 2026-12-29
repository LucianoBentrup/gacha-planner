import { JOGOS, jogoPorId, servidorPadrao } from './jogos.js';

// Nome antigo do site. Trocar a chave apagaria o que cada um já marcou.
const CHAVE = 'gacha-companion';
const VERSAO = 1;

const vazio = () => ({
  versao: VERSAO,
  idioma: navigator.language.startsWith('pt') ? 'pt' : 'en',
  jogos: {},
  marcas: {},
});

export function contaNova(id) {
  return {
    ativo: true,
    servidor: servidorPadrao(jogoPorId(id)),
    saldo: 0,
    tiros: 0,
    extra: 0,
    arma: 0,
    saldoEm: Date.now(),
    diariaAuto: true,
    diasPerdidos: 0,
    diasMarcados: {},
    semanaisFora: [],
  };
}

export function lerEstado() {
  try {
    return validar(localStorage.getItem(CHAVE)) ?? vazio();
  } catch {
    return vazio();
  }
}

export function gravarEstado(estado) {
  try {
    localStorage.setItem(CHAVE, JSON.stringify(estado));
    return true;
  } catch {
    return false;
  }
}

const lerMarca = ({ estado, em, dias }) => ({
  ...(['feito', 'pulado'].includes(estado) && { estado }),
  ...(Array.isArray(dias) && { dias: dias.map((dia) => Number(dia) || 0) }),
  em: Number(em) || 0,
});

export function validar(texto) {
  let lido;
  try {
    lido = JSON.parse(texto);
  } catch {
    return null;
  }
  if (lido?.versao !== VERSAO || !lido.jogos || !lido.marcas) return null;

  const marcas = Object.entries(lido.marcas).filter(([, marca]) => marca);
  const estado = {
    ...vazio(),
    idioma: lido.idioma === 'en' ? 'en' : 'pt',
    marcas: Object.fromEntries(marcas.map(([chave, marca]) => [chave, lerMarca(marca)])),
  };
  for (const { id, servidores } of JOGOS) {
    if (!lido.jogos[id]) continue;
    const conta = { ...contaNova(id), ...lido.jogos[id] };
    if (!(conta.servidor in servidores)) conta.servidor = servidorPadrao(jogoPorId(id));
    for (const campo of ['saldo', 'tiros', 'extra', 'arma', 'saldoEm', 'diasPerdidos']) conta[campo] = Number(conta[campo]) || 0;
    if (!Array.isArray(conta.semanaisFora)) conta.semanaisFora = [];
    if (!conta.diasMarcados) conta.diasMarcados = {};
    estado.jogos[id] = conta;
  }
  return estado;
}
