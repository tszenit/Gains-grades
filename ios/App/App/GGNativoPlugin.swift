import Foundation
import Capacitor
import HealthKit
import WidgetKit
import AuthenticationServices

/// Grupo compartido con el widget. Se deriva del bundle id para que funcione también
/// cuando xtool cambia los identificadores (cuentas gratis de Apple).
enum GGGrupo {
    static var id: String {
        var b = Bundle.main.bundleIdentifier ?? "cl.tszenit.gainsgrades"
        if b.hasSuffix(".widget") { b.removeLast(".widget".count) }
        return "group." + b
    }
}

/// Puente nativo de Gains & Grades: Apple Salud y widget de inicio.
@objc(GGNativoPlugin)
public class GGNativoPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "GGNativoPlugin"
    public let jsName = "GGNativo"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "saludEstado", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pedirSalud", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "guardarEntreno", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "widget", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "autenticar", returnType: CAPPluginReturnPromise)
    ]

    private let store = HKHealthStore()
    var sesionAuth: ASWebAuthenticationSession?
    private var tipos: Set<HKSampleType> { [HKObjectType.workoutType(), HKQuantityType(.activeEnergyBurned)] }

    @objc func saludEstado(_ call: CAPPluginCall) {
        let disponible = HKHealthStore.isHealthDataAvailable()
        let conectado = disponible && store.authorizationStatus(for: HKObjectType.workoutType()) == .sharingAuthorized
        call.resolve(["disponible": disponible, "conectado": conectado])
    }

    @objc func pedirSalud(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else { call.reject("Salud no está disponible en este dispositivo", "no_disponible"); return }
        store.requestAuthorization(toShare: tipos, read: nil) { _, error in
            if let error = error { call.reject(error.localizedDescription, "error"); return }
            call.resolve(["conectado": self.store.authorizationStatus(for: HKObjectType.workoutType()) == .sharingAuthorized])
        }
    }

    @objc func guardarEntreno(_ call: CAPPluginCall) {
        guard HKHealthStore.isHealthDataAvailable() else { call.reject("Salud no está disponible", "no_disponible"); return }
        guard let ini = call.getDouble("inicio") else { call.reject("Falta inicio"); return }
        let inicio = Date(timeIntervalSince1970: ini / 1000)
        let fin = Date(timeIntervalSince1970: (call.getDouble("fin") ?? Date().timeIntervalSince1970 * 1000) / 1000)
        let kcal = call.getDouble("kcal") ?? 0
        let titulo = call.getString("titulo") ?? "Entreno de fuerza"

        let config = HKWorkoutConfiguration()
        config.activityType = .traditionalStrengthTraining
        config.locationType = .indoor
        let builder = HKWorkoutBuilder(healthStore: store, configuration: config, device: .local())
        builder.beginCollection(withStart: inicio) { ok, error in
            guard ok else { call.reject(error?.localizedDescription ?? "No se pudo iniciar", "sin_permiso"); return }
            let cerrar = {
                builder.addMetadata([HKMetadataKeyWorkoutBrandName: "Gains & Grades · \(titulo)"]) { _, _ in
                    builder.endCollection(withEnd: fin) { _, _ in
                        builder.finishWorkout { workout, error in
                            if workout != nil { call.resolve(["ok": true]) }
                            else { call.reject(error?.localizedDescription ?? "No se pudo guardar", "error") }
                        }
                    }
                }
            }
            if kcal > 0 {
                let muestra = HKQuantitySample(type: HKQuantityType(.activeEnergyBurned),
                                               quantity: HKQuantity(unit: .kilocalorie(), doubleValue: kcal),
                                               start: inicio, end: fin)
                builder.add([muestra]) { _, _ in cerrar() }
            } else {
                cerrar()
            }
        }
    }

    @objc func widget(_ call: CAPPluginCall) {
        let dict = (call.options as? [String: Any]) ?? [:]
        if let data = try? JSONSerialization.data(withJSONObject: dict) {
            UserDefaults(suiteName: GGGrupo.id)?.set(data, forKey: "widget")
            WidgetCenter.shared.reloadAllTimelines()
        }
        call.resolve()
    }
}

/// Inicio de sesión dentro de la app (hoja de Safari de Apple). Devuelve la URL de vuelta con el código.
extension GGNativoPlugin: ASWebAuthenticationPresentationContextProviding {
    @objc func autenticar(_ call: CAPPluginCall) {
        guard let s = call.getString("url"), let url = URL(string: s) else { call.reject("Falta url"); return }
        let esquema = call.getString("esquema") ?? "cl.tszenit.gainsgrades"
        DispatchQueue.main.async {
            let sesion = ASWebAuthenticationSession(url: url, callbackURLScheme: esquema) { [weak self] vuelta, error in
                self?.sesionAuth = nil
                if let vuelta = vuelta { call.resolve(["url": vuelta.absoluteString]); return }
                if let e = error as? ASWebAuthenticationSessionError, e.code == .canceledLogin { call.reject("Cancelado", "cancelado"); return }
                call.reject(error?.localizedDescription ?? "No se pudo iniciar sesión", "error")
            }
            sesion.presentationContextProvider = self
            sesion.prefersEphemeralWebBrowserSession = false
            self.sesionAuth = sesion
            if !sesion.start() { self.sesionAuth = nil; call.reject("No se pudo abrir el inicio de sesión", "error") }
        }
    }
    public func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        return bridge?.webView?.window ?? ASPresentationAnchor()
    }
}

/// Controlador de Capacitor que registra el plugin propio de la app.
class GGBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(GGNativoPlugin())
    }
}
