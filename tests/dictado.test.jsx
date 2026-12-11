import { describe, it, expect } from "vitest";
import { entenderDictado, leerImporte } from "../src/lib/dictado.js";
import { incorporarGastosSiri } from "../src/lib/siri.js";

const cats = [
  { id: "super", name: "Supermercado", bucket: "necesidad" },
  { id: "comerfuera", name: "Comer fuera", bucket: "deseo" },
  { id: "transporte", name: "Transporte", bucket: "necesidad" },
  { id: "otros", name: "Otros", bucket: "deseo" },
];
const learned = { mercadona: { super: 2 }, gasolina: { transporte: 1 } };

describe("Entender un gasto dictado a Siri", () => {
  it.each([
    ["4,73 en Supermercado", 4.73, "super", ""],
    ["cuatro con setenta y tres de Mercadona", 4.73, "super", "Mercadona"],
    ["Mercadona 4 euros con 73", 4.73, "super", "Mercadona"],
    ["4.73 super", 4.73, "super", ""],
    ["12 euros comer fuera cena con Gemma", 12, "comerfuera", "Cena con Gemma"],
    ["doscientos cincuenta en transporte gasolina", 250, "transporte", "Gasolina"],
    ["quince euros con cincuenta céntimos en el bar", 15.5, "comerfuera", "Bar"],
    ["Gasolina 45€", 45, "transporte", "Gasolina"],
    ["un café 1,20", 1.2, "comerfuera", "Café"],
    ["cena con amigos treinta y dos euros", 32, "comerfuera", "Cena con amigos"],
    ["1.234,56 en otros", 1234.56, "otros", ""],
  ])("%s", (texto, importe, categoria, concepto) => {
    const r = entenderDictado(texto, cats, learned);
    expect(r.importe).toBe(importe);
    expect(r.categoryId).toBe(categoria);
    expect(r.concepto).toBe(concepto);
  });
  it("cuatro coma cinco son 4,50 y veintidós con diez son 22,10; sin número no hay importe", () => {
    expect(leerImporte("cuatro coma cinco").importe).toBe(4.5);
    expect(leerImporte("veintidós con diez").importe).toBe(22.1);
    expect(leerImporte("en el super")).toBe(null);
    expect(leerImporte("4,73.").importe).toBe(4.73);
  });
  it("lo que llega de Siri como texto entra con concepto y categoría entendidos", () => {
    const d = { categories: cats, months: {}, learned };
    const r = incorporarGastosSiri(d, [{ id: "siri-9", texto: "cuatro con setenta y tres de Mercadona", importe: 4.73, fecha: "2026-12-11", hora: "18:20" }]);
    const e = r.data.months["2026-12"].expenses[0];
    expect(e).toMatchObject({ name: "Mercadona", amount: 4.73, categoryId: "super", date: "2026-12-11" });
  });
});
