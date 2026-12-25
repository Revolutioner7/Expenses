/* ── Añadir gastos con Siri (solo en la app de iPhone) ──
   Siri no puede abrir los datos cifrados: deja cada gasto dictado en una cola local del iPhone
   (DinerikoSiri.swift) y la app los recoge, los anota y los cifra al abrirse. Para que Siri
   entienda "Supermercado", la app le pasa los NOMBRES de las categorías (sin importes), que se
   quedan sin cifrar en el propio iPhone. Decidido por Rodrigo el 6 dic de 2026. */
import { Capacitor, registerPlugin } from "@capacitor/core";
import { learnFrom, emptyMonth } from "./utils.js";
import { entenderDictado } from "./dictado.js";

const Siri = registerPlugin("DinerikoSiri");

export function siriDisponible() {
  try { return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios"; } catch (e) { return false; }
}

export async function publicarCategoriasSiri(categories) {
  if (!siriDisponible()) return;
  const lista = (categories || []).filter((c) => c?.id && c?.name).map((c) => ({ id: c.id, nombre: c.name, emoji: c.emoji || "" }));
  try { await Siri.categorias({ lista }); } catch (e) { /* sin Siri no pasa nada */ }
}

export async function leerGastosSiri() {
  if (!siriDisponible()) return [];
  try { const r = await Siri.pendientes(); return Array.isArray(r?.gastos) ? r.gastos : []; } catch (e) { return []; }
}

export async function confirmarGastosSiri(ids) {
  if (!siriDisponible() || !ids?.length) return;
  try { await Siri.borrar({ ids }); } catch (e) {}
}

/* Mete en los datos los gastos dictados que aún no estén (por id). Si su categoría ya no existe,
   van a "Otros" o a la primera categoría que no sea de ahorro. Devuelve los datos nuevos, los ids
   que ya estaban dentro antes de esta llamada (o eran basura): esos son los únicos que se pueden
   borrar de la cola, porque ya se guardaron; y cuántos se han añadido ahora. Los recién añadidos
   se borran de la cola en la siguiente pasada, cuando ya están guardados (si la app se cierra
   antes, vuelven a entrar y el id evita el duplicado). Función pura, para poder probarla. */
export function incorporarGastosSiri(d, gastos, pagoDefecto = null) {
  const ids = [];
  let nuevos = 0;
  const nuevosIds = [];   // ids de los gastos anotados ahora (para el aviso «Gasto añadido» con Deshacer)
  if (!d || !gastos?.length) return { data: d, ids, nuevos, nuevosIds: [] };
  const existe = new Set();
  for (const m of Object.values(d.months || {})) for (const e of m.expenses || []) existe.add(e.id);
  const cats = d.categories || [];
  const catIds = new Set(cats.map((c) => c.id));
  const respaldo = (cats.find((c) => c.id === "otros") || cats.find((c) => c.bucket !== "ahorro") || cats[0])?.id;
  let months = { ...(d.months || {}) };
  let learned = d.learned;
  for (const g of gastos) {
    // desde el 11 dic Siri manda lo dictado tal cual ("4,73 en Supermercado"); aquí se entiende
    // con el motor de la app (importe en cualquier formato, categoría por nombre o por comercio)
    const dicho = g?.texto ? entenderDictado(g.texto, cats, learned) : null;
    const amount = Math.round(Number(g?.importe ?? dicho?.importe) * 100) / 100;
    const fecha = /^\d{4}-\d{2}-\d{2}$/.test(g?.fecha || "") ? g.fecha : null;
    if (!g?.id || !fecha || !(amount > 0)) { if (g?.id) ids.push(g.id); continue; }   // basura: fuera de la cola
    if (existe.has(g.id)) { ids.push(g.id); continue; }   // ya anotado y guardado antes
    const categoryId = catIds.has(g.categoriaId) ? g.categoriaId : (catIds.has(dicho?.categoryId) ? dicho.categoryId : respaldo);
    if (!categoryId) continue;
    const conceptoDicho = String(g.concepto || dicho?.concepto || "").trim();
    const name = conceptoDicho || cats.find((c) => c.id === categoryId)?.name || "Gasto";
    const exp = {
      id: g.id, name, amount, categoryId, date: fecha, time: /^\d{2}:\d{2}$/.test(g.hora || "") ? g.hora : null,
      formaPago: pagoDefecto?.formaPago || null,
      bancoId: (pagoDefecto?.formaPago === "banco" || pagoDefecto?.formaPago === "domiciliado") ? (pagoDefecto.bancoId || null) : null,
      viaSiri: true,
    };
    const k = fecha.slice(0, 7);
    const cur = months[k] || emptyMonth();
    months[k] = { ...cur, expenses: [...(cur.expenses || []), exp] };
    if (conceptoDicho) learned = learnFrom(learned, name, categoryId);
    existe.add(g.id);
    nuevos++;
    nuevosIds.push(g.id);
  }
  return { data: nuevos ? { ...d, months, learned } : d, ids, nuevos, nuevosIds };
}
