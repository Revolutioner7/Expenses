import { partesParaMetas, apartarPartes } from "./autonomo.js";
import { emptyMonth } from "./utils.js";

/* Aviso de reparto al anotar un ingreso.
   Solo avisa de lo que el usuario ha decidido: los impuestos si ha activado Soy autónomo, y cada
   meta de ahorro que, al crearla, dijo que sí a que se lo recordaran al ingresar. Es solo un
   aviso: el dinero lo mueve él en su banco. Al marcar "ya lo he movido", la app anota sola un
   gasto en la categoría de la meta (que es de ahorro: sale del disponible, no cuenta como gasto). */

const redondo = (n) => Math.round(n * 100) / 100;

/* lo que toca apartar este mes para una meta: lo que le falta entre los meses que tiene */
export function cuotaMeta(m, aportado) {
  if (!(m?.plazoMeses > 0)) return 0;
  return redondo(Math.max(0, (m.total || 0) - (aportado || 0)) / m.plazoMeses);
}

/* filas del aviso para un ingreso. [] si no hay nada que avisar.
   aportadoPorMeta: { [metaId]: lo ya apartado }. Una meta que ya se ha apartado este mes
   (en el mes del ingreso) no vuelve a salir con el siguiente ingreso del mismo mes. */
export function filasReparto(inc, d, aportadoPorMeta = {}, mediaMensual = 0) {
  if (!inc || !(inc.amount > 0)) return [];
  const filas = [];
  if (d?.autonomo?.activo) {
    for (const p of partesParaMetas(inc, d.autonomo, mediaMensual)) {
      filas.push({ id: `aut:${p.clave}`, nombre: p.nombre, importe: p.importe, emoji: p.emoji, fechaLimite: p.fechaLimite, parte: p });
    }
  }
  const gastosMes = d?.months?.[inc.date.slice(0, 7)]?.expenses || [];
  const yaApartado = new Set(gastosMes.filter((e) => e.apartadoDe).map((e) => e.apartadoDe));
  for (const m of d?.metas || []) {
    if (!m.recordarAlIngresar || m.tipo !== "objetivo" || m.autonomo || m.fijoId) continue;
    if (yaApartado.has(`meta:${m.id}`)) continue;
    const importe = cuotaMeta(m, aportadoPorMeta[m.id]);
    if (importe <= 0) continue;
    filas.push({ id: `meta:${m.id}`, nombre: m.name, importe, emoji: "🎯", fechaLimite: null, metaId: m.id });
  }
  return filas;
}

/* anota como apartadas las filas marcadas: crea/actualiza las metas de autónomo si hace falta y
   añade un gasto por fila en la categoría de su meta (fecha del ingreso, o hoy si es futura) */
export function aplicarReparto(d, inc, filas, hoyISO, nuevoId) {
  if (!filas.length) return d;
  let out = d;
  let categorias = {};
  const partes = filas.filter((f) => f.parte).map((f) => f.parte);
  if (partes.length) {
    const r = apartarPartes(out, inc.id, partes, hoyISO, nuevoId);
    out = r.d;
    categorias = r.categorias;
  }
  const fecha = inc.date > hoyISO ? hoyISO : inc.date;
  const mes = fecha.slice(0, 7);
  const gastos = [];
  for (const f of filas) {
    const categoryId = f.parte ? categorias[f.parte.clave] : (out.metas || []).find((m) => m.id === f.metaId)?.categoryId;
    if (!categoryId) continue;
    gastos.push({ id: nuevoId(), name: `Apartado · ${f.nombre}`, amount: f.importe, categoryId, date: fecha, time: null, fixed: false, apartadoDe: f.id });
  }
  if (!gastos.length) return out;
  const cur = out.months?.[mes] || emptyMonth();
  return { ...out, months: { ...out.months, [mes]: { ...cur, expenses: [...(cur.expenses || []), ...gastos] } } };
}
