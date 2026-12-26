package ai.alshaye.bcard.ui

import androidx.compose.material.icons.rounded.Lock
import ai.alshaye.bcard.ApiException
import ai.alshaye.bcard.Bi
import ai.alshaye.bcard.CardData
import ai.alshaye.bcard.CardRules
import ai.alshaye.bcard.Config
import ai.alshaye.bcard.Email
import ai.alshaye.bcard.ImagePrep
import ai.alshaye.bcard.Link
import ai.alshaye.bcard.LocalL10n
import ai.alshaye.bcard.LocalModel
import ai.alshaye.bcard.Phone
import ai.alshaye.bcard.Screen
import ai.alshaye.bcard.SlugCheck
import ai.alshaye.bcard.rememberRemoteImage
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AddPhotoAlternate
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** محرّر البطاقة: كل الحقول باللغتين، الصور، الأرقام، الروابط، المظهر، ورابط البطاقة مع فحصه. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun EditorScreen(cardId: String) {
    val model = LocalModel.current
    val L = LocalL10n.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val card = model.card(cardId) ?: return

    var data by remember(cardId) { mutableStateOf(card.data) }
    var slug by remember(cardId) { mutableStateOf(card.slug) }
    var saved by remember(cardId) { mutableStateOf(card.data to card.slug) }
    var fieldLang by remember(cardId) { mutableStateOf(model.lang) }
    var errors by remember { mutableStateOf<Map<String, String>>(emptyMap()) }
    var slugError by remember { mutableStateOf<String?>(null) }
    var check by remember { mutableStateOf<SlugCheck?>(null) }
    var checking by remember { mutableStateOf(false) }
    var saving by remember { mutableStateOf(false) }
    var uploading by remember { mutableStateOf<String?>(null) }
    var preview by remember { mutableStateOf(false) }
    var confirmDiscard by remember { mutableStateOf(false) }
    var requestSlug by remember { mutableStateOf<String?>(null) }

    val dirty = data != saved.first || slug != saved.second
    fun close() {
        model.stack.remove(Screen.Edit(cardId))
    }
    fun back() {
        if (dirty) confirmDiscard = true else close()
    }
    BackHandler(onBack = ::back)

    fun err(field: String): String? = errors[field]?.let { L.error(it) }
    fun edit(field: String, next: CardData) {
        data = next
        if (errors.isNotEmpty()) errors = errors.filterKeys { it != field && !it.startsWith("$field.") }
    }

    // فحص الرابط بعد توقف الكتابة
    LaunchedEffect(slug) {
        check = null
        slugError = null
        if (slug == saved.second || slug.isEmpty()) {
            checking = false
            return@LaunchedEffect
        }
        if (!CardRules.slugValid(slug)) {
            checking = false
            check = SlugCheck(false, "slug_invalid")
            return@LaunchedEffect
        }
        checking = true
        delay(450)
        check = try {
            model.api.slugCheck(slug, cardId)
        } catch (e: ApiException) {
            null
        }
        checking = false
    }

    fun save() {
        if (saving) return
        val clean = CardRules.sanitize(data)
        val local = CardRules.validate(clean)
        if (local.isNotEmpty()) {
            data = clean
            errors = local.associate { it.field to it.code }
            model.fail(L.error(local.first().code))
            return
        }
        if (!CardRules.slugValid(slug)) {
            slugError = "slug_invalid"
            model.fail(L.error("slug_invalid"))
            return
        }
        saving = true
        scope.launch {
            try {
                val result = model.saveCard(cardId, clean, slug)
                saved = result.data to result.slug
                data = result.data
                slug = result.slug
                model.notice = L("ed.saved")
                close()
            } catch (e: ApiException) {
                when {
                    e.code == "invalid_card" -> {
                        data = clean
                        errors = e.fields.associate { it.field to it.code }
                        model.fail(L.error(e.fields.firstOrNull()?.code ?: e.code))
                    }
                    e.code.startsWith("slug_") -> {
                        slugError = e.code
                        model.fail(L.error(e.code))
                    }
                    else -> model.report(e)
                }
            } finally {
                saving = false
            }
        }
    }

    fun upload(kind: String, uri: android.net.Uri?) {
        if (uri == null || uploading != null) return
        uploading = kind
        scope.launch {
            try {
                val dataUrl = (if (kind == "photo") ImagePrep.photo(context, uri) else ImagePrep.logo(context, uri)) ?: throw ApiException("image_invalid")
                val url = model.api.uploadImage(cardId, kind, dataUrl)
                data = if (kind == "photo") data.copy(photo = url) else data.copy(logo = url)
            } catch (e: ApiException) {
                model.report(e)
            } catch (e: Exception) {
                model.fail(L.error("image_invalid"))
            } finally {
                uploading = null
            }
        }
    }
    val pickPhoto = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { upload("photo", it) }
    val pickLogo = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { upload("logo", it) }
    val imagesOnly = PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)

    Column(Modifier.fillMaxSize().background(Palette.Paper).statusBarsPadding()) {
        TopBar(L("ed.title"), Icons.AutoMirrored.Rounded.ArrowBack, L("c.back"), ::back) {
            IconButton(onClick = { preview = true }) { Icon(Icons.Rounded.Visibility, L("card.preview"), tint = Palette.Ink) }
            TextButton(onClick = ::save, enabled = !saving) {
                if (saving) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = Palette.Emerald)
                else Text(L("c.save"), style = MaterialTheme.typography.labelLarge, color = Palette.Emerald)
            }
        }
        Column(
            Modifier.fillMaxSize().imePadding().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).navigationBarsPadding(),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Section(L("ed.sBasic")) {
                Segmented(listOf("ar" to "العربية", "en" to "English"), fieldLang, { fieldLang = it }, Modifier.fillMaxWidth())
                Text(L("ed.langNote"), style = MaterialTheme.typography.bodySmall, color = Palette.Muted)
                val ltr = fieldLang == "en"
                fun bi(b: Bi, v: String) = b.with(fieldLang, v)
                Field(data.name[fieldLang], { edit("name", data.copy(name = bi(data.name, it))) }, L("ed.name"), error = err("name"), ltr = ltr)
                Field(data.title[fieldLang], { data = data.copy(title = bi(data.title, it)) }, L("ed.jobTitle"), ltr = ltr)
                Field(data.company[fieldLang], { data = data.copy(company = bi(data.company, it)) }, L("ed.company"), ltr = ltr)
                Field(data.dept[fieldLang], { data = data.copy(dept = bi(data.dept, it)) }, L("ed.dept"), ltr = ltr)
                Field(data.bio[fieldLang], { data = data.copy(bio = bi(data.bio, it.take(500))) }, L("ed.bio"), ltr = ltr, lines = 3)
                Field(data.address[fieldLang], { data = data.copy(address = bi(data.address, it)) }, L("ed.address"), ltr = ltr)
                Field(data.map, { edit("map", data.copy(map = it)) }, L("ed.map"), error = err("map"), ltr = true, keyboard = KeyboardType.Uri)
            }

            Section(L("ed.sImages")) {
                ImageSlot(L("ed.photo"), L("ed.photoHint"), data.photo, round = true, busy = uploading == "photo", onPick = { pickPhoto.launch(imagesOnly) }, onRemove = { data = data.copy(photo = "") })
                ImageSlot(L("ed.logo"), L("ed.logoHint"), data.logo, round = false, busy = uploading == "logo", onPick = { pickLogo.launch(imagesOnly) }, onRemove = { data = data.copy(logo = "") })
            }

            Section(L("ed.sPhones")) {
                data.phones.forEachIndexed { i, p ->
                    fun set(next: Phone) = edit("phones", data.copy(phones = data.phones.toMutableList().also { it[i] = next }))
                    Row(verticalAlignment = Alignment.Top) {
                        Field(p.v, { set(p.copy(v = it)) }, L("ed.phone"), Modifier.weight(1f), error = err("phones.$i"), ltr = true, keyboard = KeyboardType.Phone)
                        RemoveButton { edit("phones", data.copy(phones = data.phones.filterIndexed { j, _ -> j != i })) }
                    }
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        for (t in CardRules.PHONE_TYPES) Pill(L("t.$t"), p.type == t, { set(p.copy(type = t)) })
                        Pill(L("card.whatsapp"), p.wa, { set(p.copy(wa = !p.wa)) }, icon = brandIcon("whatsapp"), tint = Palette.WhatsApp)
                    }
                    if (i < data.phones.lastIndex) Spacer(Modifier.height(2.dp))
                }
                AddRow(L("ed.addPhone"), data.phones.size < CardRules.MAX_PHONES) { data = data.copy(phones = data.phones + Phone(wa = data.phones.isEmpty())) }
            }

            Section(L("ed.sEmails")) {
                data.emails.forEachIndexed { i, e ->
                    fun set(next: Email) = edit("emails", data.copy(emails = data.emails.toMutableList().also { it[i] = next }))
                    Row(verticalAlignment = Alignment.Top) {
                        Field(e.v, { set(e.copy(v = it)) }, L("auth.email"), Modifier.weight(1f), error = err("emails.$i"), ltr = true, keyboard = KeyboardType.Email)
                        RemoveButton { edit("emails", data.copy(emails = data.emails.filterIndexed { j, _ -> j != i })) }
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        for (t in CardRules.EMAIL_TYPES) Pill(L("t.$t"), e.type == t, { set(e.copy(type = t)) })
                    }
                }
                AddRow(L("ed.addEmail"), data.emails.size < CardRules.MAX_EMAILS) { data = data.copy(emails = data.emails + Email()) }
            }

            Section(L("ed.sLinks")) {
                data.links.forEachIndexed { i, l ->
                    fun set(next: Link) = edit("links", data.copy(links = data.links.toMutableList().also { it[i] = next }))
                    Row(verticalAlignment = Alignment.Top) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            Field(l.v, { set(l.copy(v = it)) }, L("ed.link"), error = err("links.$i"), ltr = true, keyboard = KeyboardType.Uri)
                            Field(l.label, { set(l.copy(label = it.take(40))) }, L("ed.linkLabel"))
                        }
                        RemoveButton { edit("links", data.copy(links = data.links.filterIndexed { j, _ -> j != i })) }
                    }
                }
                AddRow(L("ed.addLink"), data.links.size < CardRules.MAX_LINKS) { data = data.copy(links = data.links + Link()) }
            }

            Section(L("ed.sSocials")) {
                Text(L("ed.socialHint"), style = MaterialTheme.typography.bodySmall, color = Palette.Muted)
                for ((key, def) in CardRules.SOCIALS) {
                    Field(
                        data.socials[key] ?: "",
                        { v -> edit("socials.$key", data.copy(socials = LinkedHashMap(data.socials).also { m -> if (v.isEmpty()) m.remove(key) else m[key] = v })) },
                        def.first, error = err("socials.$key"), ltr = true, keyboard = KeyboardType.Uri,
                    )
                }
            }

            Section(L("ed.sLook")) {
                Text(L("ed.theme"), style = MaterialTheme.typography.labelMedium, color = Palette.Muted)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(12.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    for (t in CardRules.THEMES.keys) {
                        val on = data.theme == t
                        Box(
                            Modifier.size(46.dp).clip(CircleShape).border(2.dp, if (on) Palette.Ink else Color.Transparent, CircleShape).padding(4.dp)
                                .clip(CircleShape).background(themeBrush(t)).clickable(role = Role.RadioButton, onClickLabel = t) { data = data.copy(theme = t) },
                            contentAlignment = Alignment.Center,
                        ) {
                            if (on) Icon(Icons.Rounded.Check, null, Modifier.size(20.dp), tint = Color.White)
                        }
                    }
                }
                Text(L("ed.defLang"), Modifier.padding(top = 4.dp), style = MaterialTheme.typography.labelMedium, color = Palette.Muted)
                Segmented(listOf("ar" to "العربية", "en" to "English"), data.defLang, { data = data.copy(defLang = it) }, Modifier.fillMaxWidth())

                Spacer(Modifier.height(2.dp))
                val c = check
                val problem = slugError ?: c?.takeIf { !it.ok && it.reason in setOf("slug_taken", "slug_invalid") }?.reason
                Field(
                    slug, { slug = CardRules.slugInput(it) }, L("ed.slug"), ltr = true, keyboard = KeyboardType.Ascii, ime = ImeAction.Done,
                    prefix = Config.HOST + "/", error = problem?.let { L.error(it) }, hint = L("ed.slugHintApp"),
                )
                if (checking) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        CircularProgressIndicator(Modifier.size(14.dp), strokeWidth = 2.dp, color = Palette.Muted)
                        Spacer(Modifier.width(8.dp))
                        Text(L("ed.slugChecking"), style = MaterialTheme.typography.bodySmall, color = Palette.Muted)
                    }
                } else if (c != null && c.ok) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Rounded.CheckCircle, null, Modifier.size(16.dp), tint = Palette.Emerald2)
                        Spacer(Modifier.width(6.dp))
                        Text(L("ed.slugOk"), style = MaterialTheme.typography.bodySmall, color = Palette.Emerald)
                    }
                } else if (c != null && (c.reason == "slug_premium" || c.reason == "slug_blocked")) {
                    PremiumBox(c, onUse = { slug = it }, onRequest = { requestSlug = slug })
                }
            }
            PrimaryButton(L("c.save"), ::save, Modifier.fillMaxWidth(), Icons.Rounded.Check, loading = saving)
            Spacer(Modifier.height(20.dp))
        }
    }

    if (preview) {
        val clean = CardRules.sanitize(data)
        var lang by remember { mutableStateOf(if (clean.hasLang(fieldLang)) fieldLang else if (fieldLang == "ar") "en" else "ar") }
        Dialog(onDismissRequest = { preview = false }, properties = DialogProperties(usePlatformDefaultWidth = false)) {
            Column(Modifier.fillMaxSize().background(Palette.Paper).statusBarsPadding()) {
                TopBar(L("card.previewNote"), Icons.Rounded.Close, L("c.close"), { preview = false })
                Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).navigationBarsPadding()) {
                    CardContent(clean, lang, { lang = it }, null)
                    Spacer(Modifier.height(28.dp))
                }
            }
        }
    }
    if (confirmDiscard) {
        ConfirmDialog(L("ed.discardAsk"), L("ed.discardBody"), L("ed.discard"), danger = true, dismiss = L("ed.keep"), onDismiss = { confirmDiscard = false }, onConfirm = { confirmDiscard = false; close() })
    }
    requestSlug?.let { wanted ->
        var phone by remember { mutableStateOf(data.phones.firstOrNull()?.v ?: "") }
        var note by remember { mutableStateOf("") }
        var error by remember { mutableStateOf<String?>(null) }
        var loading by remember { mutableStateOf(false) }
        FormDialog(L("pr.reqTitle"), L("c.send"), loading = loading, onDismiss = { requestSlug = null }, onConfirm = {
            loading = true
            scope.launch {
                try {
                    model.api.requestName(wanted, CardRules.toLatinDigits(phone.trim()), note.trim())
                    model.notice = L("pr.sent")
                    requestSlug = null
                } catch (e: ApiException) {
                    if (e.code == "phone_invalid") error = L.error(e.code) else { requestSlug = null; model.report(e) }
                } finally {
                    loading = false
                }
            }
        }) {
            Text(Config.cardLabel(wanted), style = MaterialTheme.typography.titleMedium.copy(textDirection = TextDirection.Ltr), color = Palette.Emerald)
            Text(L("pr.reqBody"), style = MaterialTheme.typography.bodyMedium, color = Palette.Muted)
            Field(phone, { phone = it; error = null }, L("pr.phone"), ltr = true, keyboard = KeyboardType.Phone, error = error)
            Field(note, { note = it.take(300) }, L("pr.note"), lines = 2)
        }
    }
}

