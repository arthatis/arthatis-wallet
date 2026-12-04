package com.arthatis.wallet.photo

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.util.Base64
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import java.io.ByteArrayOutputStream
import java.io.InputStream

/**
 * Profile photos. The system picker hands over any image; this turns it into the one format the app stores and syncs:
 * base64 JPEG, square, [SIDE] px. The photo leaves the phone only inside the encrypted profile.
 */
object ProfilePhoto {
    const val SIDE = 256

    /** Quality steps tried in order until the JPEG fits [MAX_BYTES]. 80 is the normal case. */
    private val QUALITIES = listOf(80, 65, 50)

    /** A 256 px square is normally 15–40 KB, so this only trips on very noisy images. */
    private const val MAX_BYTES = 60 * 1024

    /** Reads [uri], rotates it upright, centre-crops it to a square and scales it to [SIDE]. Null when unreadable. */
    fun fromUri(context: Context, uri: Uri): String? {
        val source = decodeUpright(context, uri) ?: return null
        val side = minOf(source.width, source.height)
        val square = Bitmap.createBitmap(source, (source.width - side) / 2, (source.height - side) / 2, side, side)
        val scaled = Bitmap.createScaledBitmap(square, SIDE, SIDE, true)
        // JPEG has no alpha, so paint on white first; otherwise transparent PNG areas would come out black.
        val flat = Bitmap.createBitmap(SIDE, SIDE, Bitmap.Config.ARGB_8888)
        Canvas(flat).apply { drawColor(Color.WHITE); drawBitmap(scaled, 0f, 0f, null) }
        return Base64.encodeToString(encode(flat), Base64.NO_WRAP)
    }

    /** Decodes a stored photo for display. Null when the string is empty or corrupt. */
    fun toImage(base64: String?): ImageBitmap? {
        if (base64.isNullOrBlank()) return null
        return runCatching {
            val bytes = Base64.decode(base64, Base64.DEFAULT)
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size)?.asImageBitmap()
        }.getOrNull()
    }

    /**
     * Decodes at a reduced sample size (the crop only needs about twice [SIDE]), so a 12 MP photo never fills memory.
     * EXIF orientation is applied because BitmapFactory ignores it.
     */
    private fun decodeUpright(context: Context, uri: Uri): Bitmap? {
        val resolver = context.contentResolver
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        // decodeStream returns null when only reading bounds, so don't use its result here.
        val opened = resolver.openInputStream(uri) ?: return null
        opened.use { BitmapFactory.decodeStream(it, null, bounds) }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
        var sample = 1
        while (minOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= SIDE * 2) sample *= 2
        val decoded = resolver.openInputStream(uri)?.use {
            BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
        } ?: return null
        val degrees = resolver.openInputStream(uri)?.use { exifDegrees(it) } ?: 0
        if (degrees == 0) return decoded
        return Bitmap.createBitmap(decoded, 0, 0, decoded.width, decoded.height, Matrix().apply { postRotate(degrees.toFloat()) }, true)
    }

    private fun exifDegrees(input: InputStream): Int =
        when (ExifInterface(input).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
            ExifInterface.ORIENTATION_ROTATE_90 -> 90
            ExifInterface.ORIENTATION_ROTATE_180 -> 180
            ExifInterface.ORIENTATION_ROTATE_270 -> 270
            else -> 0
        }

    private fun encode(bitmap: Bitmap): ByteArray {
        var bytes = ByteArray(0)
        for (quality in QUALITIES) {
            val out = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.JPEG, quality, out)
            bytes = out.toByteArray()
            if (bytes.size <= MAX_BYTES) break
        }
        return bytes
    }
}
