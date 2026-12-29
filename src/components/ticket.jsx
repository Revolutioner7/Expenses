/* ── Foto del ticket: botón de cámara, aviso de «ticket leído» y hoja para verlo ── */
import React from "react";
import { createPortal } from "react-dom";

export function IconoCamara() {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z" /><circle cx="12" cy="13" r="3.5" />
    </svg>
  );
}

/* hoja con el texto del ticket tal cual se leyó (por encima de cualquier otra hoja) */
export function HojaTicket({ texto, onClose }) {
  return createPortal(
    <div className="cg-scrim" style={{ zIndex: 60 }} onClick={onClose}>
      <div className="cg-sheet" role="dialog" aria-modal="true" aria-label="Ticket" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
          <h3 className="cg-title" style={{ margin: 0 }}>Ticket</h3>
          <button className="cg-navbtn" onClick={onClose} aria-label="Cerrar">×</button>
        </div>
        <pre className="cg-ticket">{texto}</pre>
      </div>
    </div>,
    document.querySelector(".cg-root") || document.body
  );
}
