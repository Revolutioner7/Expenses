import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import React from "react";
import { createRoot } from "react-dom/client";
import { act } from "react";
import App from "../src/App.jsx";
import { filasReparto, aplicarReparto, cuotaMeta } from "../src/lib/reparto.js";
import { apartarPartes, aplicarIngresoAMetas } from "../src/lib/autonomo.js";

const CATS = [
  { id: "super", name: "Supermercado", emoji: "🛒", color: "#2C6B5E", budget: null, bucket: "necesidad" },
  { id: "banco", name: "Banco e impuestos", emoji: "🏦", color: "#6B7B8C", budget: null, bucket: "necesidad" },
  { id: "cCoche", name: "Coche", emoji: "🎯", color: "#D99A2B", budget: null, bucket: "ahorro" },
];
const AUT = { activo: true, clientesEspana: false, retencion: false, nuevoAutonomo: false, ivaPct: 0, irpfPct: 20, umbral: 2000, cuotaId: "plana", cuotaFijoId: null, gestoria: 0, gestoriaFijoId: null };
const META = { id: "m1", tipo: "objetivo", name: "Coche", total: 1000, categoryId: "cCoche", plazoMeses: 10, recortesPendientes: [], recordarAlIngresar: true };
const base = (extra = {}) => ({ version: 8, categories: CATS, learned: {}, recurring: [], metas: [META], months: { "2026-10": { expenses: [], incomes: [] } }, ...extra });
let n = 0;
const nuevoId = () => `id${++n}`;

describe("Aviso de reparto · lógica", () => {
  it("la cuota de una meta es lo que falta entre los meses que le quedan", () => {
    expect(cuotaMeta(META, 0)).toBe(100);
    expect(cuotaMeta(META, 400)).toBe(60);
    expect(cuotaMeta({ ...META, plazoMeses: null }, 0)).toBe(0);
  });
  it("sin autónomo y sin recordatorios no hay nada que avisar", () => {
    const inc = { id: "i", amount: 3000, date: "2026-10-27" };
    expect(filasReparto(inc, base({ metas: [{ ...META, recordarAlIngresar: false }] }))).toEqual([]);
    expect(filasReparto(inc, base({ metas: [{ ...META, recordarAlIngresar: undefined }] }))).toEqual([]);
  });
  it("una meta con recordatorio sale con su cuota; las deudas, las de autónomo y las periódicas no", () => {
    const inc = { id: "i", amount: 3000, date: "2026-10-27" };
    const d = base({ metas: [META, { ...META, id: "m2", tipo: "deuda" }, { ...META, id: "m3", autonomo: { clave: "x" } }, { ...META, id: "m4", fijoId: "f" }] });
    const filas = filasReparto(inc, d, { m1: 200 });
    expect(filas.map((f) => [f.id, f.importe])).toEqual([["meta:m1", 80]]);
  });
  it("con autónomo activado salen los impuestos; apagado, no", () => {
    const inc = { id: "i", amount: 3000, date: "2026-10-27" };
    const filas = filasReparto(inc, base({ metas: [], autonomo: AUT }));
    expect(filas.map((f) => f.id)).toContain("aut:trim-2026-4T");
    expect(filasReparto(inc, base({ metas: [], autonomo: { ...AUT, activo: false } }))).toEqual([]);
  });
  it("una meta ya apartada este mes no vuelve a salir con el siguiente ingreso", () => {
    const inc = { id: "i", amount: 500, date: "2026-10-28" };
    const d = base({ months: { "2026-10": { incomes: [], expenses: [{ id: "e", name: "Apartado · Coche", amount: 100, categoryId: "cCoche", date: "2026-10-27", apartadoDe: "meta:m1" }] } } });
    expect(filasReparto(inc, d)).toEqual([]);
    expect(filasReparto({ ...inc, date: "2026-11-02" }, d).length).toBe(1); // otro mes: sí
  });
  it("aplicarReparto anota un gasto en la categoría de la meta, con la fecha del ingreso", () => {
    const inc = { id: "i", amount: 3000, date: "2026-10-27" };
    const filas = filasReparto(inc, base());
    const out = aplicarReparto(base(), inc, filas, "2026-10-27", nuevoId);
    const e = out.months["2026-10"].expenses[0];
    expect(e).toMatchObject({ name: "Apartado · Coche", amount: 100, categoryId: "cCoche", date: "2026-10-27", apartadoDe: "meta:m1", fixed: false });
  });
  it("un ingreso con fecha futura se anota con la de hoy", () => {
    const inc = { id: "i", amount: 3000, date: "2026-12-01" };
    const out = aplicarReparto(base(), inc, filasReparto(inc, base()), "2026-10-27", nuevoId);
    expect(out.months["2026-10"].expenses[0].date).toBe("2026-10-27");
  });
  it("las filas de autónomo crean su meta y anotan el gasto en su categoría; solo las marcadas", () => {
    const inc = { id: "i", amount: 3000, date: "2026-10-27" };
    const d = base({ metas: [], autonomo: AUT });
    const filas = filasReparto(inc, d, {}, 0);
    const soloTrim = filas.filter((f) => f.id === "aut:trim-2026-4T");
    const out = aplicarReparto(d, inc, soloTrim, "2026-10-27", nuevoId);
    expect(out.metas.map((m) => [m.name, m.total])).toEqual([["Impuestos 4T 2026", 600]]);
    const e = out.months["2026-10"].expenses[0];
    expect(e.amount).toBe(600);
    expect(out.categories.find((c) => c.id === e.categoryId).bucket).toBe("ahorro");
  });
  it("apartarPartes no cuenta dos veces un ingreso en la misma meta y no toca las demás", () => {
    const d = base({ metas: [], autonomo: AUT });
    const partes = [{ clave: "trim-2026-4T", nombre: "Impuestos 4T 2026", importe: 600, fechaLimite: "2027-01-20", emoji: "🧾" }, { clave: "renta-2026", nombre: "Renta 2026", importe: 120, fechaLimite: "2027-06-30", emoji: "🧾" }];
    const a = apartarPartes(d, "i", partes, "2026-10-27", nuevoId).d;
    const b = apartarPartes(a, "i", [partes[0]], "2026-10-27", nuevoId).d;
    expect(b.metas.map((m) => [m.name, m.total])).toEqual([["Impuestos 4T 2026", 600], ["Renta 2026", 120]]);
    expect(aplicarIngresoAMetas(a, "i", [partes[0]], "2026-10-27", nuevoId).metas.map((m) => m.name)).toEqual(["Impuestos 4T 2026"]);
  });
});

