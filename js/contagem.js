import { lerEstado } from './estado.js';
import { diaDe, periodosDe } from './periodos.js';

const CHAVE = 'gacha-planner-contagem';
const POR_PEDIDO = 50;

function itensDe({ jogos, marcas }) {
  const { dia, semana, mes } = periodosDe(diaDe(Date.now()));
  const usa = Object.values(jogos).some((conta) => conta.ativo);
  const visita = [dia, semana, mes].flatMap((periodo) => [`${periodo}/abriu`, ...(usa ? [`${periodo}/usou`] : [])]);
  // O que foi marcado em outro mês já contou lá.
  const feitos = Object.keys(marcas).filter(
    (chave) => marcas[chave].estado === 'feito' && periodosDe(diaDe(marcas[chave].em)).mes === mes,
  );
  return [...visita, ...feitos.map((chave) => `${mes}/${chave}`)];
}

async function contar() {
  try {
    const itens = itensDe(lerEstado());
    // Quem troca de rede chegaria com outro IP. Guardar o que já foi enviado evita contar de novo.
    const contados = (JSON.parse(localStorage.getItem(CHAVE)) ?? []).filter((item) => itens.includes(item));
    const novos = itens.filter((item) => !contados.includes(item)).slice(0, POR_PEDIDO);
    if (!novos.length) return;
    const { ok } = await fetch('contagem', { method: 'POST', body: JSON.stringify({ itens: novos }), keepalive: true });
    if (ok) localStorage.setItem(CHAVE, JSON.stringify([...contados, ...novos]));
  } catch {
    // Sem contagem o site funciona igual.
  }
}

contar();
// Só ao sair, pra não contar o que a pessoa marcou sem querer e desmarcou em seguida.
document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && contar());
