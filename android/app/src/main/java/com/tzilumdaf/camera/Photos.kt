package com.tzilumdaf.camera

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import java.io.File

/** קובצי הצילום הזמניים. נשמרים רק במטמון של האפליקציה ונמחקים אחרי המסירה. */
object Photos {
    private const val MAX_SIDE = 2600

    fun dir(c: Context) = File(c.cacheDir, "photos").apply { mkdirs() }

    fun clean(c: Context, except: File? = null) {
        dir(c).listFiles()?.forEach { if (it != except) it.delete() }
    }

    /** מקטין ומיישר לפי נתוני הצילום, כדי שהמסירה והזיהוי יהיו מהירים. בכישלון נשאר המקור. */
    fun shrink(f: File) {
        try {
            val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeFile(f.path, o)
            val side = maxOf(o.outWidth, o.outHeight)
            if (side <= 0) return
            val turn = when (ExifInterface(f.path).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1)) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
            if (side <= MAX_SIDE && turn == 0f) return
            var sample = 1
            while (side / (sample * 2) >= MAX_SIDE) sample *= 2
            val src = BitmapFactory.decodeFile(f.path, BitmapFactory.Options().apply { inSampleSize = sample }) ?: return
            val scale = minOf(1f, MAX_SIDE.toFloat() / maxOf(src.width, src.height))
            val m = Matrix().apply { postScale(scale, scale); postRotate(turn) }
            val out = Bitmap.createBitmap(src, 0, 0, src.width, src.height, m, true)
            val tmp = File(f.path + ".tmp")
            tmp.outputStream().use { out.compress(Bitmap.CompressFormat.JPEG, 90, it) }
            tmp.renameTo(f)
        } catch (_: Exception) {
        } catch (_: OutOfMemoryError) {
        }
    }
}