/* ── interfaz ── */
let root, div;
const ONB = { seedOnboard: { done: true, installId: "x", avisoActualizacionVisto: true } };
async function montar(seedData) {
  const disco = { "cuaderno-gastos-v1": JSON.stringify(seedData), "cosecha-onboarding-v1": JSON.stringify(ONB.seedOnboard) };
  window.storage = { get: async (k) => (disco[k] == null ? null : { value: disco[k] }), set: async (k, v) => { disco[k] = v; return {}; } };
  global.fetch = () => Promise.resolve({ ok: true });
  await act(async () => { root.render(React.createElement(App)); await new Promise((r) => setTimeout(r, 250)); });
  return disco;
}
const click = (el) => el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
const setVal = (el, v) => {
  Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value").set.call(el, v);
  el.dispatchEvent(new Event("input", { bubbles: true }));
};
const txt = () => document.body.textContent;
const btn = (t) => [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === t);
const tab = (t) => [...document.querySelectorAll(".cg-tab")].find((x) => x.textContent === t);
const guardado = (disco) => JSON.parse(disco["cuaderno-gastos-v1"]);
const espera = () => act(async () => { await new Promise((r) => setTimeout(r, 600)); });
const anotarIngreso = async (importe) => {
  await act(async () => { click(tab("Ingresos")); });
  await act(async () => { setVal(document.getElementById("cg-ilab"), "Factura"); });
  await act(async () => { setVal(document.getElementById("cg-iamt"), importe); });
  await act(async () => { click(btn("Añadir ingreso")); });
  await act(async () => { await new Promise((r) => setTimeout(r, 100)); });
};

