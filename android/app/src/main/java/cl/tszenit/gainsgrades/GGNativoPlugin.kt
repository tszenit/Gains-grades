package cl.tszenit.gainsgrades

import android.appwidget.AppWidgetManager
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
@CapacitorPlugin(name = "GGNativo")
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
