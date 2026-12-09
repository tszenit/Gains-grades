import Foundation
import UIKit
import Capacitor
import HealthKit
import WidgetKit
import AuthenticationServices
import CoreLocation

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
        CAPPluginMethod(name: "autenticar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "insets", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "respaldoGuardar", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "respaldoLeer", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "ubicacion", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "abrirAjustesSalud", returnType: CAPPluginReturnPromise)
    ]

    private let store = HKHealthStore()
    private var gps: CLLocationManager?
    private var llamadaUbic: CAPPluginCall?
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

/// Bordes seguros (cámara / isla dinámica / barra de inicio), respaldo de la sesión y ubicación aproximada.
extension GGNativoPlugin: CLLocationManagerDelegate {
    @objc func insets(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let w = self.bridge?.webView?.window
            let i = w?.safeAreaInsets ?? .zero
            call.resolve(["top": i.top, "bottom": i.bottom, "left": i.left, "right": i.right])
        }
    }

    /// Copia de la sesión y los datos clave fuera del WebView: si iOS limpia su almacenamiento, se restauran.
    @objc func respaldoGuardar(_ call: CAPPluginCall) {
        let d = UserDefaults.standard
        for (k, v) in call.getObject("datos") ?? [:] {
            if let s = v as? String { d.set(s, forKey: "gg." + k) } else { d.removeObject(forKey: "gg." + k) }
        }
        call.resolve()
    }

    @objc func respaldoLeer(_ call: CAPPluginCall) {
        var out = JSObject()
        for (k, v) in UserDefaults.standard.dictionaryRepresentation() where k.hasPrefix("gg.") {
            if let s = v as? String { out[String(k.dropFirst(3))] = s }
        }
        call.resolve(["datos": out])
    }

    /// Si la persona tocó "No permitir", iOS no vuelve a preguntar: se abre la app Salud (o Ajustes) para activarlo.
    @objc func abrirAjustesSalud(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            let ajustes = URL(string: UIApplication.openSettingsURLString)!
            if let salud = URL(string: "x-apple-health://") {
                UIApplication.shared.open(salud, options: [:]) { ok in
                    if !ok { UIApplication.shared.open(ajustes) }
                    call.resolve(["abierto": true])
                }
            } else { UIApplication.shared.open(ajustes); call.resolve(["abierto": true]) }
        }
    }

    /// Ubicación aproximada (precisión de ~1 km), solo cuando la persona activa "Visible cerca".
    @objc func ubicacion(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            guard CLLocationManager.locationServicesEnabled() else { call.reject("Ubicación apagada", "apagada"); return }
            let m = self.gps ?? CLLocationManager()
            m.delegate = self
            m.desiredAccuracy = kCLLocationAccuracyKilometer
            self.gps = m
            self.llamadaUbic = call
            switch m.authorizationStatus {
            case .notDetermined: m.requestWhenInUseAuthorization()
            case .denied, .restricted: self.llamadaUbic = nil; call.reject("Sin permiso", "permiso")
            default: m.requestLocation()
            }
        }
    }

    public func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        guard let call = llamadaUbic else { return }
        switch m.authorizationStatus {
        case .notDetermined: return
        case .denied, .restricted: llamadaUbic = nil; call.reject("Sin permiso", "permiso")
        default: m.requestLocation()
        }
    }

    public func locationManager(_ m: CLLocationManager, didUpdateLocations locs: [CLLocation]) {
        guard let call = llamadaUbic, let l = locs.last else { return }
        llamadaUbic = nil
        call.resolve(["lat": l.coordinate.latitude, "lng": l.coordinate.longitude])
    }

    public func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {
        guard let call = llamadaUbic else { return }
        llamadaUbic = nil
        call.reject(error.localizedDescription, "sin_ubicacion")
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