describe("Aviso de reparto · interfaz", () => {
  beforeEach(() => {
    vi.setSystemTime(new Date(2026, 9, 27));
    div = document.createElement("div"); div.id = "root"; document.body.appendChild(div); root = createRoot(div);
    window.localStorage.clear();
  });
  afterEach(() => { act(() => root.unmount()); document.body.removeChild(div); vi.unstubAllGlobals(); vi.useRealTimers(); });

  it("sin autónomo ni recordatorios, anotar un ingreso no saca ningún aviso", async () => {
    await montar(base({ metas: [{ ...META, recordarAlIngresar: false }] }));
    await anotarIngreso("2500");
    expect(txt()).not.toContain("Toca apartar");
  });

  it("con una meta con recordatorio, avisa y 'Ya lo he movido' anota el gasto sin contarlo como gasto", async () => {
    const disco = await montar(base());
    await anotarIngreso("2500");
    expect(txt()).toContain("Toca apartar");
    expect(txt()).toContain("Coche");
    expect(txt()).toContain("100,00 €");
    await act(async () => { click(btn("Ya lo he movido (100,00 €)")); });
    await espera();
    expect(txt()).not.toContain("Toca apartar");
    const e = guardado(disco).months["2026-10"].expenses;
    expect(e.length).toBe(1);
    expect(e[0]).toMatchObject({ name: "Apartado · Coche", amount: 100, categoryId: "cCoche", apartadoDe: "meta:m1" });
  });

  it("'Aún no' cierra el aviso sin anotar nada", async () => {
    const disco = await montar(base());
    await anotarIngreso("2500");
    await act(async () => { click(btn("Aún no")); });
    await espera();
    expect(txt()).not.toContain("Toca apartar");
    expect(guardado(disco).months["2026-10"].expenses).toEqual([]);
  });

  it("desmarcar una fila deja fuera su gasto", async () => {
    const disco = await montar(base({ metas: [], autonomo: AUT }));
    await anotarIngreso("3000");
    expect(txt()).toContain("Impuestos 4T 2026");
    expect(txt()).toContain("Renta 2026");
    await act(async () => { click(document.querySelector('input[aria-label="Ya he movido Renta 2026"]')); });
    await act(async () => { click([...document.querySelectorAll("button")].find((b) => b.textContent.startsWith("Ya lo he movido"))); });
    await espera();
    const d = guardado(disco);
    expect(d.months["2026-10"].expenses.map((e) => [e.name, e.amount])).toEqual([["Apartado · Impuestos 4T 2026", 600]]);
    expect(d.metas.map((m) => m.name)).toEqual(["Impuestos 4T 2026"]);
  });

  it("la casilla de la meta: se pregunta al crearla y se puede quitar al editarla", async () => {
    const disco = await montar(base({ metas: [] }));
    await act(async () => { click(tab("Metas")); });
    await act(async () => { click(btn("+ Nueva")); });
    expect(txt()).toContain("¿Te lo recuerdo cada mes cuando ingreses?");
    await act(async () => { setVal(document.getElementById("cg-metaname"), "Viaje"); });
    await act(async () => { setVal(document.getElementById("cg-metatotal"), "600"); });
    await act(async () => { setVal(document.getElementById("cg-metacuota"), "100"); });
    await act(async () => { click(document.querySelector('[aria-label="Recordar al ingresar"] button:first-child')); });
    await act(async () => { click(btn("Crear meta")); });
    await espera();
    expect(guardado(disco).metas[0].recordarAlIngresar).toBe(true);
    // editar y quitarlo
    await act(async () => { click([...document.querySelectorAll(".cg-catrow button")].find((b) => b.textContent.includes("Viaje"))); });
    await act(async () => { click(document.querySelector('[aria-label="Recordar al ingresar"] button:last-child')); });
    await act(async () => { click(btn("Guardar cambios")); });
    await espera();
    expect(guardado(disco).metas[0].recordarAlIngresar).toBe(false);
  });
});
