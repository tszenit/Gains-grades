package cl.tszenit.gainsgrades

import android.Manifest
import android.appwidget.AppWidgetManager
import android.location.Location
import android.location.LocationManager
import android.os.Build
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.getcapacitor.PermissionState
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import androidx.activity.result.ActivityResult
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.ExerciseSessionRecord
import androidx.health.connect.client.records.metadata.Metadata
import androidx.health.connect.client.units.Energy
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import java.time.Instant
import java.time.ZoneId

/**
 * Puente nativo de Gains & Grades:
 *  - Salud: guarda cada entreno en Health Connect (Fit, Samsung Health, etc.).
 *  - Widget: guarda el entreno de hoy y la racha para el widget de la pantalla de inicio.
 */
@CapacitorPlugin(
    name = "GGNativo",
    permissions = [Permission(alias = "ubicacion", strings = [Manifest.permission.ACCESS_COARSE_LOCATION])]
)
class GGNativoPlugin : Plugin() {

    private val permisos = setOf(
        HealthPermission.getWritePermission(ExerciseSessionRecord::class),
        HealthPermission.getWritePermission(ActiveCaloriesBurnedRecord::class)
    )

    private fun disponible(): Boolean =
        HealthConnectClient.getSdkStatus(context) == HealthConnectClient.SDK_AVAILABLE

