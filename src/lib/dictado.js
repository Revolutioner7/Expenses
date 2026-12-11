/* ── Entender un gasto dicho en voz alta ("4,73 en Supermercado", "cuatro con setenta y tres de
   Mercadona", "Mercadona 4 euros con 73") ──
   Lo usa Siri: la frase fija de Apple no admite números, así que Siri pregunta "¿Qué gasto?" y lo
   que el usuario dice llega aquí como texto libre. Ley de Postel: aceptar el importe y la categoría
   como vengan. El mismo algoritmo (solo el importe y el nombre de categoría) está copiado en Swift
   (DinerikoSiri.swift, ParserSiri) para que Siri pueda confirmar la cifra en voz alta. */
import { detectCategory } from "./utils.js";

const plano = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

const UNIDADES = { cero: 0, un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9,
  diez: 10, once: 11, doce: 12, trece: 13, catorce: 14, quince: 15, dieciseis: 16, diecisiete: 17, dieciocho: 18, diecinueve: 19,
  veinte: 20, veintiun: 21, veintiuno: 21, veintiuna: 21, veintidos: 22, veintitres: 23, veinticuatro: 24, veinticinco: 25,
  veintiseis: 26, veintisiete: 27, veintiocho: 28, veintinueve: 29 };
const DECENAS = { treinta: 30, cuarenta: 40, cincuenta: 50, sesenta: 60, setenta: 70, ochenta: 80, noventa: 90 };
const CENTENAS = { cien: 100, ciento: 100, doscientos: 200, doscientas: 200, trescientos: 300, trescientas: 300,
  cuatrocientos: 400, cuatrocientas: 400, quinientos: 500, quinientas: 500, seiscientos: 600, seiscientas: 600,
  setecientos: 700, setecientas: 700, ochocientos: 800, ochocientas: 800, novecientos: 900, novecientas: 900 };
const esPalabraNumero = (t) => t in UNIDADES || t in DECENAS || t in CENTENAS || t === "mil";
const MONEDA = new Set(["euro", "euros", "eur", "€", "pavo", "pavos"]);
const CENTIMOS = new Set(["centimo", "centimos", "centimillos"]);
const SEPARADOR = new Set(["con", "coma"]);

/* lee un número escrito con palabras o cifras a partir de i; devuelve { valor, fin } o null */
function leerEntero(toks, i) {
  if (i >= toks.length) return null;
  if (/^\d+$/.test(toks[i])) return { valor: Number(toks[i]), fin: i + 1, cifras: toks[i].length };
  if (!esPalabraNumero(toks[i])) return null;
  let total = 0, actual = 0, j = i, leidas = 0;
  while (j < toks.length) {
    const t = toks[j];
    if (t in CENTENAS) actual += CENTENAS[t];
    else if (t in DECENAS) actual += DECENAS[t];
    else if (t in UNIDADES) actual += UNIDADES[t];
    else if (t === "mil") { total += (actual || 1) * 1000; actual = 0; }
    else if (t === "y" && leidas > 0 && j + 1 < toks.length && toks[j + 1] in UNIDADES) { j++; continue; }
    else break;
    leidas++; j++;
  }
  return leidas ? { valor: total + actual, fin: j, palabras: leidas } : null;
}

