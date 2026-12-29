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
        // solo el nombre: Siri compara lo que oye con este título, y un emoji delante («🛒 Supermercado») impide que coincida
        DisplayRepresentation(title: "\(nombre)")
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

/* Lee el importe y la categoría de lo dictado ("4,73 en Supermercado", "cuatro con setenta y tres
   de Mercadona"). Copia del algoritmo de src/lib/dictado.js (solo importe y nombre de categoría),
   para que Siri confirme la cifra en voz alta. La app vuelve a entenderlo todo al abrirse. */
enum ParserSiri {
    static func plano(_ s: String) -> String {
        s.folding(options: [.caseInsensitive, .diacriticInsensitive], locale: Locale(identifier: "es_ES")).lowercased()
    }

    static let unidades: [String: Int] = [
        "cero": 0, "un": 1, "uno": 1, "una": 1, "dos": 2, "tres": 3, "cuatro": 4, "cinco": 5, "seis": 6, "siete": 7,
        "ocho": 8, "nueve": 9, "diez": 10, "once": 11, "doce": 12, "trece": 13, "catorce": 14, "quince": 15,
        "dieciseis": 16, "diecisiete": 17, "dieciocho": 18, "diecinueve": 19, "veinte": 20, "veintiun": 21,
        "veintiuno": 21, "veintiuna": 21, "veintidos": 22, "veintitres": 23, "veinticuatro": 24, "veinticinco": 25,
        "veintiseis": 26, "veintisiete": 27, "veintiocho": 28, "veintinueve": 29,
    ]
    static let decenas: [String: Int] = [
        "treinta": 30, "cuarenta": 40, "cincuenta": 50, "sesenta": 60, "setenta": 70, "ochenta": 80, "noventa": 90,
    ]
    static let centenas: [String: Int] = [
        "cien": 100, "ciento": 100, "doscientos": 200, "doscientas": 200, "trescientos": 300, "trescientas": 300,
        "cuatrocientos": 400, "cuatrocientas": 400, "quinientos": 500, "quinientas": 500, "seiscientos": 600,
        "seiscientas": 600, "setecientos": 700, "setecientas": 700, "ochocientos": 800, "ochocientas": 800,
        "novecientos": 900, "novecientas": 900,
    ]
    static let moneda: Set<String> = ["euro", "euros", "eur", "€", "pavo", "pavos"]
    static let centimos: Set<String> = ["centimo", "centimos", "centimillos"]

    static func esNumero(_ t: String) -> Bool {
        unidades[t] != nil || decenas[t] != nil || centenas[t] != nil || t == "mil"
    }
    static func soloCifras(_ t: String) -> Bool {
        !t.isEmpty && t.allSatisfy { $0.isASCII && $0.isNumber }
    }

    /* (valor, fin, palabras, cifras) */
    static func leerEntero(_ toks: [String], _ i: Int) -> (Int, Int, Int, Int)? {
        guard i < toks.count else { return nil }
        if soloCifras(toks[i]), let v = Int(toks[i]) { return (v, i + 1, 0, toks[i].count) }
        guard esNumero(toks[i]) else { return nil }
        var total = 0, actual = 0, j = i, leidas = 0
        while j < toks.count {
            let t = toks[j]
            if let v = centenas[t] { actual += v }
            else if let v = decenas[t] { actual += v }
            else if let v = unidades[t] { actual += v }
            else if t == "mil" { total += (actual == 0 ? 1 : actual) * 1000; actual = 0 }
            else if t == "y" && leidas > 0 && j + 1 < toks.count && unidades[toks[j + 1]] != nil { j += 1; continue }
            else { break }
            leidas += 1; j += 1
        }
        return leidas > 0 ? (total + actual, j, leidas, 0) : nil
    }

    static func tokens(_ texto: String) -> [String] {
        var t = plano(texto).replacingOccurrences(of: "€", with: " € ")
        if let re = try? NSRegularExpression(pattern: "(\\d)\\s*([.,'])\\s*(\\d)") {
            t = re.stringByReplacingMatches(in: t, range: NSRange(t.startIndex..., in: t), withTemplate: "$1$2$3")
        }
        let quitar = CharacterSet(charactersIn: "¿?¡!\"«»()[]{}:;")
        return t.split(whereSeparator: { $0.isWhitespace }).map { pieza -> String in
            var w = String(pieza).trimmingCharacters(in: quitar)
            while let u = w.last, u == "." || u == "," || u == "'" { w.removeLast() }
            return w
        }.filter { !$0.isEmpty }
    }

    static func importe(_ texto: String) -> Double? {
        let toks = tokens(texto)
        let conCifras = toks.contains { $0.contains(where: { $0.isASCII && $0.isNumber }) }
        let reDecimal = try? NSRegularExpression(pattern: "^(\\d{1,3}(?:\\.\\d{3})+|\\d+)(?:[.,'](\\d{1,2}))?$")
        for i in 0..<toks.count {
            let t = toks[i]
            if conCifras && !t.contains(where: { $0.isASCII && $0.isNumber }) { continue }
            if let re = reDecimal, let m = re.firstMatch(in: t, range: NSRange(t.startIndex..., in: t)),
               m.range(at: 2).location != NSNotFound,
               let r1 = Range(m.range(at: 1), in: t), let r2 = Range(m.range(at: 2), in: t) {
                let entero = Double(t[r1].replacingOccurrences(of: ".", with: "")) ?? 0
                let c = String(t[r2])
                let cent = (Double(c) ?? 0) * (c.count == 1 ? 10 : 1)
                return ((entero + cent / 100) * 100).rounded() / 100
            }
            guard let leido = leerEntero(toks, i) else { continue }
            let (valor, fin, palabras, cifras) = leido
            var j = fin
            while j < toks.count && moneda.contains(toks[j]) { j += 1 }
            var cent = 0
            if j < toks.count && (toks[j] == "con" || toks[j] == "coma") {
                let sep = toks[j]
                if let leidoC = leerEntero(toks, j + 1), leidoC.0 < 100 {
                    let (c, finC, palC, cifC) = leidoC
                    cent = c
                    if sep == "coma" && c < 10 && (palC == 1 || cifC == 1) { cent = c * 10 }
                    j = finC
                }
            }
            if valor == 0 && cent == 0 { continue }
            if palabras == 1 && valor == 1 && toks[i].hasPrefix("un") && j == fin { continue }
            _ = cifras
            return ((Double(valor) + Double(cent) / 100) * 100).rounded() / 100
        }
        return nil
    }

