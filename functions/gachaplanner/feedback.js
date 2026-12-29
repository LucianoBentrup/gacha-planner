const TELAS = ['prazos', 'eventos', 'pulls', 'ajustes'];
const IDIOMAS = ['pt', 'en'];
const POR_DIA = 200;

const TABELA = 'CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY, dia TEXT, tela TEXT, idioma TEXT, texto TEXT)';

const responder = (status) => new Response(null, { status });

// O site pergunta aqui se há onde guardar antes de mostrar o botão.
export const onRequestGet = ({ env }) => responder(env.BANCO ? 204 : 404);

export async function onRequestPost({ request, env }) {
  if (!env.BANCO) return responder(404);
  if (request.headers.get('Origin') !== new URL(request.url).origin) return responder(403);

  const corpo = await request.json().catch(() => null);
  const texto = typeof corpo?.texto === 'string' ? corpo.texto.trim() : '';
  if (!texto || texto.length > 2000 || !TELAS.includes(corpo.tela) || !IDIOMAS.includes(corpo.idioma)) return responder(400);

  await env.BANCO.prepare(TABELA).run();
  const dia = new Date().toISOString().slice(0, 10);
  // O teto evita que alguém encha o banco.
  const { meta } = await env.BANCO.prepare(
    'INSERT INTO feedback (dia, tela, idioma, texto) SELECT ?1, ?2, ?3, ?4 WHERE (SELECT COUNT(*) FROM feedback WHERE dia = ?1) < ?5',
  )
    .bind(dia, corpo.tela, corpo.idioma, texto, POR_DIA)
    .run();
  return responder(meta.changes ? 204 : 429);
}
