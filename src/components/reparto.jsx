import React, { useState } from "react";
import { eur } from "../lib/utils.js";
import { Sheet } from "./ui.jsx";

/* Aviso al anotar un ingreso: lo que toca apartar según lo que el usuario ha decidido
   (impuestos de autónomo si los ha activado, y las metas que pidieron recordatorio).
   Solo avisa: el dinero lo mueve él. Marca lo que ya ha movido y la app lo anota. */
export function AvisoReparto({ ingreso, filas, onHecho, onNo }) {
  const [marcadas, setMarcadas] = useState(() => new Set(filas.map((f) => f.id)));
  const alternar = (id) => setMarcadas((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const elegidas = filas.filter((f) => marcadas.has(f.id));
  const total = filas.reduce((s, f) => s + f.importe, 0);
  const totalElegido = elegidas.reduce((s, f) => s + f.importe, 0);
  const hayAutonomo = filas.some((f) => f.parte);
  const fecha = (iso) => new Date(iso + "T00:00:00").toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
  return (
    <Sheet title="Toca apartar" onClose={onNo}>
      <p className="cg-hint" style={{ marginBottom: 12 }}>
        Acabas de anotar {eur(ingreso.amount)} €. Esto es lo que te toca mover a un lado:
      </p>
      <div style={{ borderRadius: 10, overflow: "hidden", border: "0.5px solid var(--line)", marginBottom: 10 }}>
        {filas.map((f) => (
          <label key={f.id} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 12px", borderBottom: "0.5px solid var(--line)", cursor: "pointer" }}>
            <input type="checkbox" checked={marcadas.has(f.id)} onChange={() => alternar(f.id)} style={{ width: 18, height: 18, flexShrink: 0 }}
              aria-label={`Ya he movido ${f.nombre}`} />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 13.5, fontWeight: 600 }}>{f.emoji} {f.nombre}</div>
              {f.fechaLimite && <div className="cg-meta">Hasta el {fecha(f.fechaLimite)}</div>}
            </div>
            <span style={{ fontFamily: "var(--mono)", fontSize: 13, color: "var(--pine)", whiteSpace: "nowrap" }}>{eur(f.importe)} €</span>
          </label>
        ))}
      </div>
      <p className="cg-hint" style={{ marginBottom: 14 }}>
        Te quedan libres <b>{eur(ingreso.amount - total)} €</b>. El dinero lo mueves tú en tu banco; marca lo que ya has movido y
        yo lo anoto como apartado: sale de tu disponible pero no cuenta como gasto.
        {hayAutonomo ? " Lo de autónomo es orientativo, la cifra exacta te la da tu gestoría." : ""}
      </p>
      <button className="cg-btn" disabled={elegidas.length === 0} onClick={() => onHecho(elegidas)}>
        {elegidas.length === 0 ? "Marca lo que ya has movido" : `Ya lo he movido (${eur(totalElegido)} €)`}
      </button>
      <div style={{ textAlign: "center", marginTop: 10 }}>
        <button className="cg-vermas" onClick={onNo}>Aún no</button>
      </div>
    </Sheet>
  );
}
