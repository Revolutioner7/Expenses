/* Al tocar una casilla para escribir (nombre, importe…), el cursor va al final, a la derecha, para
   corregir rápido (pedido por Rodrigo el 25 dic 2026). Solo en el toque que la abre: si ya estás
   escribiendo y tocas en medio del texto, el cursor se queda donde tocas. */
const sirve = (el) => !!el && !el.readOnly && !el.disabled && (
  el.tagName === "TEXTAREA" || (el.tagName === "INPUT" && /^(text|search|tel|url|password)$/.test(el.type || "text")));

export function instalarCursorAlFinal(doc = document) {
  let campo = null, hasta = 0;
  const alFinal = (el) => { try { const n = el.value.length; el.setSelectionRange(n, n); } catch (e) { /* tipos sin selección */ } };
  doc.addEventListener("focusin", (e) => {
    const el = e.target;
    if (!sirve(el)) return;
    campo = el; hasta = Date.now() + 600;
    alFinal(el);
    (doc.defaultView?.requestAnimationFrame || setTimeout)(() => { if (doc.activeElement === el) alFinal(el); });
  });
  // el navegador coloca el cursor donde se tocó justo después del foco: se corrige otra vez
  const tras = (e) => { if (campo && e.target === campo && Date.now() < hasta) alFinal(campo); };
  doc.addEventListener("mouseup", tras);
  doc.addEventListener("click", tras);
  doc.addEventListener("focusout", (e) => { if (e.target === campo) campo = null; });
}
