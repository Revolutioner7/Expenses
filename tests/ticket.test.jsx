import { describe, it, expect } from "vitest";
import { textoDeLineas, leerTicket } from "../src/lib/ticket.js";

// trozos como los devuelve Vision: x, y (arriba), w, h entre 0 y 1
const T = (texto, x, y, w = 0.3, h = 0.02) => ({ texto, x, y, w, h, pagina: 0 });
const mercadona = [
  T("MERCADONA, S.A.", 0.3, 0.02, 0.4), T("C/ GRAN VIA 123, BARCELONA", 0.15, 0.05, 0.7), T("CIF A-46103834", 0.3, 0.08, 0.4),
  T("FACTURA SIMPLIFICADA: 2345-019-123456", 0.05, 0.12, 0.9), T("28/12/2026 19:42", 0.05, 0.15, 0.4),
  T("1 LECHE ENTERA", 0.05, 0.2, 0.45), T("0,95", 0.85, 0.201, 0.1),
  T("2 PLATANO", 0.05, 0.23, 0.3), T("2,40", 0.85, 0.229, 0.1),
  T("1 ACEITE OLIVA", 0.05, 0.26, 0.4), T("20,05", 0.83, 0.26, 0.12),
  T("TOTAL (€)", 0.05, 0.31, 0.3), T("23,40", 0.83, 0.311, 0.12),
  T("TARJETA BANCARIA", 0.05, 0.34, 0.45), T("23,40", 0.83, 0.34, 0.12),
  T("IVA 10% BASE 21,27 CUOTA 2,13", 0.05, 0.38, 0.9),
];

describe("foto del ticket", () => {
  it("coloca el texto como en el papel: una fila por línea e importes a la derecha", () => {
    const t = textoDeLineas(mercadona);
    const l = t.split("\n");
    expect(l[0].trim()).toBe("MERCADONA, S.A.");
    const leche = l.find((x) => x.includes("LECHE"));
    expect(leche).toMatch(/^1 LECHE ENTERA\s+0,95$/);
    expect(leche.length).toBe(l.find((x) => x.includes("PLATANO")).length);   // importes alineados
  });
  it("saca total, comercio, fecha y forma de pago", () => {
    const r = leerTicket(textoDeLineas(mercadona), "2026-12-29");
    expect(r).toEqual({ total: 23.4, comercio: "Mercadona", fecha: "2026-12-28", formaPago: "banco" });
  });
  it("en efectivo no confunde lo entregado con el total", () => {
    const r = leerTicket("BAR PEPE\n2 CAFES 3,00\nTOTAL 3,00\nENTREGADO 20,00\nCAMBIO 17,00\nEFECTIVO");
    expect(r.total).toBe(3);
    expect(r.formaPago).toBe("efectivo");
    expect(r.comercio).toBe("Bar Pepe");
  });
  it("sin la palabra TOTAL, el importe más alto", () => {
    expect(leerTicket("FARMACIA SOL\nIBUPROFENO 3,50\nTIRITAS 2,10\n5,60").total).toBe(5.6);
  });
  it("ignora subtotales y miles con punto", () => {
    expect(leerTicket("MEDIA MARKT\nSUBTOTAL 1.000,00\nDESCUENTO -100,00\nTOTAL A PAGAR 1.099,00").total).toBe(1099);
  });
  it("no propone fechas futuras ni imposibles", () => {
    expect(leerTicket("TIENDA\n31/02/2026\nTOTAL 1,00").fecha).toBeNull();
    expect(leerTicket("TIENDA\n05/01/2027\nTOTAL 1,00", "2026-12-29").fecha).toBeNull();
  });
});
