import { describe, it, expect } from "vitest";
import { incorporarGastosSiri } from "../src/lib/siri.js";

const base = () => ({
  categories: [
    { id: "super", name: "Supermercado", emoji: "🛒", bucket: "necesidad" },
    { id: "otros", name: "Otros", emoji: "📦", bucket: "deseo" },
  ],
  months: { "2026-12": { incomes: [], expenses: [{ id: "e1", name: "Pan", amount: 1, categoryId: "super", date: "2026-12-01" }], applied: {} } },
  learned: {},
});
const g = (extra = {}) => ({ id: "siri-1", importe: 4.73, categoriaId: "super", concepto: "Supermercado", fecha: "2026-12-06", hora: "11:20", ...extra });

describe("Gastos dictados a Siri", () => {
  it("entran en su mes con importe, categoría, fecha y hora, y la forma de pago por defecto", () => {
    const r = incorporarGastosSiri(base(), [g()], { formaPago: "efectivo", bancoId: null });
    const e = r.data.months["2026-12"].expenses.find((x) => x.id === "siri-1");
    expect(e).toMatchObject({ name: "Supermercado", amount: 4.73, categoryId: "super", date: "2026-12-06", time: "11:20", formaPago: "efectivo", viaSiri: true });
    expect(r.nuevos).toBe(1);
    expect(r.ids).toEqual([]);   // recién añadido: se borra de la cola en la siguiente pasada
  });
  it("no se duplican: si ya estaba, solo se confirma para borrarlo de la cola", () => {
    const una = incorporarGastosSiri(base(), [g()]).data;
    const dos = incorporarGastosSiri(una, [g()]);
    expect(dos.nuevos).toBe(0);
    expect(dos.ids).toEqual(["siri-1"]);
    expect(dos.data.months["2026-12"].expenses.filter((x) => x.id === "siri-1").length).toBe(1);
  });
  it("si la categoría ya no existe va a Otros; un mes nuevo se crea", () => {
    const r = incorporarGastosSiri(base(), [g({ categoriaId: "borrada", fecha: "2027-01-02", concepto: "" })]);
    const e = r.data.months["2027-01"].expenses[0];
    expect(e.categoryId).toBe("otros");
    expect(e.name).toBe("Otros");
  });
  it("lo inválido (importe 0 o sin fecha) no entra y sale de la cola", () => {
    const r = incorporarGastosSiri(base(), [g({ id: "a", importe: 0 }), g({ id: "b", fecha: "ayer" })]);
    expect(r.nuevos).toBe(0);
    expect(r.ids.sort()).toEqual(["a", "b"]);
    expect(r.data.months["2026-12"].expenses.length).toBe(1);
  });
  it("redondea a céntimos y aprende el concepto dictado", () => {
    const r = incorporarGastosSiri(base(), [g({ importe: 4.7349, concepto: "Mercadona" })]);
    expect(r.data.months["2026-12"].expenses.find((x) => x.id === "siri-1").amount).toBe(4.73);
    expect(JSON.stringify(r.data.learned)).toContain("super");
  });
});

import { parseAmount } from "../src/lib/utils.js";
describe("Importe aceptado como venga (ley de Postel)", () => {
  it("entiende las formas habituales de escribir 4,73", () => {
    for (const t of ["4,73", "4.73", "4,73 €", "€4,73", "4 73", "4'73", "4,73 euros"]) expect(parseAmount(t)).toBe(4.73);
    expect(parseAmount("1.234,56")).toBe(1234.56);
    expect(parseAmount("1 234,56")).toBe(1234.56);
    expect(Number.isNaN(parseAmount("abc"))).toBe(true);
  });
});