@Composable
private fun RemoveButton(onClick: () -> Unit) {
    val L = LocalL10n.current
    IconButton(onClick = onClick, modifier = Modifier.padding(top = 8.dp)) { Icon(Icons.Rounded.DeleteOutline, L("ed.remove"), tint = Palette.Danger) }
}

@Composable
private fun AddRow(text: String, enabled: Boolean, onClick: () -> Unit) {
    val L = LocalL10n.current
    GhostButton(if (enabled) text else L("ed.max"), onClick, Modifier.fillMaxWidth(), if (enabled) Icons.Rounded.Add else null, color = Palette.Emerald, enabled = enabled)
}

@Composable
private fun ImageSlot(title: String, hint: String, path: String, round: Boolean, busy: Boolean, onPick: () -> Unit, onRemove: () -> Unit) {
    val L = LocalL10n.current
    val image = rememberRemoteImage(path)
    val shape = if (round) CircleShape else RoundedCornerShape(14.dp)
    Row(verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier.size(if (round) 72.dp else 96.dp, 72.dp).clip(shape).background(Palette.Field).border(1.dp, Palette.Line, shape).clickable(enabled = !busy, onClickLabel = L("ed.choose"), onClick = onPick),
            contentAlignment = Alignment.Center,
        ) {
            when {
                busy -> CircularProgressIndicator(Modifier.size(24.dp), strokeWidth = 2.5.dp, color = Palette.Emerald)
                image != null -> Image(image, title, Modifier.matchParentSize().padding(if (round) 0.dp else 8.dp), contentScale = if (round) ContentScale.Crop else ContentScale.Fit)
                else -> Icon(Icons.Rounded.AddPhotoAlternate, null, Modifier.size(26.dp), tint = Palette.Muted)
            }
        }
        Spacer(Modifier.width(14.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall, color = Palette.Ink)
            Text(if (busy) L("ed.uploading") else hint, style = MaterialTheme.typography.bodySmall, color = Palette.Muted)
            Row {
                TextButton(onClick = onPick, enabled = !busy) { Text(L(if (path.isEmpty()) "ed.choose" else "ed.change"), color = Palette.Emerald, style = MaterialTheme.typography.labelMedium) }
                if (path.isNotEmpty()) TextButton(onClick = onRemove, enabled = !busy) { Text(L("ed.remove"), color = Palette.Danger, style = MaterialTheme.typography.labelMedium) }
            }
        }
    }
}

