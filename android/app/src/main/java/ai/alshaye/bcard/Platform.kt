package ai.alshaye.bcard

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.util.Base64
import android.util.LruCache
import androidx.compose.runtime.Composable
import androidx.compose.runtime.produceState
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.core.content.FileProvider
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream
import java.io.File

/** صور البطاقات (/img/<id>) لا تتغير بعد رفعها، فتُحفظ في الذاكرة. */
object Images {
    private val cache = object : LruCache<String, Bitmap>(12 * 1024 * 1024) {
        override fun sizeOf(key: String, value: Bitmap): Int = value.byteCount
    }

    suspend fun load(api: Api, path: String): Bitmap? {
        if (path.isEmpty()) return null
        cache.get(path)?.let { return it }
        return try {
            val bytes = api.image(path)
            withContext(Dispatchers.Default) { BitmapFactory.decodeByteArray(bytes, 0, bytes.size) }?.also { cache.put(path, it) }
        } catch (e: ApiException) {
            null
        }
    }
}

@Composable
fun rememberRemoteImage(path: String): ImageBitmap? {
    val api = LocalModel.current.api
    return produceState<ImageBitmap?>(initialValue = null, path) {
        value = Images.load(api, path)?.asImageBitmap()
    }.value
}

object Qr {
    /** مصفوفة رمز QR بلا هامش: true للمربع الداكن. */
    fun matrix(text: String): Array<BooleanArray> {
        val hints = mapOf(EncodeHintType.ERROR_CORRECTION to ErrorCorrectionLevel.M, EncodeHintType.MARGIN to 0)
        val m = QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0, hints)
        return Array(m.height) { y -> BooleanArray(m.width) { x -> m.get(x, y) } }
    }

    fun bitmap(text: String, size: Int, dark: Int = Color.BLACK, light: Int = Color.WHITE): Bitmap {
        val m = matrix(text)
        val n = m.size
        val cell = maxOf(1, size / n)
        val bmp = Bitmap.createBitmap(n * cell, n * cell, Bitmap.Config.ARGB_8888)
        val pixels = IntArray(n * cell * n * cell)
        for (y in 0 until n * cell) for (x in 0 until n * cell) pixels[y * n * cell + x] = if (m[y / cell][x / cell]) dark else light
        bmp.setPixels(pixels, 0, n * cell, 0, 0, n * cell, n * cell)
        return bmp
    }
}

/** تجهيز الصورة المختارة للرفع: الخادم يقبل JPEG/PNG/WebP حتى 400KB في حقل dataUrl. */
object ImagePrep {
    private const val MAX_BYTES = 380 * 1024

    private fun decode(context: Context, uri: Uri, target: Int): Bitmap? {
        val resolver = context.contentResolver
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        // مع inJustDecodeBounds تعيد decodeStream قيمة null دائمًا، والمقاسات تُكتب في bounds
        (resolver.openInputStream(uri) ?: return null).use { BitmapFactory.decodeStream(it, null, bounds) }
        if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return null
        var sample = 1
        while (minOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= target) sample *= 2
        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        val bmp = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, opts) } ?: return null
        val degrees = runCatching {
            resolver.openInputStream(uri)?.use {
                when (ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                    ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                    ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                    ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                    else -> 0f
                }
            }
        }.getOrNull() ?: 0f
        if (degrees == 0f) return bmp
        return Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, Matrix().apply { postRotate(degrees) }, true)
    }

    private fun dataUrl(mime: String, bytes: ByteArray): String = "data:$mime;base64," + Base64.encodeToString(bytes, Base64.NO_WRAP)

    private fun jpeg(bmp: Bitmap): ByteArray {
        // JPEG بلا شفافية: نرسم على خلفية بيضاء
        val flat = Bitmap.createBitmap(bmp.width, bmp.height, Bitmap.Config.ARGB_8888)
        Canvas(flat).apply { drawColor(Color.WHITE); drawBitmap(bmp, 0f, 0f, null) }
        var quality = 88
        while (true) {
            val out = ByteArrayOutputStream()
            flat.compress(Bitmap.CompressFormat.JPEG, quality, out)
            if (out.size() <= MAX_BYTES || quality <= 40) return out.toByteArray()
            quality -= 12
        }
    }

    /** صورة شخصية: مربع 512 من الوسط بصيغة JPEG (الصيغة الوحيدة التي تُضمَّن في ملف جهة الاتصال). */
    suspend fun photo(context: Context, uri: Uri): String? = withContext(Dispatchers.Default) {
        val src = decode(context, uri, 512) ?: return@withContext null
        val side = minOf(src.width, src.height)
        val square = Bitmap.createBitmap(src, (src.width - side) / 2, (src.height - side) / 2, side, side)
        val scaled = if (side == 512) square else Bitmap.createScaledBitmap(square, 512, 512, true)
        dataUrl("image/jpeg", jpeg(scaled))
    }

    /** شعار: يُحتوى داخل 480×240 بصيغة PNG للحفاظ على الشفافية. */
    suspend fun logo(context: Context, uri: Uri): String? = withContext(Dispatchers.Default) {
        val src = decode(context, uri, 480) ?: return@withContext null
        val k = minOf(480f / src.width, 240f / src.height, 1f)
        val w = maxOf(1, (src.width * k).toInt())
        val h = maxOf(1, (src.height * k).toInt())
        val scaled = if (k == 1f) src else Bitmap.createScaledBitmap(src, w, h, true)
        val out = ByteArrayOutputStream()
        scaled.compress(Bitmap.CompressFormat.PNG, 100, out)
        if (out.size() <= MAX_BYTES) dataUrl("image/png", out.toByteArray()) else dataUrl("image/jpeg", jpeg(scaled))
    }
}

