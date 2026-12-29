const DIA = 24 * 3600e3;
const DATA = /^\d{4}-\d\d-\d\dT\d\d:\d\d(Z|[+-]\d\d:\d\d)?$/;

const igual = (nome) => nome.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const slug = (nome) => nome.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
const emMs = (data) => Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(data) ? data : `${data}Z`);

export const ignorado = (dados, { nome }) => (dados.ignorar ?? []).some((outro) => igual(outro) === igual(nome));

export const achar = (dados, lido) =>
  [...dados.eventos, ...dados.endgame].find((e) => e.id === lido.id || igual(e.nome) === igual(lido.nome));

// A data vem da fonte. O prêmio só preenche o que está vazio: se discordar do que já tem, avisa em vez de trocar.
export function mesclar(dados, { eventos, patchFim }, agora) {
  const avisos = [];

  for (const { endgame, pagina, ...lido } of eventos) {
    if (ignorado(dados, lido) || (lido.fim && !DATA.test(lido.fim))) continue;
    if (lido.imagem && !lido.imagem.startsWith('https://')) delete lido.imagem;

    const atual = achar(dados, lido);
    if (!atual) {
      dados[endgame ? 'endgame' : 'eventos'].push({ id: slug(lido.nome), ...lido, valor: lido.valor ?? null });
      avisos.push(`novo: ${lido.nome}`);
      continue;
    }
    for (const campo of ['inicio', 'fim', 'imagem']) atual[campo] = lido[campo] ?? atual[campo];
    if (lido.valor !== undefined) {
      if (atual.valor === null) Object.assign(atual, { valor: lido.valor, tiros: lido.tiros });
      else if (atual.valor !== lido.valor || atual.tiros !== lido.tiros) {
        avisos.push(`prêmio diferente em ${lido.nome}: aqui ${atual.valor} + ${atual.tiros ?? 0}, na fonte ${lido.valor} + ${lido.tiros ?? 0}`);
      }
    }
    if (lido.fim) {
      delete atual.semData;
      if (lido.previsto) atual.previsto = true;
      else delete atual.previsto;
    }
  }

  // Quem marcou "feito" ainda conta com o evento por um tempo depois que ele acaba.
  for (const lista of ['eventos', 'endgame']) {
    dados[lista] = dados[lista].filter((e) => !e.fim || e.ciclo || emMs(e.fim) > agora - 45 * DIA);
  }
  if (patchFim) dados.patch = { nome: dados.patch.nome, fim: patchFim };
  return avisos;
}
