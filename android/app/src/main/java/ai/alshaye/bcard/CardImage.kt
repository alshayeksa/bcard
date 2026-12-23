package ai.alshaye.bcard

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.Typeface
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.ByteArrayOutputStream

/** يرسم البطاقة صورة أفقية 1440×900 للمشاركة، بنفس تصميم صورة الموقع (public/js/card-image.js). */
object CardImage {
    private const val W = 720f
    private const val H = 450f
    private const val SCALE = 2f
    private const val PANEL = 232f
    private const val PAD = 40f
    private const val INK = 0xFF101623.toInt()
    private const val MUTED = 0xFF5E6778.toInt()

    private class Style(val size: Float, val weight: Int, val color: Int, val line: Float)

    suspend fun png(context: Context, api: Api, data: CardData, lang: String, slug: String): ByteArray {
        val photo = Images.load(api, data.photo)
        val logo = if (photo == null) Images.load(api, data.logo) else null
        return withContext(Dispatchers.Default) {
            val bmp = draw(context, data, lang, slug, photo, logo)
            ByteArrayOutputStream().also { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }.toByteArray()
        }
    }

    fun draw(context: Context, data: CardData, lang: String, slug: String, photo: Bitmap?, logo: Bitmap?): Bitmap {
        val rtl = lang == "ar"
        val other = if (rtl) "en" else "ar"
        val (c1l, c2l) = CardRules.THEMES[data.theme] ?: CardRules.THEMES.getValue("emerald")
        val c1 = c1l.toInt()
        val c2 = c2l.toInt()
        val name = data.name.tr(lang)
        val nameOther = data.name[other].takeIf { it.isNotEmpty() && it != name } ?: ""
        val title = data.title.tr(lang)
        val titleOther = if (data.title[other].isNotEmpty() && data.title[lang].isNotEmpty()) data.title[other] else ""
        val company = listOf(data.company.tr(lang), data.dept.tr(lang)).filter { it.isNotEmpty() }.joinToString(" · ")

        val bold = context.resources.getFont(R.font.tajawal_bold)
        val medium = context.resources.getFont(R.font.tajawal_medium)
        val bmp = Bitmap.createBitmap((W * SCALE).toInt(), (H * SCALE).toInt(), Bitmap.Config.ARGB_8888)
        val cv = Canvas(bmp)
        cv.scale(SCALE, SCALE)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.SUBPIXEL_TEXT_FLAG)

        val panelX = if (rtl) 0f else W - PANEL
        val textEdge = if (rtl) W - PAD else PAD
        val textWidth = W - PANEL - PAD * 2
        val align = if (rtl) Paint.Align.RIGHT else Paint.Align.LEFT

        fun font(st: Style) {
            paint.typeface = if (st.weight >= 600) bold else medium
            paint.textSize = st.size
            paint.color = st.color
            paint.style = Paint.Style.FILL
            paint.shader = null
        }
        fun line(value: String, x: Float, top: Float, st: Style, al: Paint.Align = align) {
            font(st)
            paint.textAlign = al
            val fm = paint.fontMetrics
            cv.drawText(value, x, top + (st.line - (fm.descent - fm.ascent)) / 2 - fm.ascent, paint)
        }
        fun wrap(value: String, st: Style, width: Float, maxLines: Int): List<String> {
            font(st)
            val out = ArrayList<String>()
            for (word in value.split(Regex("\\s+")).filter { it.isNotEmpty() }) {
                val joined = if (out.isEmpty()) word else out.last() + " " + word
                if (out.isNotEmpty() && paint.measureText(joined) <= width) out[out.size - 1] = joined else out.add(word)
            }
            if (out.size > maxLines) {
                val kept = out.subList(0, maxLines).toMutableList()
                kept[maxLines - 1] = kept[maxLines - 1] + "…"
                return kept
            }
            return out
        }
        fun fit(value: String, st: Style, width: Float): String {
            font(st)
            var v = value
            while (v.length > 4 && paint.measureText(v) > width) v = v.dropLast(2)
            return if (v == value) v else "$v…"
        }
        fun block(value: String, top: Float, st: Style, maxLines: Int = 2): Float {
            val lines = wrap(value, st, textWidth, maxLines)
            lines.forEachIndexed { i, l -> line(fit(l, st, textWidth), textEdge, top + i * st.line, st) }
            return top + lines.size * st.line
        }

        val clip = Path().apply { addRoundRect(RectF(0f, 0f, W, H), 16f, 16f, Path.Direction.CW) }
        cv.clipPath(clip)
        cv.drawColor(0xFFFFFFFF.toInt())

        // الاسم والمسمى والجهة من الأعلى
        val nameSize = if (name.length > 30) 26f else if (name.length > 20) 31f else 36f
        var y = block(name, PAD, Style(nameSize, 700, INK, nameSize * 1.3f))
        if (nameOther.isNotEmpty()) y = block(nameOther, y + 3, Style(17f, 500, MUTED, 24f), 1)
        y += 14
        paint.shader = null
        paint.style = Paint.Style.FILL
        paint.color = c2
        cv.drawRect(if (rtl) textEdge - 44 else textEdge, y, if (rtl) textEdge else textEdge + 44, y + 3, paint)
        y += 3
        if (title.isNotEmpty()) y = block(title, y + 14, Style(19f, 700, c1, 27f))
        if (titleOther.isNotEmpty()) y = block(titleOther, y + 2, Style(15f, 500, MUTED, 22f), 1)
        if (company.isNotEmpty()) block(company, y + 6, Style(16f, 600, INK, 24f), 1)