/** فتح التطبيقات الأخرى والمشاركة. كل دالة تعيد false إن لم يوجد تطبيق مناسب. */
object Actions {
    private fun start(context: Context, intent: Intent): Boolean = try {
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        true
    } catch (e: Exception) {
        false
    }

    fun open(context: Context, url: String): Boolean = start(context, Intent(Intent.ACTION_VIEW, Uri.parse(url)))
    fun dial(context: Context, phone: String): Boolean = start(context, Intent(Intent.ACTION_DIAL, Uri.parse(CardRules.telUri(phone))))
    fun mail(context: Context, email: String): Boolean = start(context, Intent(Intent.ACTION_SENDTO, Uri.parse("mailto:$email")))

    fun copy(context: Context, text: String) {
        (context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("bcard", text))
    }

    fun shareText(context: Context, text: String): Boolean {
        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text)
        return start(context, Intent.createChooser(send, null))
    }

    private fun sharedFile(context: Context, name: String, bytes: ByteArray): Uri {
        val dir = File(context.cacheDir, "shared").apply { mkdirs() }
        dir.listFiles()?.forEach { it.delete() }
        val file = File(dir, name).apply { writeBytes(bytes) }
        return FileProvider.getUriForFile(context, context.packageName + ".files", file)
    }

    private fun fileName(name: String, ext: String): String =
        name.replace(Regex("[\\\\/:*?\"<>|\\u0000-\\u001f]+"), " ").trim().ifEmpty { "card" } + ext

    fun shareImage(context: Context, name: String, png: ByteArray, text: String): Boolean {
        val uri = sharedFile(context, fileName(name, ".png"), png)
        val send = Intent(Intent.ACTION_SEND).setType("image/png")
            .putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_TEXT, text)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        send.clipData = ClipData.newRawUri(null, uri)
        return start(context, Intent.createChooser(send, null))
    }

    /** هل يُحفظ في المعرض بلا إذن؟ (أندرويد 10 وما بعده) */
    val canSaveToGallery: Boolean get() = android.os.Build.VERSION.SDK_INT >= 29

    /** يحفظ صورة البطاقة في معرض الصور (Pictures/bcard). */
    fun saveToGallery(context: Context, name: String, png: ByteArray): Boolean {
        if (!canSaveToGallery) return false
        val resolver = context.contentResolver
        val values = android.content.ContentValues().apply {
            put(android.provider.MediaStore.Images.Media.DISPLAY_NAME, fileName(name, ".png"))
            put(android.provider.MediaStore.Images.Media.MIME_TYPE, "image/png")
            put(android.provider.MediaStore.Images.Media.RELATIVE_PATH, "Pictures/bcard")
            put(android.provider.MediaStore.Images.Media.IS_PENDING, 1)
        }
        val uri = resolver.insert(android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) ?: return false
        return try {
            resolver.openOutputStream(uri)?.use { it.write(png) } ?: throw java.io.IOException("no stream")
            values.clear()
            values.put(android.provider.MediaStore.Images.Media.IS_PENDING, 0)
            resolver.update(uri, values, null, null)
            true
        } catch (_: Exception) {
            runCatching { resolver.delete(uri, null, null) }
            false
        }
    }

    /** يفتح ملف vCard في تطبيق جهات الاتصال ليحفظه المستخدم. */
    fun openVcard(context: Context, name: String, vcf: ByteArray): Boolean {
        val uri = sharedFile(context, fileName(name, ".vcf"), vcf)
        val view = Intent(Intent.ACTION_VIEW).setDataAndType(uri, "text/x-vcard").addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        return start(context, view)
    }
}
