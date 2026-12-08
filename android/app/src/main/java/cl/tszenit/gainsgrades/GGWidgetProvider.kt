package cl.tszenit.gainsgrades

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject

/** Widget de inicio: el próximo entreno, su duración y la racha de semanas. */
class GGWidgetProvider : AppWidgetProvider() {

    companion object {
        const val PREFS = "gg_widget"
        const val CLAVE = "datos"

        fun actualizar(context: Context, mgr: AppWidgetManager, ids: IntArray) {
            val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(CLAVE, null)
            val d = try { if (raw != null) JSONObject(raw) else null } catch (e: Exception) { null }
            val abrir = PendingIntent.getActivity(
                context, 0, Intent(context, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
            )
            for (id in ids) {
                val v = RemoteViews(context.packageName, R.layout.gg_widget)
                if (d == null) {
                    v.setTextViewText(R.id.w_cuando, "GAINS & GRADES")
                    v.setTextViewText(R.id.w_titulo, "Abre la app")
                    v.setTextViewText(R.id.w_meta, "para ver tu entreno de hoy")
                    v.setTextViewText(R.id.w_racha, "")
                    v.setViewVisibility(R.id.w_prueba, View.GONE)
                } else {
                    v.setTextViewText(R.id.w_cuando, d.optString("cuando", "HOY").uppercase())
                    v.setTextViewText(R.id.w_titulo, d.optString("titulo", "Entreno"))
                    v.setTextViewText(R.id.w_meta, d.optString("meta", ""))
                    val racha = d.optInt("racha", 0)
                    v.setTextViewText(R.id.w_racha, if (racha > 0) "Racha $racha sem" else "")
                    val prueba = d.optString("prueba", "")
                    v.setTextViewText(R.id.w_prueba, prueba)
                    v.setViewVisibility(R.id.w_prueba, if (prueba.isEmpty()) View.GONE else View.VISIBLE)
                }
                v.setOnClickPendingIntent(R.id.w_raiz, abrir)
                mgr.updateAppWidget(id, v)
            }
        }
    }

    override fun onUpdate(context: Context, mgr: AppWidgetManager, ids: IntArray) = actualizar(context, mgr, ids)
}
