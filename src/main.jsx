import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import { pedirPersistencia } from "./lib/storage.js";
import { esNativo } from "./lib/nativo.js";
import { aplicarTema, temaActual } from "./lib/tema.js";
import { instalarCursorAlFinal } from "./lib/cursorFinal.js";

pedirPersistencia();
instalarCursorAlFinal();
aplicarTema(temaActual()); // por si se abre sin pasar por boot.js (app de iPhone)

createRoot(document.getElementById("root")).render(<App />);

if ("serviceWorker" in navigator && !esNativo()) { // en la app de iPhone no hay service worker: las versiones llegan por la tienda
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").then((reg) => {
      // busca una versión nueva cada vez que la app vuelve a primer plano —
      // así no hace falta cerrarla del todo ni acordarse de nada
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") reg.update().catch(() => {});
      });
    }).catch(() => {});
  });

  // en cuanto un service worker nuevo toma el control, recarga una sola vez
  // (evita el bucle: si ya recargamos por esto en esta pestaña, no lo repite)
  let yaRecargo = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (yaRecargo) return;
    yaRecargo = true;
    window.location.reload();
  });
}
