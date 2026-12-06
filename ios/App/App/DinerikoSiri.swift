import Foundation
import Capacitor
import AppIntents

/* Añadir un gasto con Siri ("Oye Siri, añade un gasto en Dineriko").

   Los gastos de Dineriko viven cifrados y solo la app (la parte web, con la llave en memoria) los
   puede abrir. Siri funciona por fuera, así que no toca los datos: deja el gasto en una cola local
   del iPhone y la app lo cifra y lo anota la próxima vez que se abre (decidido por Rodrigo el 6 dic:
   el gasto aparece al abrir la app, no antes).

   Para que Siri entienda "Supermercado", la app copia aquí los NOMBRES de las categorías (sin
   importes ni gastos), sin cifrar, solo en el propio iPhone. Aceptado por Rodrigo el 6 dic. */

enum ColaSiri {
    static let claveCategorias = "dineriko.siri.categorias"
    static let clavePendientes = "dineriko.siri.pendientes"

    struct Categoria: Codable { let id: String; let nombre: String; let emoji: String? }

    static func categorias() -> [Categoria] {
        guard let d = UserDefaults.standard.data(forKey: claveCategorias),
              let l = try? JSONDecoder().decode([Categoria].self, from: d) else { return [] }
        return l
    }
    static func guardarCategorias(_ l: [Categoria]) {
        if let d = try? JSONEncoder().encode(l) { UserDefaults.standard.set(d, forKey: claveCategorias) }
    }
    static func pendientes() -> [[String: Any]] {
        (UserDefaults.standard.array(forKey: clavePendientes) as? [[String: Any]]) ?? []
    }
    static func añadir(_ g: [String: Any]) {
        var l = pendientes(); l.append(g)
        UserDefaults.standard.set(l, forKey: clavePendientes)
    }
    static func borrar(_ ids: Set<String>) {
        let l = pendientes().filter { !ids.contains(($0["id"] as? String) ?? "") }
        UserDefaults.standard.set(l, forKey: clavePendientes)
    }
}

/* Puente con la parte web: la app le pasa las categorías y recoge los gastos dictados. */
@objc(DinerikoSiriPlugin)
public class DinerikoSiriPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "DinerikoSiriPlugin"
    public let jsName = "DinerikoSiri"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "categorias", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pendientes", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "borrar", returnType: CAPPluginReturnPromise),
    ]

    @objc func categorias(_ call: CAPPluginCall) {
        let lista = (call.getArray("lista") as? [[String: Any]]) ?? []
        let cats = lista.compactMap { o -> ColaSiri.Categoria? in
            guard let id = o["id"] as? String, let nombre = o["nombre"] as? String, !nombre.isEmpty else { return nil }
            return ColaSiri.Categoria(id: id, nombre: nombre, emoji: o["emoji"] as? String)
        }
        ColaSiri.guardarCategorias(cats)
        if #available(iOS 16.0, *) { DinerikoAtajos.updateAppShortcutParameters() }
        call.resolve()
    }

    @objc func pendientes(_ call: CAPPluginCall) {
        call.resolve(["gastos": ColaSiri.pendientes()])
    }

    @objc func borrar(_ call: CAPPluginCall) {
        let ids = (call.getArray("ids") as? [String]) ?? []
        ColaSiri.borrar(Set(ids))
        call.resolve()
    }
}

/* ── Lo que entiende Siri ── */

@available(iOS 16.0, *)
struct CategoriaEntity: AppEntity {
    static let typeDisplayRepresentation: TypeDisplayRepresentation = "Categoría"
    static let defaultQuery = CategoriaQuery()
    let id: String
    let nombre: String
    let emoji: String?
    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(emoji.map { $0 + " " } ?? "")\(nombre)")
    }
}

@available(iOS 16.0, *)
struct CategoriaQuery: EntityStringQuery {
    private func todas() -> [CategoriaEntity] {
        ColaSiri.categorias().map { CategoriaEntity(id: $0.id, nombre: $0.nombre, emoji: $0.emoji) }
    }
    private func plano(_ s: String) -> String {
        s.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "es_ES"))
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }
    func entities(for identifiers: [String]) async throws -> [CategoriaEntity] {
        todas().filter { identifiers.contains($0.id) }
    }
    func entities(matching string: String) async throws -> [CategoriaEntity] {
        let q = plano(string)
        let l = todas()
        let exactas = l.filter { plano($0.nombre) == q }
        if !exactas.isEmpty { return exactas }
        return l.filter { plano($0.nombre).contains(q) || q.contains(plano($0.nombre)) }
    }
    func suggestedEntities() async throws -> [CategoriaEntity] { todas() }
}

@available(iOS 16.0, *)
struct AnadirGastoIntent: AppIntent {
    static let title: LocalizedStringResource = "Añadir gasto"
    static let description = IntentDescription("Apunta un gasto en Dineriko. Aparecerá la próxima vez que abras la app.")
    static let openAppWhenRun = false

    @Parameter(title: "Importe", requestValueDialog: "¿Cuánto?")
    var importe: Double

    @Parameter(title: "Categoría", requestValueDialog: "¿En qué categoría?")
    var categoria: CategoriaEntity

    @Parameter(title: "Concepto")
    var concepto: String?

    static var parameterSummary: some ParameterSummary {
        Summary("Añadir \(\.$importe) € en \(\.$categoria)") { \.$concepto }
    }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let cantidad = (importe * 100).rounded() / 100
        guard cantidad > 0 else {
            return .result(dialog: "El importe tiene que ser mayor que cero. No he apuntado nada.")
        }
        let ahora = Date()
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
        let h = DateFormatter(); h.locale = Locale(identifier: "en_US_POSIX"); h.dateFormat = "HH:mm"
        let texto = (concepto ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        ColaSiri.añadir([
            "id": "siri-" + UUID().uuidString.lowercased(),
            "importe": cantidad,
            "categoriaId": categoria.id,
            "concepto": texto.isEmpty ? categoria.nombre : texto,
            "fecha": f.string(from: ahora),
            "hora": h.string(from: ahora),
        ])
        let num = NumberFormatter()
        num.locale = Locale(identifier: "es_ES"); num.numberStyle = .decimal
        num.minimumFractionDigits = 2; num.maximumFractionDigits = 2
        let euros = num.string(from: NSNumber(value: cantidad)) ?? String(cantidad)
        return .result(dialog: "Apuntado: \(euros) € en \(categoria.nombre). Lo verás al abrir Dineriko.")
    }
}

@available(iOS 16.0, *)
struct DinerikoAtajos: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: AnadirGastoIntent(),
            phrases: [
                "Añade un gasto en \(.applicationName)",
                "Añadir gasto a \(.applicationName)",
                "Añadir un gasto en \(.applicationName)",
                "Apunta un gasto en \(.applicationName)",
                "Nuevo gasto en \(.applicationName)",
                "Añade un gasto de \(\.$categoria) en \(.applicationName)",
                "Añadir gasto de \(\.$categoria) a \(.applicationName)",
                "Apunta un gasto de \(\.$categoria) en \(.applicationName)",
            ]
        )
    }
}
