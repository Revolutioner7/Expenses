import { describe, it, expect, beforeEach } from "vitest";
import { TEMA_KEY, temaActual, aplicarTema, cambiarTema } from "../src/lib/tema.js";

const attr = () => document.documentElement.getAttribute("data-tema");

describe("Tema: automático, claro u oscuro", () => {
  beforeEach(() => { window.localStorage.clear(); document.documentElement.removeAttribute("data-tema"); });

  it("sin nada guardado, o con un valor raro, es automático", () => {
    expect(temaActual()).toBe("auto");
    window.localStorage.setItem(TEMA_KEY, "morado");
    expect(temaActual()).toBe("auto");
  });
  it("elegir claro u oscuro lo guarda en este dispositivo y lo pinta en la página", () => {
    cambiarTema("oscuro");
    expect(window.localStorage.getItem(TEMA_KEY)).toBe("oscuro");
    expect(attr()).toBe("oscuro");
    expect(temaActual()).toBe("oscuro");
    cambiarTema("claro");
    expect(attr()).toBe("claro");
    expect(temaActual()).toBe("claro");
  });
  it("volver a automático borra la preferencia y deja mandar al móvil", () => {
    cambiarTema("oscuro");
    cambiarTema("auto");
    expect(window.localStorage.getItem(TEMA_KEY)).toBeNull();
    expect(attr()).toBeNull();
  });
  it("aplicar sin guardar (lo que hace el arranque) solo pinta", () => {
    aplicarTema("oscuro");
    expect(attr()).toBe("oscuro");
    expect(window.localStorage.getItem(TEMA_KEY)).toBeNull();
    aplicarTema("auto");
    expect(attr()).toBeNull();
  });
});