/* el importe dentro de un texto; devuelve { importe, inicio, fin } (índices de palabra) o null */
export function leerImporte(texto) {
  const limpio = plano(texto).replace(/€/g, " € ").replace(/(\d)\s*([.,'])\s*(\d)/g, "$1$2$3");
  const toks = limpio.split(/\s+/).filter(Boolean).map((t) => t.replace(/^[^\w€.,']+|[^\w€.,']+$/g, "").replace(/[.,']+$/, ""));
  // primero las cifras ("un café 1,20": el importe es 1,20, no el "un"), después las palabras
  const conCifras = toks.some((t) => /\d/.test(t));
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i];
    if (conCifras && !/\d/.test(t)) continue;
    // "4,73", "4.73", "1.234,56", "4'73"
    const dec = t.match(/^(\d{1,3}(?:\.\d{3})+|\d+)(?:[.,'](\d{1,2}))?$/);
    if (dec) {
      if (dec[2] !== undefined) {
        const entero = Number(dec[1].replace(/\./g, ""));
        const cent = dec[2].length === 1 ? Number(dec[2]) * 10 : Number(dec[2]);
        let fin = i + 1;
        while (fin < toks.length && (MONEDA.has(toks[fin]))) fin++;
        return { importe: Math.round((entero + cent / 100) * 100) / 100, inicio: i, fin };
      }
    }
    const ent = leerEntero(toks, i);
    if (!ent) continue;
    let j = ent.fin;
    while (j < toks.length && MONEDA.has(toks[j])) j++;
    let cent = 0;
    if (j < toks.length && SEPARADOR.has(toks[j])) {
      const sep = toks[j];
      const c = leerEntero(toks, j + 1);
      if (c && c.valor < 100) {
        cent = c.valor;
        // "cuatro coma cinco" = 4,50; "4,5" ya va arriba
        if (sep === "coma" && c.valor < 10 && (c.palabras === 1 || c.cifras === 1)) cent = c.valor * 10;
        j = c.fin;
        while (j < toks.length && CENTIMOS.has(toks[j])) j++;
      }
    }
    if (ent.valor === 0 && cent === 0) continue;
    // "un"/"una" sueltos son artículos ("un café"), no un euro, salvo "un euro" o "un euro con…"
    if (ent.palabras === 1 && ent.valor === 1 && /^un/.test(toks[i]) && j === ent.fin) continue;
    return { importe: Math.round((ent.valor + cent / 100) * 100) / 100, inicio: i, fin: j };
  }
  return null;
}

const RELLENO = new Set(["en", "de", "del", "la", "el", "los", "las", "por", "para", "a", "al", "un", "una", "gasto", "gastos",
  "categoria", "anade", "anadir", "apunta", "apuntar", "nuevo", "me", "he", "gastado", "pagado", "dineriko"]);

/* la categoría por su nombre ("en Supermercado", "de comer fuera", "super") */
export function categoriaPorNombre(texto, categories) {
  const t = " " + plano(texto).replace(/[^a-z0-9ñ\s]/g, " ").replace(/\s+/g, " ") + " ";
  let mejor = null;
  for (const c of categories || []) {
    const n = plano(c.name).replace(/[^a-z0-9ñ\s]/g, " ").replace(/\s+/g, " ").trim();
    if (!n) continue;
    if (t.includes(" " + n + " ")) { if (!mejor || n.length > mejor.n.length) mejor = { c, n }; continue; }
    // "super" → Supermercado: una palabra dicha de 5+ letras que empieza el nombre
    const palabras = t.trim().split(" ").filter((w) => w.length >= 5 && !RELLENO.has(w));
    if (!mejor && palabras.some((w) => n.startsWith(w))) mejor = { c, n };
  }
  return mejor ? mejor.c : null;
}

/* todo junto: { importe, categoryId, concepto } a partir de lo dictado */
export function entenderDictado(texto, categories, learned = {}) {
  const imp = leerImporte(texto);
  const cat = categoriaPorNombre(texto, categories);
  // concepto: lo dicho sin el importe, sin el nombre de la categoría y sin palabras de relleno
  const originales = String(texto || "").replace(/€/g, " € ").split(/\s+/).filter(Boolean);
  const planos = originales.map((w) => plano(w).replace(/^[^\w€.,']+|[^\w€.,']+$/g, "").replace(/[.,']+$/, ""));
  const catPalabras = new Set(cat ? plano(cat.name).split(/[^a-z0-9ñ]+/).filter(Boolean) : []);
  // los índices de leerImporte cuentan sobre el texto plano partido igual que aquí, salvo cifras con espacios
  const fuera = new Set();
  if (imp) {
    const sub = leerImporte(planos.join(" "));
    if (sub) for (let k = sub.inicio; k < sub.fin; k++) fuera.add(k);
  }
  const resto = originales.filter((w, k) => {
    const p = planos[k];
    if (fuera.has(k) || !p) return false;
    if (RELLENO.has(p) || MONEDA.has(p) || CENTIMOS.has(p)) return false;
    if (catPalabras.has(p)) return false;
    if (cat && p.length >= 5 && plano(cat.name).startsWith(p)) return false;
    return true;
  });
  // sin "con"/"y" sueltos al principio o al final ("con Gemma" sí, "… con" no)
  while (resto.length && /^(con|y)$/i.test(plano(resto[0]))) resto.shift();
  while (resto.length && /^(con|y)$/i.test(plano(resto[resto.length - 1]))) resto.pop();
  let concepto = resto.join(" ").replace(/[.,;:]+$/g, "").trim();
  if (concepto) concepto = concepto[0].toUpperCase() + concepto.slice(1);
  let categoryId = cat?.id || null;
  if (!categoryId && concepto) categoryId = detectCategory(concepto, categories || [], learned || {});
  return { importe: imp?.importe ?? null, categoryId, concepto };
}
