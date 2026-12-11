/* ── Evitar gastos apuntados dos veces ──
   Caso real (11 dic): el fijo "2a Hipoteca" (289 €, Vivienda) se apuntó solo el día 1 y el 5 se
   apuntó a mano "2a hipoteca" (288 €, categoría 2a Hipoteca). Tres defensas:
   1. aviso al anotar a mano algo parecido a un fijo de ese mes (`fijoParecido`);
   2. al crear o editar un fijo, proponer la categoría que se llama igual (`categoriaConMismoNombre`);
   3. tarjeta en Resumen con los posibles duplicados del mes (`posiblesDuplicados`).
   Para no molestar con compras repetidas de verdad (el acupuntor cada semana, dos súper distintos),
   solo cuenta como sospechoso: un fijo + un apunte a mano parecidos, o dos apuntes a mano iguales
   el mismo día. */
import { norm, dueIn } from "./utils.js";

const palabras = (s) => norm(s).split(" ").filter((w) => w.length >= 2);

export function nombresParecidos(a, b) {
  const x = norm(a).trim(), y = norm(b).trim();
  if (!x || !y) return false;
  if (x === y) return true;
  const corto = x.length <= y.length ? x : y, largo = corto === x ? y : x;
  if (corto.length >= 4 && largo.includes(corto)) return true;
  const A = new Set(palabras(x)), B = new Set(palabras(y));
  const comunes = [...A].filter((w) => B.has(w) && w.length >= 3).length;
  return comunes > 0 && comunes / Math.min(A.size, B.size) >= 0.6;
}

const importeCerca = (a, b, margen = 0.1) => Math.abs(a - b) <= Math.max(2, margen * Math.max(a, b));

/* el fijo de ese mes que se parece al gasto que se va a anotar a mano: { nombre, importe, dia, yaApuntado } */
export function fijoParecido(gasto, month, recurring, monthKey) {
  if (!gasto?.name) return null;
  for (const e of month?.expenses || []) {
    if (!e.fixed || e.id === gasto.id) continue;
    if (nombresParecidos(e.name, gasto.name) && importeCerca(e.amount, gasto.amount, 0.25)) {
      return { nombre: e.name, importe: e.amount, dia: Number(String(e.date).slice(8, 10)), yaApuntado: true };
    }
  }
  const applied = month?.applied || {};
  for (const r of recurring || []) {
    if (r.kind !== "gasto" || r.active === false || applied[r.id] || !dueIn(r, monthKey)) continue;
    if (nombresParecidos(r.name, gasto.name) && importeCerca(r.amount, gasto.amount, 0.25)) {
      return { nombre: r.name, importe: r.amount, dia: r.day, yaApuntado: false };
    }
  }
  return null;
}

/* categoría (o la de una meta) que se llama igual que el concepto del fijo */
export function categoriaConMismoNombre(nombre, categories, metas) {
  const n = norm(nombre).trim();
  if (n.length < 3) return null;
  const cat = (categories || []).find((c) => norm(c.name).trim() === n);
  if (cat) return cat;
  const meta = (metas || []).find((m) => norm(m.name).trim() === n && m.categoryId);
  return meta ? (categories || []).find((c) => c.id === meta.categoryId) || null : null;
}

export const claveDuplicado = (a, b) => [a, b].sort().join("|");

/* parejas sospechosas del mes: [{ a, b, clave }] (a = el que se queda, b = el que sobra) */
export function posiblesDuplicados(month, revisados = []) {
  const vistos = new Set(revisados || []);
  const gastos = month?.expenses || [];
  const out = [];
  for (let i = 0; i < gastos.length; i++) {
    for (let j = i + 1; j < gastos.length; j++) {
      const x = gastos[i], y = gastos[j];
      if (x.fixed && y.fixed) continue;
      if (!nombresParecidos(x.name, y.name)) continue;
      let sospecha = false;
      if (x.fixed || y.fixed) sospecha = importeCerca(x.amount, y.amount, 0.1);
      else sospecha = x.date === y.date && Math.abs(x.amount - y.amount) < 0.005;
      if (!sospecha) continue;
      const clave = claveDuplicado(x.id, y.id);
      if (vistos.has(clave)) continue;
      const [a, b] = x.fixed ? [x, y] : y.fixed ? [y, x] : [x, y];
      out.push({ a, b, clave });
    }
  }
  return out;
}