    static func categoria(_ texto: String, _ cats: [ColaSiri.Categoria]) -> ColaSiri.Categoria? {
        let relleno: Set<String> = ["en", "de", "del", "la", "el", "los", "las", "por", "para", "gasto", "gastos", "categoria"]
        let limpio = " " + tokens(texto).joined(separator: " ") + " "
        let dichas = tokens(texto).filter { $0.count >= 5 && !relleno.contains($0) }
        var mejor: (ColaSiri.Categoria, String)? = nil
        for c in cats {
            let n = tokens(c.nombre).joined(separator: " ")
            if n.isEmpty { continue }
            if limpio.contains(" " + n + " ") {
                if mejor == nil || n.count > mejor!.1.count { mejor = (c, n) }
                continue
            }
            if mejor == nil && dichas.contains(where: { n.hasPrefix($0) }) { mejor = (c, n) }
        }
        return mejor?.0
    }
}

@available(iOS 16.0, *)
struct AnadirGastoIntent: AppIntent {
    static let title: LocalizedStringResource = "Añadir gasto"
    static let description = IntentDescription("Apunta un gasto en Dineriko: di el importe y, si quieres, la categoría o el comercio. Aparecerá la próxima vez que abras la app.")
    static let openAppWhenRun = false

    @Parameter(title: "Gasto", requestValueDialog: "¿Qué gasto? Dime el importe y, si quieres, la categoría.")
    var dictado: String

    @Parameter(title: "Categoría")
    var categoria: CategoriaEntity?

    static var parameterSummary: some ParameterSummary {
        Summary("Añadir \(\.$dictado)") { \.$categoria }
    }

    func perform() async throws -> some IntentResult & ProvidesDialog {
        let texto = dictado.trimmingCharacters(in: .whitespacesAndNewlines)
        guard let cantidad = ParserSiri.importe(texto), cantidad > 0 else {
            throw $dictado.needsValueError("No he entendido el importe. ¿Cuánto ha sido?")
        }
        let elegida: ColaSiri.Categoria? = categoria.map { ColaSiri.Categoria(id: $0.id, nombre: $0.nombre, emoji: $0.emoji) }
            ?? ParserSiri.categoria(texto, ColaSiri.categorias())
        let ahora = Date()
        let f = DateFormatter(); f.locale = Locale(identifier: "en_US_POSIX"); f.dateFormat = "yyyy-MM-dd"
        let h = DateFormatter(); h.locale = Locale(identifier: "en_US_POSIX"); h.dateFormat = "HH:mm"
        var gasto: [String: Any] = [
            "id": "siri-" + UUID().uuidString.lowercased(),
            "texto": texto,
            "importe": cantidad,
            "fecha": f.string(from: ahora),
            "hora": h.string(from: ahora),
        ]
        if let c = elegida { gasto["categoriaId"] = c.id }
        ColaSiri.añadir(gasto)
        let num = NumberFormatter()
        num.locale = Locale(identifier: "es_ES"); num.numberStyle = .decimal
        num.minimumFractionDigits = 2; num.maximumFractionDigits = 2
        let euros = num.string(from: NSNumber(value: cantidad)) ?? String(cantidad)
        if let c = elegida {
            return .result(dialog: "Apuntado: \(euros) € en \(c.nombre). Lo verás al abrir Dineriko.")
        }
        return .result(dialog: "Apuntado: \(euros) €. La categoría la elijo por el concepto al abrir Dineriko.")
    }
}

@available(iOS 16.0, *)
struct DinerikoAtajos: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(
            intent: AnadirGastoIntent(),
            phrases: [
                "Añade un gasto en \(.applicationName)",
                "Añadir un gasto en \(.applicationName)",
                "Añadir gasto a \(.applicationName)",
                "Añadir gasto en \(.applicationName)",
                "Añade gasto en \(.applicationName)",
                "Añade un gasto a \(.applicationName)",
                "Apunta un gasto en \(.applicationName)",
                "Apuntar un gasto en \(.applicationName)",
                "Apunta gasto en \(.applicationName)",
                "Anota un gasto en \(.applicationName)",
                "Anotar un gasto en \(.applicationName)",
                "Registra un gasto en \(.applicationName)",
                "Nuevo gasto en \(.applicationName)",
                "Gasto en \(.applicationName)",
                "\(.applicationName) añadir gasto",
                "\(.applicationName) nuevo gasto",
                "Añade un gasto de \(\.$categoria) en \(.applicationName)",
                "Añadir gasto de \(\.$categoria) a \(.applicationName)",
                "Añadir gasto de \(\.$categoria) en \(.applicationName)",
                "Apunta un gasto de \(\.$categoria) en \(.applicationName)",
                "Anota un gasto de \(\.$categoria) en \(.applicationName)",
                "Nuevo gasto de \(\.$categoria) en \(.applicationName)",
                "Gasto de \(\.$categoria) en \(.applicationName)",
            ]
        )
    }
}
