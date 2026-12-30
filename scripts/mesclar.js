const DIA = 24 * 3600e3;
const DATA = /^\d{4}-\d\d-\d\dT\d\d:\d\d(Z|[+-]\d\d:\d\d)?$/;

const igual = (nome) => nome.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const slug = (nome) => nome.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '');
const emMs = (data) => Date.parse(/(Z|[+-]\d\d:\d\d)$/.test(data) ? data : `${data}Z`);

export const ignorado = (dados, { nome }) => (dados.ignorar ?? []).some((outro) => igual(outro) === igual(nome));

// Evento que volta com o mesmo nome é outra edição: quem marcou a passada não fez a nova.
const outraEdicao = (atual, lido, agora) =>
  !atual.ciclo && atual.fim && lido.fim && emMs(atual.fim) <= agora && emMs(lido.fim) > agora;

// O nome cadastrado antes do evento abrir às vezes é só o começo do que a fonte usa depois.
const mesmoEvento = (atual, lido) => {
  const [a, b] = [igual(atual.nome), igual(lido.nome)];
  return a === b || ((a.startsWith(b) || b.startsWith(a)) && atual.inicio && atual.inicio.slice(0, 10) === lido.inicio?.slice(0, 10));
};

export const achar = (dados, lido, agora) =>
  [...dados.eventos, ...dados.endgame].find(
    (e) => e.id === lido.id || (mesmoEvento(e, lido) && !outraEdicao(e, lido, agora)),
  );

export const acharBanner = ({ banners = [] }, lido, agora) =>
  banners.find(
    (b) =>
      Boolean(b.arma) === Boolean(lido.arma) &&
      ((b.id && b.id === lido.id) || igual(b.nome) === igual(lido.nome ?? '')) &&
      !(b.fim && emMs(b.fim) <= agora),
  );

function mesclarBanners(dados, lidos, agora) {
  const avisos = [];
  dados.banners = (dados.banners ?? []).filter((b) => !b.fim || emMs(b.fim) > agora - DIA);
  for (const lido of lidos) {
    if (!DATA.test(lido.fim ?? '') || emMs(lido.fim) <= agora) continue;
    const atual = acharBanner(dados, lido, agora);
    if (atual) {
      if (lido.inicio) atual.inicio = lido.inicio;
      atual.fim = lido.fim;
      if (lido.previsto) atual.previsto = true;
      else delete atual.previsto;
    } else if (lido.nome) {
      dados.banners.push(lido);
      avisos.push(`banner novo: ${lido.nome}`);
    }
  }
  return avisos;
}

// A data vem da fonte. O prêmio só preenche o que está vazio: se discordar do que já tem, avisa em vez de trocar.
export function mesclar(dados, { eventos = [], banners = [], patch, patchFim, passe }, agora) {
  const avisos = mesclarBanners(dados, banners, agora);

  for (const { endgame, pagina, ...lido } of eventos) {
    if (ignorado(dados, lido) || (lido.fim && !DATA.test(lido.fim))) continue;
    if (lido.imagem && !lido.imagem.startsWith('https://')) delete lido.imagem;

    const atual = achar(dados, lido, agora);
    if (!atual) {
      const passada = [...dados.eventos, ...dados.endgame].find((e) => igual(e.nome) === igual(lido.nome));
      const id = passada ? `${slug(lido.nome)}-${lido.fim.slice(0, 10)}` : slug(lido.nome);
      const novo = { id, login: passada?.login, porDia: passada?.porDia, ...lido, valor: lido.valor ?? null };
      dados[endgame ? 'endgame' : 'eventos'].push(novo);
      avisos.push(`novo: ${lido.nome}`);
      continue;
    }
    for (const campo of ['inicio', 'fim', 'imagem', 'login', 'sorteio']) atual[campo] = lido[campo] ?? atual[campo];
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
  if (passe) dados.passe = passe;
  if (patchFim) {
    // O patch cadastrado já acabou, então essa data é do seguinte.
    if (emMs(dados.patch.fim) <= agora) dados.patch = dados.proximos?.shift() ?? {};
    dados.patch = { nome: patch ?? dados.patch.nome ?? null, fim: patchFim };
  }
  return avisos;
}
