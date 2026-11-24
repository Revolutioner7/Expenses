import { describe, it, expect } from "vitest";
import { celdaCSV } from "../src/lib/utils.js";

describe("Exportar a CSV", () => {
  it("un concepto que empieza por = + - @ no se convierte en fórmula al abrirlo en Excel", () => {
    expect(celdaCSV("=HYPERLINK(\"http://x\")", true)).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(celdaCSV("+34 recarga", true)).toBe(`"'+34 recarga"`);
    expect(celdaCSV("@casa", true)).toBe(`"'@casa"`);
  });

  it("los conceptos normales y los importes negativos salen tal cual", () => {
    expect(celdaCSV("Mercadona", true)).toBe(`"Mercadona"`);
    expect(celdaCSV("-12,50")).toBe(`"-12,50"`);
    expect(celdaCSV('Bar "El Rincón"', true)).toBe(`"Bar ""El Rincón"""`);
  });
});
