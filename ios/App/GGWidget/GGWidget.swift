import WidgetKit
import SwiftUI

// Datos que manda la app (ver actualizarWidget en empezar/index.html)
struct DiaPlan: Codable { var w: String; var m: Int; var ej: Int? }
struct Prueba: Codable { var f: String; var t: String }
struct DatosWidget: Codable { var semana: [DiaPlan]; var racha: Int?; var pruebas: [Prueba]? }

enum Grupo {
    static var id: String {
        var b = Bundle.main.bundleIdentifier ?? "cl.tszenit.gainsgrades.widget"
        if b.hasSuffix(".widget") { b.removeLast(".widget".count) }
        return "group." + b
    }
    static func leer() -> DatosWidget? {
        guard let data = UserDefaults(suiteName: id)?.data(forKey: "widget") else { return nil }
        return try? JSONDecoder().decode(DatosWidget.self, from: data)
    }
}

struct Resumen {
    var cuando = "GAINS & GRADES", titulo = "Abre la app", meta = "para ver tu entreno de hoy", racha = 0, prueba: String? = nil

    init(_ d: DatosWidget?, ahora: Date = Date()) {
        guard let d = d, d.semana.count == 7 else { return }
        let cal = Calendar(identifier: .gregorian)
        let hoy = (cal.component(.weekday, from: ahora) + 5) % 7 // lunes = 0
        let nombres = ["LUNES", "MARTES", "MIÉRCOLES", "JUEVES", "VIERNES", "SÁBADO", "DOMINGO"]
        racha = d.racha ?? 0
        if let off = (0..<7).first(where: { d.semana[(hoy + $0) % 7].m > 0 }) {
            let x = d.semana[(hoy + off) % 7]
            cuando = off == 0 ? "HOY" : off == 1 ? "MAÑANA" : nombres[(hoy + off) % 7]
            titulo = x.w
            meta = "~\(x.m) min" + (x.ej.map { " · \($0) ejercicios" } ?? "")
        } else {
            cuando = "ESTA SEMANA"; titulo = "Descanso"; meta = "Recupera y vuelve con todo"
        }
        let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"; f.calendar = cal
        let base = cal.startOfDay(for: ahora)
        if let p = (d.pruebas ?? []).compactMap({ p -> (Int, String)? in
            guard let fecha = f.date(from: p.f) else { return nil }
            let dias = cal.dateComponents([.day], from: base, to: fecha).day ?? -1
            return dias >= 0 && dias <= 7 ? (dias, p.t) : nil
        }).min(by: { $0.0 < $1.0 }) {
            prueba = p.1 + (p.0 == 0 ? " · hoy" : p.0 == 1 ? " · mañana" : " · en \(p.0) días")
        }
    }
}

struct Entrada: TimelineEntry { let date: Date; let datos: DatosWidget? }

struct Proveedor: TimelineProvider {
    static let ejemplo = DatosWidget(semana: [DiaPlan(w: "Torso A", m: 60, ej: 6), DiaPlan(w: "Descanso", m: 0, ej: nil), DiaPlan(w: "Pierna A", m: 60, ej: 5),
                                              DiaPlan(w: "Descanso", m: 0, ej: nil), DiaPlan(w: "Torso B", m: 60, ej: 6), DiaPlan(w: "Pierna B", m: 55, ej: 5), DiaPlan(w: "Descanso", m: 0, ej: nil)],
                                     racha: 3, pruebas: nil)
    func placeholder(in context: Context) -> Entrada { Entrada(date: Date(), datos: Self.ejemplo) }
    func getSnapshot(in context: Context, completion: @escaping (Entrada) -> Void) {
        completion(Entrada(date: Date(), datos: Grupo.leer() ?? Self.ejemplo))
    }
    func getTimeline(in context: Context, completion: @escaping (Timeline<Entrada>) -> Void) {
        let datos = Grupo.leer(), cal = Calendar.current, ahora = Date()
        // una entrada ahora y otra al empezar cada uno de los próximos días, para que "HOY" cambie a medianoche
        var entradas = [Entrada(date: ahora, datos: datos)]
        for i in 1...3 { if let d = cal.date(byAdding: .day, value: i, to: cal.startOfDay(for: ahora)) { entradas.append(Entrada(date: d, datos: datos)) } }
        completion(Timeline(entries: entradas, policy: .atEnd))
    }
}

private let fondo = Color(red: 0.051, green: 0.055, blue: 0.067)
private let crema = Color(red: 0.957, green: 0.945, blue: 0.925)
private let gris = Color(red: 0.631, green: 0.627, blue: 0.651)
private let rosa = Color(red: 0.878, green: 0.420, blue: 0.498)

struct VistaWidget: View {
    let entrada: Entrada
    var body: some View {
        let r = Resumen(entrada.datos, ahora: entrada.date)
        VStack(alignment: .leading, spacing: 3) {
            HStack {
                Text(r.cuando).font(.system(size: 11, weight: .bold)).foregroundColor(rosa).lineLimit(1)
                Spacer(minLength: 4)
                if r.racha > 0 { Text("Racha \(r.racha)").font(.system(size: 11)).foregroundColor(gris) }
            }
            Text(r.titulo).font(.system(size: 21, weight: .bold)).foregroundColor(crema).lineLimit(2).minimumScaleFactor(0.75)
            Text(r.meta).font(.system(size: 12)).foregroundColor(gris).lineLimit(1).minimumScaleFactor(0.85)
            Spacer(minLength: 0)
            if let p = r.prueba {
                Text(p).font(.system(size: 11, weight: .medium)).foregroundColor(Color(red: 1, green: 0.70, blue: 0.75)).lineLimit(1)
                    .padding(.horizontal, 8).padding(.vertical, 4).background(Capsule().fill(rosa.opacity(0.2)))
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .fondoWidget()
    }
}

extension View {
    @ViewBuilder func fondoWidget() -> some View {
        if #available(iOS 17.0, *) { self.containerBackground(fondo, for: .widget) }
        else { self.padding(14).background(fondo) }
    }
}

struct GGWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "GGWidget", provider: Proveedor()) { VistaWidget(entrada: $0) }
            .configurationDisplayName("Gains & Grades")
            .description("Tu próximo entreno, tu racha y tu próxima prueba.")
            .supportedFamilies([.systemSmall, .systemMedium])
    }
}

@main
struct GGWidgetBundle: WidgetBundle {
    var body: some Widget { GGWidget() }
}