    @PluginMethod
    fun saludEstado(call: PluginCall) {
        if (!disponible()) {
            call.resolve(JSObject().put("disponible", false).put("conectado", false)); return
        }
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val dados = HealthConnectClient.getOrCreate(context).permissionController.getGrantedPermissions()
                call.resolve(JSObject().put("disponible", true).put("conectado", dados.containsAll(permisos)))
            } catch (e: Exception) {
                call.resolve(JSObject().put("disponible", true).put("conectado", false))
            }
        }
    }

    @PluginMethod
    fun pedirSalud(call: PluginCall) {
        if (!disponible()) { call.reject("Health Connect no está disponible en este teléfono", "no_disponible"); return }
        val intent = PermissionController.createRequestPermissionResultContract().createIntent(context, permisos)
        startActivityForResult(call, intent, "resultadoSalud")
    }

    @ActivityCallback
    private fun resultadoSalud(call: PluginCall, result: ActivityResult) {
        val dados = PermissionController.createRequestPermissionResultContract().parseResult(result.resultCode, result.data)
        call.resolve(JSObject().put("conectado", dados.containsAll(permisos)))
    }

    @PluginMethod
    fun guardarEntreno(call: PluginCall) {
        if (!disponible()) { call.reject("Health Connect no está disponible", "no_disponible"); return }
        val inicio = Instant.ofEpochMilli(call.getLong("inicio") ?: run { call.reject("Falta inicio"); return })
        val fin = Instant.ofEpochMilli(call.getLong("fin") ?: System.currentTimeMillis())
        val titulo = call.getString("titulo") ?: "Entreno de fuerza"
        val notas = call.getString("notas")
        val kcal = call.getDouble("kcal") ?: 0.0
        val zona = ZoneId.systemDefault().rules
        CoroutineScope(Dispatchers.IO).launch {
            try {
                val registros = mutableListOf<androidx.health.connect.client.records.Record>(
                    ExerciseSessionRecord(
                        startTime = inicio, startZoneOffset = zona.getOffset(inicio),
                        endTime = fin, endZoneOffset = zona.getOffset(fin),
                        metadata = Metadata.manualEntry(),
                        exerciseType = ExerciseSessionRecord.EXERCISE_TYPE_STRENGTH_TRAINING,
                        title = titulo, notes = notas
                    )
                )
                if (kcal > 0) registros.add(
                    ActiveCaloriesBurnedRecord(
                        startTime = inicio, startZoneOffset = zona.getOffset(inicio),
                        endTime = fin, endZoneOffset = zona.getOffset(fin),
                        energy = Energy.kilocalories(kcal), metadata = Metadata.manualEntry()
                    )
                )
                HealthConnectClient.getOrCreate(context).insertRecords(registros)
                call.resolve(JSObject().put("ok", true))
            } catch (e: SecurityException) {
                call.reject("Falta el permiso de Health Connect", "sin_permiso")
            } catch (e: Exception) {
                call.reject(e.message ?: "Error al guardar en Health Connect", "error")
            }
        }
    }

    /** Abre el chat en WhatsApp normal (no Business) si está instalado, aunque Business sea la app predeterminada. */
    @PluginMethod
    fun abrirWhatsApp(call: PluginCall) {
        val url = call.getString("url") ?: run { call.reject("Falta url"); return }
        val pm = context.packageManager
        val paquete = listOf("com.whatsapp", "com.whatsapp.w4b").firstOrNull { instalado(pm, it) }
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        if (paquete != null) intent.setPackage(paquete)
        try {
            context.startActivity(intent)
            call.resolve(JSObject().put("app", paquete ?: "navegador"))
        } catch (e: Exception) {
            try {
                context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                call.resolve(JSObject().put("app", "predeterminada"))
            } catch (e2: Exception) {
                call.reject("No se pudo abrir WhatsApp", "error")
            }
        }
    }

    @Suppress("DEPRECATION")
    private fun instalado(pm: PackageManager, paquete: String): Boolean =
        try { pm.getPackageInfo(paquete, 0); true } catch (e: PackageManager.NameNotFoundException) { false }

    /** Si se rechazó el permiso, Android no vuelve a preguntar: abre los permisos de Health Connect de esta app. */
    @PluginMethod
    fun abrirAjustesSalud(call: PluginCall) {
        val intentos = mutableListOf<Intent>()
        if (Build.VERSION.SDK_INT >= 34) intentos.add(Intent("android.health.connect.action.MANAGE_HEALTH_PERMISSIONS").putExtra(Intent.EXTRA_PACKAGE_NAME, context.packageName))
        intentos.add(Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS))
        intentos.add(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + context.packageName)))
        for (i in intentos) {
            try { context.startActivity(i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)); call.resolve(JSObject().put("abierto", true)); return } catch (e: Exception) { }
        }
        call.reject("No se pudo abrir", "error")
    }

    /** Bordes del sistema que tapan el WebView (barra de estado, cámara, barra de gestos), en px de CSS. */
    @PluginMethod
    fun insets(call: PluginCall) {
        activity.runOnUiThread {
            val v = bridge.webView
            val d = context.resources.displayMetrics.density
            val ins = ViewCompat.getRootWindowInsets(v)?.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            val pos = IntArray(2); v.getLocationOnScreen(pos)
            val alto = v.rootView.height
            val arriba = maxOf(0, (ins?.top ?: 0) - pos[1])
            val abajo = maxOf(0, (ins?.bottom ?: 0) - (alto - (pos[1] + v.height)))
            // en horizontal la cámara y la barra de gestos quedan a los costados
            val ancho = v.rootView.width
            val izq = maxOf(0, (ins?.left ?: 0) - pos[0])
            val der = maxOf(0, (ins?.right ?: 0) - (ancho - (pos[0] + v.width)))
            call.resolve(JSObject().put("top", (arriba / d).toDouble()).put("bottom", (abajo / d).toDouble())
                .put("left", (izq / d).toDouble()).put("right", (der / d).toDouble()))
        }
    }

    /** Copia de la sesión y datos clave fuera del WebView, por si se limpia su almacenamiento. */
    @PluginMethod
    fun respaldoGuardar(call: PluginCall) {
        val datos = call.getObject("datos") ?: JSObject()
        val ed = context.getSharedPreferences("gg_respaldo", Context.MODE_PRIVATE).edit()
        datos.keys().forEach { k -> val v = datos.opt(k); if (v is String) ed.putString(k, v) else ed.remove(k) }
        ed.apply()
        call.resolve()
    }

    @PluginMethod
    fun respaldoLeer(call: PluginCall) {
        val out = JSObject()
        context.getSharedPreferences("gg_respaldo", Context.MODE_PRIVATE).all.forEach { (k, v) -> if (v is String) out.put(k, v) }
        call.resolve(JSObject().put("datos", out))
    }

    /** Ubicación aproximada (permiso de ubicación aproximada), solo con "Visible cerca" activado. */
    @PluginMethod
    fun ubicacion(call: PluginCall) {
        if (getPermissionState("ubicacion") != PermissionState.GRANTED) { requestPermissionForAlias("ubicacion", call, "permisoUbicacion"); return }
        leerUbicacion(call)
    }

    @PermissionCallback
    private fun permisoUbicacion(call: PluginCall) {
        if (getPermissionState("ubicacion") == PermissionState.GRANTED) leerUbicacion(call) else call.reject("Sin permiso", "permiso")
    }

    private fun leerUbicacion(call: PluginCall) {
        val lm = context.getSystemService(Context.LOCATION_SERVICE) as LocationManager
        val prov = listOf(LocationManager.NETWORK_PROVIDER, LocationManager.GPS_PROVIDER, LocationManager.PASSIVE_PROVIDER)
            .firstOrNull { try { lm.isProviderEnabled(it) } catch (e: Exception) { false } }
        if (prov == null) { call.reject("Ubicación apagada", "apagada"); return }
        val responder = { l: Location? ->
            if (l != null) call.resolve(JSObject().put("lat", l.latitude).put("lng", l.longitude)) else call.reject("Sin ubicación", "sin_ubicacion")
        }
        try {
            if (Build.VERSION.SDK_INT >= 30) {
                lm.getCurrentLocation(prov, null, context.mainExecutor) { l -> responder(l ?: try { lm.getLastKnownLocation(prov) } catch (e: SecurityException) { null }) }
            } else {
                responder(lm.getLastKnownLocation(prov))
            }
        } catch (e: SecurityException) {
            call.reject("Sin permiso", "permiso")
        }
    }

    @PluginMethod
    fun widget(call: PluginCall) {
        val datos = call.data.toString()
        context.getSharedPreferences(GGWidgetProvider.PREFS, Context.MODE_PRIVATE).edit().putString(GGWidgetProvider.CLAVE, datos).apply()
        val mgr = AppWidgetManager.getInstance(context)
        val ids = mgr.getAppWidgetIds(ComponentName(context, GGWidgetProvider::class.java))
        if (ids.isNotEmpty()) GGWidgetProvider.actualizar(context, mgr, ids)
        call.resolve()
    }
}
