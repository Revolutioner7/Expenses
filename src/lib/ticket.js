/* ── Foto del ticket (29 dic 2026, decidido por Rodrigo) ──
   Solo en la app de iPhone: el escáner del sistema hace la foto y Vision lee el texto dentro del
   móvil (ios/App/App/DinerikoTicket.swift). Aquí se coloca ese texto como en el papel (líneas en
   orden, importes alineados a la derecha) y se sacan el total, el comercio, la fecha y la forma de
   pago. La foto no se guarda: el gasto solo lleva el texto (`expense.ticket`), unos pocos KB. */
import { Capacitor, registerPlugin } from "@capacitor/core";

const Ticket = registerPlugin("DinerikoTicket");
const ANCHO = 42;   // columnas de un ticket típico

export function ticketDisponible() {
  try { return Capacitor.isNativePlatform() && Capacitor.getPlatform() === "ios"; } catch (e) { return false; }
}

/* abre el escáner; devuelve las líneas leídas, o null si se cancela */
export async function escanearTicket() {
  try {
    const r = await Ticket.escanear();
    return r?.lineas || [];
  } catch (e) {
    if (String(e?.message || e).includes("cancelado")) return null;
    throw e;
  }
}

/* trozos de texto con caja (0-1) → texto con la forma del ticket */
export function textoDeLineas(trozos) {
  const validos = (trozos || []).filter((t) => t && typeof t.texto === "string" && t.texto.trim());
  if (!validos.length) return "";
  const altos = validos.map((t) => t.h || 0.02).sort((a, b) => a - b);
  const altoMedio = altos[Math.floor(altos.length / 2)] || 0.02;
  const ordenados = [...validos].sort((a, b) => (a.pagina || 0) - (b.pagina || 0) || (a.y + a.h / 2) - (b.y + b.h / 2));
  const filas = [];
  for (const t of ordenados) {
    const cy = t.y + (t.h || 0) / 2;
    const fila = filas.find((f) => f.pagina === (t.pagina || 0) && Math.abs(f.cy - cy) < altoMedio * 0.6);
    if (fila) { fila.trozos.push(t); fila.cy = (fila.cy * (fila.trozos.length - 1) + cy) / fila.trozos.length; }
    else filas.push({ pagina: t.pagina || 0, cy, trozos: [t] });
  }
  filas.sort((a, b) => a.pagina - b.pagina || a.cy - b.cy);
  const salida = [];
  let pagina = filas[0].pagina;
  for (const f of filas) {
    if (f.pagina !== pagina) { salida.push(""); pagina = f.pagina; }
    let linea = "";
    for (const t of [...f.trozos].sort((a, b) => a.x - b.x)) {
      const txt = t.texto.trim();
      const derecha = (t.x + (t.w || 0)) > 0.75;   // importes: pegados al margen derecho
      const ideal = derecha ? Math.round((t.x + (t.w || 0)) * ANCHO) - txt.length : Math.round(t.x * ANCHO);
      const inicio = Math.max(linea.length ? linea.length + 1 : 0, ideal);
      linea = linea.padEnd(inicio, " ") + txt;
    }
    salida.push(linea.replace(/\s+$/, ""));
  }
  // quita el margen izquierdo que tengan todas las líneas
  const margen = Math.min(...salida.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  return salida.map((l) => l.slice(margen)).join("\n");
}

const RE_IMPORTE = /(?<![\d.,])-?(\d{1,3}(?:[.\s]\d{3})+|\d+)[.,](\d{2})(?![\d])/g;
const importes = (linea) => [...linea.matchAll(RE_IMPORTE)].map((m) => {
  const v = Number(m[1].replace(/[.\s]/g, "") + "." + m[2]);
  return m[0].startsWith("-") ? -v : v;
});
const sinAcentos = (s) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();

function buscarTotal(lineas) {
  const malas = /SUB\s*TOTAL|TOTAL\s*(IVA|I\.V\.A|DTO|DESC|AHORR|ARTIC|UNIDAD|PUNTOS)|BASE\s*IMP|CUOTA/;
  const candidatos = [];
  lineas.forEach((l, i) => {
    const L = sinAcentos(l);
    if (!/TOTAL|A PAGAR|IMPORTE/.test(L) || malas.test(L)) return;
    let v = importes(l).filter((x) => x > 0);
    if (!v.length && lineas[i + 1]) v = importes(lineas[i + 1]).filter((x) => x > 0);
    if (v.length) candidatos.push({ v: v[v.length - 1], fuerte: /TOTAL/.test(L) });
  });
  const fuertes = candidatos.filter((c) => c.fuerte);
  const lista = fuertes.length ? fuertes : candidatos;
  if (lista.length) return Math.max(...lista.map((c) => c.v));
  // sin la palabra TOTAL: el importe más alto, sin contar lo entregado en efectivo ni el cambio
  const resto = lineas.filter((l) => !/ENTREG|CAMBIO|DEVOL|RECIBIDO/.test(sinAcentos(l))).flatMap(importes).filter((x) => x > 0);
  return resto.length ? Math.max(...resto) : null;
}

const RUIDO_CABECERA = /FACTURA|TICKET|SIMPLIFICAD|C\.?I\.?F|N\.?I\.?F|TEL[EÉ:.\s]|TLF|C\/|CALLE|AVDA|AVENIDA|PLAZA|WWW|HTTP|@|\bCP\b|BIENVENID|GRACIAS/;
function buscarComercio(lineas) {
  for (const l of lineas.slice(0, 6)) {
    const t = l.trim();
    const letras = (t.match(/\p{L}/gu) || []).length;
    if (letras < 3 || letras / t.replace(/\s/g, "").length < 0.6) continue;
    if (RUIDO_CABECERA.test(sinAcentos(t))) continue;
    const limpio = t.replace(/[,.\s]*\b(S\.?\s?A\.?\s?U?\.?|S\.?\s?L\.?\s?U?\.?)\s*$/i, "").replace(/\s{2,}/g, " ").trim();
    return limpio.toLowerCase().replace(/(^|[\s(-])(\p{L})/gu, (m, a, b) => a + b.toUpperCase());
  }
  return null;
}

function buscarFecha(lineas, hoy) {
  for (const l of lineas) {
    const m = l.match(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\b/);
    if (!m) continue;
    const d = +m[1], mes = +m[2]; let a = +m[3]; if (a < 100) a += 2000;
    if (mes < 1 || mes > 12 || d < 1 || d > 31) continue;
    const iso = `${a}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    const f = new Date(`${iso}T12:00:00`);
    if (isNaN(f) || f.getDate() !== d) continue;
    if (hoy && iso > hoy) continue;   // nunca una fecha futura
    return iso;
  }
  return null;
}

function buscarFormaPago(lineas) {
  const L = sinAcentos(lineas.join("\n"));
  if (/TARJETA|VISA|MASTERCARD|MAESTRO|CONTACTLESS|DEBITO|CREDITO|DATAFONO|\bTPV\b|APPLE PAY|GOOGLE PAY/.test(L)) return "banco";
  if (/EFECTIVO|CONTADO|ENTREGADO/.test(L)) return "efectivo";
  return null;
}

/* texto del ticket → lo que se puede rellenar en «Nuevo gasto» */
export function leerTicket(texto, hoy = null) {
  const lineas = String(texto || "").split("\n").map((l) => l.trimEnd()).filter((l) => l.trim());
  return {
    total: buscarTotal(lineas),
    comercio: buscarComercio(lineas),
    fecha: buscarFecha(lineas, hoy),
    formaPago: buscarFormaPago(lineas),
  };
}
