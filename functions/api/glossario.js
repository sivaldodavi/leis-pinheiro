import { json, limite } from "./_lib.js";
import { carregarGlossario } from "./_glossario.js";

export async function onRequestGet({ env, request }) {
  const url = new URL(request.url);
  const itens = await carregarGlossario(env, limite(url, 50));
  return json({ total: itens.length, itens });
}
