/* ── Rueda de categorías (25 dic 2026, pedida por Rodrigo) ──
   "Ver más" ya no despliega todos los chips: abre una rueda que gira sin fin, como el selector de
   fecha del iPhone, con dos órdenes: A-Z y Recientes. Las 4 más usadas siguen a un toque fuera.
   Sin fin = la lista se repite varias veces y, cuando la rueda se para lejos del centro, salta en
   silencio a la copia del medio (misma categoría, mismo sitio en pantalla). */
import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CatMark } from "./ui.jsx";

const ALTO = 44;          // alto de cada fila (zona táctil de 44 px)
const MARGEN = 2;         // filas por encima y por debajo de la central (5 visibles)

/* las 4 de siempre, con la elegida delante si no estaba entre ellas */
export function cuatroConElegida(categories, selectedId) {
  const base = (categories || []).slice(0, 4);
  if (selectedId && !base.some((c) => c.id === selectedId)) {
    const elegida = categories.find((c) => c.id === selectedId);
    if (elegida) return [elegida, ...base.slice(0, 3)];
  }
  return base;
}

export function ordenarCategorias(categories, orden, recientes = []) {
  const az = [...(categories || [])].sort((a, b) => a.name.localeCompare(b.name, "es", { sensitivity: "base" }));
  if (orden !== "recientes") return az;
  const pos = new Map((recientes || []).map((id, i) => [id, i]));
  return az.map((c, i) => ({ c, i })).sort((a, b) =>
    (pos.has(a.c.id) ? pos.get(a.c.id) : 1e6 + a.i) - (pos.has(b.c.id) ? pos.get(b.c.id) : 1e6 + b.i)).map((x) => x.c);
}

const sinMovimiento = () => typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

