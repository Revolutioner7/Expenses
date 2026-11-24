/* ── tema de la app: automático (el del móvil), claro u oscuro ──
   Como el canal (canal.js), vive en localStorage a pelo y no en los datos: es una preferencia
   de este dispositivo, no se cifra ni viaja con la cuenta. boot.js la aplica antes de arrancar
   React para que no haya un parpadeo de color al abrir. */

export const TEMA_KEY = "dineriko-tema";
export const TEMAS = ["auto", "claro", "oscuro"];

const leer = () => { try { return window.localStorage.getItem(TEMA_KEY); } catch (e) { return null; } };

/* "auto", "claro" u "oscuro". Cualquier otro valor cuenta como automático. */
export const temaActual = () => {
  const t = leer();
  return t === "claro" || t === "oscuro" ? t : "auto";
};

/* pinta el tema en la página: claro/oscuro fuerzan, automático deja mandar al móvil */
export function aplicarTema(tema) {
  const root = document.documentElement;
  if (tema === "claro" || tema === "oscuro") root.setAttribute("data-tema", tema);
  else root.removeAttribute("data-tema");
}

/* guarda y aplica. Devuelve false si el almacenamiento no está disponible (se aplica igual). */
export function cambiarTema(tema) {
  const t = tema === "claro" || tema === "oscuro" ? tema : "auto";
  aplicarTema(t);
  try {
    if (t === "auto") window.localStorage.removeItem(TEMA_KEY); else window.localStorage.setItem(TEMA_KEY, t);
    return true;
  } catch (e) { return false; }
}
