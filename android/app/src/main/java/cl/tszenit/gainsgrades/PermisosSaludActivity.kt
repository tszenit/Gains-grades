package cl.tszenit.gainsgrades

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle

/** Health Connect abre esta pantalla cuando el usuario pregunta para qué usamos sus datos: mostramos la política de privacidad. */
class PermisosSaludActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("https://tszenit.cl/Gains-grades/privacidad.html")))
        finish()
    }
}
