package com.tzilumdaf.camera

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ClipData
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.MediaStore
import android.widget.Toast
import androidx.core.content.FileProvider
import java.io.File

/** פותח את המצלמה, מוסר את התמונה לשירות וחוזר לאוצריא. אין לו מסך משלו. */
class ScanActivity : Activity() {
    private var file: File? = null

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        // המערכת יכולה לסגור אותנו בזמן שהמצלמה פתוחה; ממשיכים לחכות לאותו קובץ.
        b?.getString("file")?.let { file = File(it); return }
        Photos.clean(this)
        val f = File(Photos.dir(this), "daf_${System.currentTimeMillis()}.jpg")
        file = f
        val uri = FileProvider.getUriForFile(this, "$packageName.files", f)
        val flags = Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION
        val cam = Intent(MediaStore.ACTION_IMAGE_CAPTURE).putExtra(MediaStore.EXTRA_OUTPUT, uri).addFlags(flags)
        cam.clipData = ClipData.newRawUri("", uri)
        try {
            startActivityForResult(cam, 1)
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, "לא נמצאה אפליקציית מצלמה בטלפון", Toast.LENGTH_LONG).show()
            finish()
        }
    }

    override fun onSaveInstanceState(b: Bundle) {
        super.onSaveInstanceState(b)
        b.putString("file", file?.path)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(req: Int, res: Int, data: Intent?) {
        val f = file
        if (res == RESULT_OK && f != null && f.length() > 0) {
            val fromPlugin = intent.action == Intent.ACTION_VIEW
            PhotoService.start(this, f, if (fromPlugin) HttpReply.cleanNonce(intent.data?.getQueryParameter("n")) else null)
            if (!fromPlugin) openPlugin()
        }
        finish()
    }

    /** הצילום התחיל מהאפליקציה עצמה: פותחים את התוסף באוצריא. */
    private fun openPlugin() {
        try {
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(PLUGIN_LINK)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (_: ActivityNotFoundException) {
            Toast.makeText(this, "אוצריא אינה מותקנת בטלפון", Toast.LENGTH_LONG).show()
        }
    }

    companion object {
        const val PLUGIN_LINK = "otzaria://open/plugin/com.tzilumdaf.plugin"
    }
}
