import UIKit
import Capacitor
import Vision
import VisionKit

/* ── Foto del ticket (29 dic 2026, decidido por Rodrigo) ──
   Abre el escáner de documentos del iPhone (recorta y endereza el ticket solo), lee el texto con
   Vision DENTRO del móvil y devuelve las líneas con su posición. La foto no se guarda ni sale del
   iPhone: la app se queda solo con el texto, colocado como en el papel (ver src/lib/ticket.js). */
@objc(DinerikoTicketPlugin)
public class DinerikoTicketPlugin: CAPPlugin, CAPBridgedPlugin, VNDocumentCameraViewControllerDelegate {
    public let identifier = "DinerikoTicketPlugin"
    public let jsName = "DinerikoTicket"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "disponible", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "escanear", returnType: CAPPluginReturnPromise),
    ]
    private var llamada: CAPPluginCall?

    @objc func disponible(_ call: CAPPluginCall) {
        call.resolve(["disponible": VNDocumentCameraViewController.isSupported])
    }

    @objc func escanear(_ call: CAPPluginCall) {
        guard VNDocumentCameraViewController.isSupported else { call.reject("no-disponible"); return }
        llamada = call
        DispatchQueue.main.async {
            let escaner = VNDocumentCameraViewController()
            escaner.delegate = self
            self.bridge?.viewController?.present(escaner, animated: true)
        }
    }

    public func documentCameraViewControllerDidCancel(_ controller: VNDocumentCameraViewController) {
        controller.dismiss(animated: true)
        llamada?.reject("cancelado"); llamada = nil
    }

    public func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFailWithError error: Error) {
        controller.dismiss(animated: true)
        llamada?.reject("error", nil, error); llamada = nil
    }

    public func documentCameraViewController(_ controller: VNDocumentCameraViewController, didFinishWith scan: VNDocumentCameraScan) {
        // un ticket largo puede ir en varias fotos: se leen todas, una debajo de otra
        var imagenes: [CGImage] = []
        for i in 0..<scan.pageCount { if let cg = scan.imageOfPage(at: i).cgImage { imagenes.append(cg) } }
        controller.dismiss(animated: true)
        let call = llamada; llamada = nil
        DispatchQueue.global(qos: .userInitiated).async {
            var lineas: [[String: Any]] = []
            for (pagina, imagen) in imagenes.enumerated() {
                lineas.append(contentsOf: DinerikoTicketPlugin.leer(imagen, pagina: pagina))
            }
            call?.resolve(["lineas": lineas, "paginas": imagenes.count])
        }
    }

    /* texto de una imagen: cada trozo con su caja (0-1, origen arriba a la izquierda) */
    static func leer(_ imagen: CGImage, pagina: Int) -> [[String: Any]] {
        var salida: [[String: Any]] = []
        let peticion = VNRecognizeTextRequest { req, _ in
            for obs in (req.results as? [VNRecognizedTextObservation]) ?? [] {
                guard let mejor = obs.topCandidates(1).first else { continue }
                let b = obs.boundingBox   // Vision: origen abajo a la izquierda
                salida.append([
                    "texto": mejor.string,
                    "x": Double(b.minX), "y": Double(1 - b.maxY),
                    "w": Double(b.width), "h": Double(b.height),
                    "pagina": pagina,
                ])
            }
        }
        peticion.recognitionLevel = .accurate
        peticion.usesLanguageCorrection = true
        let pedidos = ["es-ES", "ca-ES", "en-US"]
        if let admitidos = try? peticion.supportedRecognitionLanguages() {
            let usar = pedidos.filter { admitidos.contains($0) }
            if !usar.isEmpty { peticion.recognitionLanguages = usar }
        }
        try? VNImageRequestHandler(cgImage: imagen, options: [:]).perform([peticion])
        return salida
    }
}