/** ملاحظة الرابط المميز: السعر، زر الطلب، واقتراح متاح. */
@Composable
private fun PremiumBox(check: SlugCheck, onUse: (String) -> Unit, onRequest: () -> Unit) {
    val L = LocalL10n.current
    // لا سعر ولا طلب شراء داخل التطبيق (قواعد المتاجر): الرابط المميز يظهر محجوزًا فقط
    val blocked = true
    Column(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Palette.GoldSoft).border(1.dp, Palette.Gold.copy(alpha = 0.35f), RoundedCornerShape(16.dp)).padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Rounded.Lock, null, Modifier.size(18.dp), tint = Palette.Gold)
            Spacer(Modifier.width(8.dp))
            Text(L(if (check.reason == "slug_blocked") "pr.blocked" else "pr.reserved"), style = MaterialTheme.typography.titleSmall, color = Palette.Gold)
        }
        if (!blocked) {
            Text(
                if (check.price.isEmpty()) L("pr.onRequest") else L("pr.price") + ": " + check.price + " " + L("pr.sar"),
                style = MaterialTheme.typography.bodyMedium, color = Palette.Ink,
            )
            PrimaryButton(L("pr.request"), onRequest, Modifier.fillMaxWidth())
        }
        if (check.suggest.isNotEmpty()) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(L("pr.suggest"), style = MaterialTheme.typography.bodyMedium, color = Palette.Muted)
                Spacer(Modifier.width(6.dp))
                Text(check.suggest, Modifier.weight(1f), style = MaterialTheme.typography.bodyMedium.copy(textDirection = TextDirection.Ltr), color = Palette.Ink)
                TextButton(onClick = { onUse(check.suggest) }) { Text(L("pr.use"), color = Palette.Emerald, style = MaterialTheme.typography.labelLarge) }
            }
        }
    }
}