export function RuedaCategorias({ categories, recientes, selectedId, onPick, onClose, onNueva }) {
  const [orden, setOrden] = useState("az");
  const lista = useMemo(() => ordenarCategorias(categories, orden, recientes), [categories, orden, recientes]);
  const n = lista.length;
  const copias = n < 8 ? 9 : n < 30 ? 5 : 3;
  const medio = Math.floor(copias / 2) * n;
  const caja = useRef(null);
  const [centro, setCentro] = useState(0);       // índice de fila (con copias) en el centro
  const actual = lista[((centro % n) + n) % n];
  const quieto = useRef(null);

  const pintar = () => {
    const el = caja.current; if (!el) return;
    const pos = el.scrollTop / ALTO;
    const rotar = !sinMovimiento();
    const desde = Math.max(0, Math.floor(pos) - MARGEN - 1), hasta = Math.min(el.children.length - 1, Math.ceil(pos) + MARGEN + 1);
    for (let k = desde; k <= hasta; k++) {
      const fila = el.children[k]; if (!fila) continue;
      const d = k - pos;
      const a = Math.min(Math.abs(d), 3);
      fila.style.opacity = String(1 - a * 0.28);
      fila.style.transform = rotar ? `rotateX(${(-d * 20).toFixed(1)}deg) scale(${(1 - a * 0.05).toFixed(3)})` : "";
    }
    const k = Math.round(pos);
    setCentro((c) => (c === k ? c : k));
  };

  /* al abrir y al cambiar de orden: la categoría en curso (o la elegida) en el centro de la copia del medio */
  const ultimaId = useRef(selectedId);
  useLayoutEffect(() => {
    const el = caja.current; if (!el || !n) return;
    const i = Math.max(0, lista.findIndex((c) => c.id === ultimaId.current));
    const colocar = () => { if (caja.current) { caja.current.scrollTop = (medio + i) * ALTO; pintar(); } };
    colocar();
    const r = requestAnimationFrame(colocar);   // por si la hoja aún no tenía medidas al montarse
    return () => cancelAnimationFrame(r);
  }, [lista]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (actual) ultimaId.current = actual.id; }, [actual]);

  const alGirar = () => {
    pintar();
    clearTimeout(quieto.current);
    quieto.current = setTimeout(() => {
      const el = caja.current; if (!el) return;
      const k = Math.round(el.scrollTop / ALTO);
      const copia = Math.floor(k / n);
      if (copia !== Math.floor(copias / 2)) { el.scrollTop = (medio + (((k % n) + n) % n)) * ALTO; pintar(); }   // sin fin
    }, 140);
  };
  useEffect(() => () => clearTimeout(quieto.current), []);

  const irA = (k) => {
    const el = caja.current; if (!el) return;
    el.scrollTo({ top: k * ALTO, behavior: sinMovimiento() ? "auto" : "smooth" });
  };
  const elegir = (c) => { if (c) { onPick(c.id); onClose(); } };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); onClose(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); irA(centro + 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); irA(centro - 1); }
      else if (e.key === "Enter") { e.preventDefault(); elegir(actual); }
    };
    document.addEventListener("keydown", onKey);   // en document: así la hoja de debajo no se cierra también
    return () => document.removeEventListener("keydown", onKey);
  });

  const filas = useMemo(() => Array.from({ length: copias * n }, (_, k) => lista[k % n]), [lista, copias, n]);

  return createPortal(
    <div className="cg-scrim" style={{ zIndex: 60 }} onClick={onClose}>
      <div className="cg-sheet" role="dialog" aria-modal="true" aria-label="Elegir categoría" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <h3 className="cg-title" style={{ margin: 0 }}>Categoría</h3>
          <button className="cg-navbtn" onClick={onClose} aria-label="Cerrar">×</button>
        </div>
        <div className="cg-pillbar" role="group" aria-label="Ordenar">
          <button className={`cg-pill ${orden === "az" ? "on" : ""}`} aria-pressed={orden === "az"} onClick={() => setOrden("az")}>A-Z</button>
          <button className={`cg-pill ${orden === "recientes" ? "on" : ""}`} aria-pressed={orden === "recientes"} onClick={() => setOrden("recientes")}>Recientes</button>
        </div>
        <div className="cg-rueda" style={{ height: ALTO * (MARGEN * 2 + 1) }}>
          <div className="cg-rueda-banda" style={{ top: ALTO * MARGEN, height: ALTO }} aria-hidden="true" />
          <div ref={caja} className="cg-rueda-caja" role="listbox" aria-label="Categorías" tabIndex={0}
            aria-activedescendant={actual ? `cg-rueda-${centro}` : undefined}
            onScroll={alGirar} style={{ paddingTop: ALTO * MARGEN, paddingBottom: ALTO * MARGEN }}>
            {filas.map((c, k) => (
              <div key={k} id={`cg-rueda-${k}`} role="option" aria-selected={k === centro}
                className={`cg-rueda-fila ${k === centro ? "on" : ""}`} style={{ height: ALTO }}
                onClick={() => elegir(c)}>   {/* un toque en cualquier fila elige (Fitts); girar y «Elegir» también vale */}
                <CatMark c={c} size={18} /><span>{c.name}</span>
              </div>
            ))}
          </div>
        </div>
        <button className="cg-btn" style={{ marginTop: 14 }} disabled={!actual} onClick={() => elegir(actual)}>
          {actual ? `Elegir «${actual.name}»` : "Elegir"}
        </button>
        {onNueva && (
          <div style={{ textAlign: "center", marginTop: 8 }}>
            <button className="cg-vermas" style={{ minHeight: 44 }} onClick={() => { onClose(); onNueva(); }}>+ Nueva categoría</button>
          </div>
        )}
      </div>
    </div>,
    document.querySelector(".cg-root") || document.body   // dentro de .cg-root: misma tipografía y medidas; fuera de la hoja de debajo
  );
}

/* ── Selector de categoría, opción B (29 dic 2026): una sola línea con el icono y el nombre de la
   categoría elegida (o detectada); al tocarla sube la rueda. Sustituye a los chips apilados. ── */
export function SelectorCategoria({ id = "cg-cat", categories, recientes, selectedId, onPick, onNueva, detectada }) {
  const [abierta, setAbierta] = useState(false);
  const c = (categories || []).find((x) => x.id === selectedId) || null;
  return (
    <>
      <button type="button" id={id} className="cg-input cg-catsel" aria-haspopup="dialog"
        aria-label={c ? `Categoría: ${c.name}. Cambiar` : "Elegir categoría"} onClick={() => setAbierta(true)}>
        {c ? (
          <span className="cg-catsel-nombre"><CatMark c={c} size={18} /><span>{c.name}</span>
            {detectada && <span className="cg-guess" style={{ marginLeft: 2 }}>· detectada</span>}
          </span>
        ) : <span style={{ color: "var(--muted)" }}>Elegir categoría</span>}
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ color: "var(--muted)", flexShrink: 0 }}><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {abierta && (
        <RuedaCategorias categories={categories} recientes={recientes} selectedId={selectedId}
          onPick={onPick} onNueva={onNueva} onClose={() => setAbierta(false)} />
      )}
    </>
  );
}
