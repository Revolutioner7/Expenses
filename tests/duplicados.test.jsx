import { describe, it, expect } from "vitest";
import { nombresParecidos, fijoParecido, posiblesDuplicados, categoriaConMismoNombre, claveDuplicado } from "../src/lib/duplicados.js";

const mes = {
  applied: { p1: true },
  expenses: [
    { id: "f", name: "2a Hipoteca", amount: 289, fixed: true, date: "2026-12-01" },
    { id: "m", name: "2a hipoteca", amount: 288, date: "2026-12-05" },
    { id: "a1", name: "Acupuntor", amount: 45, date: "2026-12-02" },
    { id: "a2", name: "Acupuntor", amount: 45, date: "2026-12-09" },
    { id: "s1", name: "Supermercado", amount: 32, date: "2026-12-03" },
    { id: "s2", name: "Supermercado", amount: 25, date: "2026-12-03" },
  ],
};

describe("duplicados", () => {
  it("nombres parecidos", () => {
    expect(nombresParecidos("2a Hipoteca", "2a hipoteca")).toBe(true);
    expect(nombresParecidos("Hipoteca", "Hipoteca casa")).toBe(true);
    expect(nombresParecidos("Netflix", "Spotify")).toBe(false);
  });
  it("avisa al anotar a mano un fijo ya apuntado este mes", () => {
    const f = fijoParecido({ name: "2a hipoteca", amount: 288 }, mes, [], "2026-12");
    expect(f).toMatchObject({ nombre: "2a Hipoteca", importe: 289, dia: 1, yaApuntado: true });
    expect(fijoParecido({ name: "Cena", amount: 20 }, mes, [], "2026-12")).toBeNull();
    expect(fijoParecido({ name: "2a hipoteca", amount: 30 }, mes, [], "2026-12")).toBeNull();
  });
  it("avisa también si el fijo aún no se ha apuntado pero toca este mes", () => {
    const rec = [{ id: "r", kind: "gasto", name: "Gimnasio", amount: 40, day: 20, every: 1, since: "2026-01" }];
    const f = fijoParecido({ name: "gimnasio", amount: 40 }, { expenses: [], applied: {} }, rec, "2026-12");
    expect(f).toMatchObject({ nombre: "Gimnasio", dia: 20, yaApuntado: false });
  });
  it("detecta fijo + manual, no compras repetidas en días distintos ni importes distintos", () => {
    const d = posiblesDuplicados(mes);
    expect(d.map((x) => [x.a.id, x.b.id])).toEqual([["f", "m"]]);
  });
  it("detecta dos manuales iguales el mismo día", () => {
    const d = posiblesDuplicados({ expenses: [
      { id: "x", name: "Taxi", amount: 12.5, date: "2026-12-04" },
      { id: "y", name: "taxi", amount: 12.5, date: "2026-12-04" }] });
    expect(d).toHaveLength(1);
  });
  it("respeta los pares marcados como distintos", () => {
    expect(posiblesDuplicados(mes, [claveDuplicado("m", "f")])).toHaveLength(0);
  });
  it("propone la categoría que se llama igual que el fijo", () => {
    const cats = [{ id: "viv", name: "Vivienda" }, { id: "prhi", name: "2a Hipoteca" }];
    expect(categoriaConMismoNombre("2a hipoteca", cats, [])?.id).toBe("prhi");
    expect(categoriaConMismoNombre("Luz", cats, [])).toBeNull();
    expect(categoriaConMismoNombre("Viaje Japón", cats, [{ name: "Viaje Japón", categoryId: "viv" }])?.id).toBe("viv");
  });
});
