import { describe, it, expect } from "vitest";
import { cuatroConElegida, ordenarCategorias } from "../src/components/rueda.jsx";
import { instalarCursorAlFinal } from "../src/lib/cursorFinal.js";

const cats = [
  { id: "a", name: "Supermercado" }, { id: "b", name: "Comer fuera" }, { id: "c", name: "Transporte" },
  { id: "d", name: "Vivienda" }, { id: "e", name: "Ocio" }, { id: "f", name: "Ahorro" },
];

describe("rueda de categorías", () => {
  it("las 4 de siempre, con la elegida delante si estaba fuera", () => {
    expect(cuatroConElegida(cats, "b").map((c) => c.id)).toEqual(["a", "b", "c", "d"]);
    expect(cuatroConElegida(cats, "f").map((c) => c.id)).toEqual(["f", "a", "b", "c"]);
  });
  it("ordena de la A a la Z sin mirar mayúsculas", () => {
    expect(ordenarCategorias(cats, "az").map((c) => c.name)).toEqual(["Ahorro", "Comer fuera", "Ocio", "Supermercado", "Transporte", "Vivienda"]);
  });
  it("ordena por recientes y deja el resto de la A a la Z detrás", () => {
    expect(ordenarCategorias(cats, "recientes", ["e", "a"]).map((c) => c.id)).toEqual(["e", "a", "f", "b", "c", "d"]);
  });
});

describe("cursor al final", () => {
  it("al entrar en una casilla, el cursor queda al final", () => {
    instalarCursorAlFinal(document);
    const input = document.createElement("input");
    input.type = "text"; input.value = "Supermercado";
    document.body.appendChild(input);
    input.focus();
    input.setSelectionRange(0, 0);           // como si el navegador lo pusiera donde se tocó
    input.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(input.selectionStart).toBe(12);
    expect(input.selectionEnd).toBe(12);
  });
});