        // بيانات التواصل من الأسفل
        val site = data.links.map { CardRules.normUrl(it.v) }.firstOrNull { it.isNotEmpty() }
        val contacts = ArrayList<Pair<String, Int>>()
        data.phones.take(2).forEach { contacts += it.v to 0 }
        data.emails.take(1).forEach { contacts += it.v to 1 }
        if (site != null) contacts += CardRules.prettyUrl(site) to 2
        val row = 24f
        val gap = 9f
        val cst = Style(16f, 500, INK, row)
        y = H - 34 - contacts.size * row - maxOf(0, contacts.size - 1) * gap
        for ((value, kind) in contacts) {
            cv.save()
            cv.translate(if (rtl) textEdge - 20 else textEdge, y + 2)
            cv.scale(20f / 24f, 20f / 24f)
            paint.shader = null
            paint.style = Paint.Style.STROKE
            paint.strokeWidth = 1.7f
            paint.strokeCap = Paint.Cap.ROUND
            paint.strokeJoin = Paint.Join.ROUND
            paint.color = c1
            val p = Path()
            when (kind) {
                0 -> { p.addRoundRect(RectF(7f, 2.5f, 17f, 21.5f), 1.5f, 1.5f, Path.Direction.CW); p.moveTo(11f, 18f); p.lineTo(13f, 18f) }
                1 -> { p.addRoundRect(RectF(3f, 5f, 21f, 19f), 1.5f, 1.5f, Path.Direction.CW); p.moveTo(3.5f, 7.5f); p.lineTo(12f, 13f); p.lineTo(20.5f, 7.5f) }
                else -> { p.addCircle(12f, 12f, 9f, Path.Direction.CW); p.moveTo(3f, 12f); p.lineTo(21f, 12f); p.addOval(RectF(8f, 3f, 16f, 21f), Path.Direction.CW) }
            }
            cv.drawPath(p, paint)
            cv.restore()
            // الأرقام والبريد والروابط تُكتب من اليسار إلى اليمين حتى في البطاقة العربية
            line("\u2066" + fit(value, cst, textWidth - 30) + "\u2069", if (rtl) textEdge - 30 else textEdge + 30, y, cst)
            y += row + gap
        }

        // اللوحة الملوّنة: الصورة أو الشعار في الأعلى، ورمز QR في الأسفل
        paint.style = Paint.Style.FILL
        paint.shader = LinearGradient(panelX, 0f, panelX + PANEL, H, c1, c2, Shader.TileMode.CLAMP)
        cv.drawRect(panelX, 0f, panelX + PANEL, H, paint)
        paint.shader = null
        cv.save()
        cv.clipRect(panelX, 0f, panelX + PANEL, H)
        paint.color = 0x1AFFFFFF
        cv.drawCircle(panelX + PANEL - 10, -20f, 120f, paint)
        cv.restore()
        val cx = panelX + PANEL / 2
        val smooth = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
        if (photo != null) {
            val r = 46f
            val cy = 36 + r
            paint.color = 0xFFFFFFFF.toInt()
            cv.drawCircle(cx, cy, r + 3, paint)
            val s = minOf(photo.width, photo.height)
            val src = Rect((photo.width - s) / 2, (photo.height - s) / 2, (photo.width + s) / 2, (photo.height + s) / 2)
            cv.save()
            cv.clipPath(Path().apply { addCircle(cx, cy, r, Path.Direction.CW) })
            cv.drawBitmap(photo, src, RectF(cx - r, cy - r, cx + r, cy + r), smooth)
            cv.restore()
        } else if (logo != null) {
            val k = minOf(132f / logo.width, 52f / logo.height)
            val lw = logo.width * k
            val lh = logo.height * k
            paint.color = 0xFFFFFFFF.toInt()
            cv.drawRoundRect(RectF(cx - lw / 2 - 12, 40f, cx + lw / 2 + 12, 56f + lh), 10f, 10f, paint)
            cv.drawBitmap(logo, null, RectF(cx - lw / 2, 48f, cx + lw / 2, 48f + lh), smooth)
        } else {
            paint.color = 0x2EFFFFFF
            cv.drawCircle(cx, 82f, 44f, paint)
            val ini = CardRules.initials(name)
            if (ini.isNotEmpty()) line(ini, cx, 82f - 22, Style(34f, 700, 0xFFFFFFFF.toInt(), 44f), Paint.Align.CENTER)
        }
        val qrSize = 150f
        val capLine = 22f
        val siteLine = 19f
        val qrTop = H - 30 - siteLine - 3 - capLine - 12 - qrSize
        paint.style = Paint.Style.FILL
        paint.color = 0xFFFFFFFF.toInt()
        cv.drawRoundRect(RectF(cx - qrSize / 2, qrTop, cx + qrSize / 2, qrTop + qrSize), 8f, 8f, paint)
        val m = Qr.matrix(Config.cardUrl(slug))
        val cell = (qrSize - 16) / m.size
        val qx = cx - qrSize / 2 + 8
        val qy = qrTop + 8
        paint.color = 0xFF000000.toInt()
        paint.isAntiAlias = false
        for (r in m.indices) for (c in m.indices) if (m[r][c]) {
            cv.drawRect(qx + c * cell, qy + r * cell, qx + (c + 1) * cell + 0.05f, qy + (r + 1) * cell + 0.05f, paint)
        }
        paint.isAntiAlias = true
        val caption = if (rtl) "امسح الرمز لفتح البطاقة" else "Scan to open the card"
        line(caption, cx, qrTop + qrSize + 12, Style(15f, 700, 0xFFFFFFFF.toInt(), capLine), Paint.Align.CENTER)
        val sst = Style(13f, 500, 0xD1FFFFFF.toInt(), siteLine)
        line(fit(Config.cardLabel(slug), sst, PANEL - 24), cx, qrTop + qrSize + 12 + capLine + 3, sst, Paint.Align.CENTER)
        return bmp
    }
}
