package ai.alshaye.bcard.ui

import ai.alshaye.bcard.Actions
import ai.alshaye.bcard.ApiException
import ai.alshaye.bcard.CardData
import ai.alshaye.bcard.CardImage
import ai.alshaye.bcard.CardRules
import ai.alshaye.bcard.Config
import ai.alshaye.bcard.L10n
import ai.alshaye.bcard.LocalL10n
import ai.alshaye.bcard.LocalModel
import ai.alshaye.bcard.Qr
import ai.alshaye.bcard.Screen
import ai.alshaye.bcard.rememberRemoteImage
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.Business
import androidx.compose.material.icons.rounded.Call
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Image
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.Link
import androidx.compose.material.icons.rounded.MailOutline
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.PersonAddAlt1
import androidx.compose.material.icons.rounded.Place
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Translate
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import kotlinx.coroutines.launch

/** ما يفعله المستخدم من داخل البطاقة. null في المعاينة: الأزرار لا تظهر. */
class CardActions(
    val saveContact: (lang: String) -> Unit,
    val shareCard: (lang: String) -> Unit,
    val shareLink: () -> Unit,
    val showQr: () -> Unit,
    val busy: String?,
)

/**
 * البطاقة نفسها كما تظهر في الموقع: رأس ملوّن، صورة، اسم، أزرار سريعة، قائمة بيانات، حسابات.
 * تُعرض بلغة البطاقة واتجاهها، لا بلغة التطبيق.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun CardContent(data: CardData, lang: String, onLang: ((String) -> Unit)?, actions: CardActions?, modifier: Modifier = Modifier) {
    val context = LocalContext.current
    val model = LocalModel.current
    val T = remember(lang) { L10n(lang) }
    val (c1, _) = themeColors(data.theme)
    val brush = themeBrush(data.theme)
    val name = data.name.tr(lang)
    val title = data.title.tr(lang)
    val org = listOf(data.company.tr(lang), data.dept.tr(lang)).filter { it.isNotEmpty() }.joinToString(" · ")
    val bio = data.bio.tr(lang)
    val address = data.address.tr(lang)
    val logo = rememberRemoteImage(data.logo)
    fun run(ok: Boolean) {
        if (!ok) model.fail(model.l10n("card.noApp"))
    }

    CompositionLocalProvider(LocalLayoutDirection provides if (lang == "ar") LayoutDirection.Rtl else LayoutDirection.Ltr) {
        Column(
            modifier
                .fillMaxWidth()
                .shadow(10.dp, RoundedCornerShape(28.dp), spotColor = Color(0x33101623))
                .clip(RoundedCornerShape(28.dp))
                .background(Palette.Surface),
        ) {
            Box(Modifier.fillMaxWidth()) {
                Box(Modifier.fillMaxWidth().height(132.dp).background(brush)) {
                    Box(Modifier.align(Alignment.TopEnd).offset(x = 40.dp, y = (-60).dp).size(190.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.1f)))
                    Row(Modifier.fillMaxWidth().padding(14.dp), verticalAlignment = Alignment.Top) {
                        Row(Modifier.weight(1f), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (onLang != null && data.bilingual) {
                                HeadChip(if (lang == "ar") "English" else "العربية", Icons.Rounded.Translate) { onLang(if (lang == "ar") "en" else "ar") }
                            }
                            if (actions != null) HeadChip(null, Icons.Rounded.QrCode2, T("card.qr"), actions.showQr)
                        }
                        if (logo != null) {
                            Box(Modifier.clip(RoundedCornerShape(12.dp)).background(Color.White).padding(horizontal = 10.dp, vertical = 7.dp)) {
                                Image(logo, data.company.tr(lang), Modifier.heightIn(max = 34.dp).widthIn(max = 96.dp), contentScale = ContentScale.Fit)
                            }
                        }
                    }
                }
                Avatar(data, lang, 108.dp, Modifier.align(Alignment.TopCenter).offset(y = 74.dp))
                Spacer(Modifier.height(186.dp))
            }

            Column(Modifier.fillMaxWidth().padding(horizontal = 20.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    name.ifEmpty { T("card.yourName") },
                    style = MaterialTheme.typography.headlineMedium,
                    color = if (name.isEmpty()) Palette.Muted.copy(alpha = 0.6f) else Palette.Ink,
                    textAlign = TextAlign.Center,
                )
                if (title.isNotEmpty()) {
                    Text(title, Modifier.padding(top = 2.dp), style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Medium), color = c1, textAlign = TextAlign.Center)
                }
                if (org.isNotEmpty()) {
                    Row(Modifier.padding(top = 6.dp), verticalAlignment = Alignment.CenterVertically) {
                        Icon(Icons.Rounded.Business, null, Modifier.size(15.dp), tint = Palette.Muted)
                        Spacer(Modifier.width(6.dp))
                        Text(org, style = MaterialTheme.typography.bodyMedium, color = Palette.Muted, textAlign = TextAlign.Center)
                    }
                }
                if (bio.isNotEmpty()) {
                    Text(bio, Modifier.padding(top = 14.dp), style = MaterialTheme.typography.bodyLarge, color = Palette.Ink.copy(alpha = 0.82f), textAlign = TextAlign.Center)
                }
            }

            // أزرار سريعة: أول رقم، أول رقم واتساب، أول بريد، أول رابط
            val firstPhone = data.phones.firstOrNull()
            val waPhone = data.phones.firstOrNull { it.wa }
            val firstEmail = data.emails.firstOrNull()
            val firstLink = data.links.map { CardRules.normUrl(it.v) }.firstOrNull { it.isNotEmpty() }
            if (firstPhone != null || waPhone != null || firstEmail != null || firstLink != null) {
                Row(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 18.dp), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    if (firstPhone != null) Quick(T("card.call"), Icons.Rounded.Call, c1, Modifier.weight(1f)) { run(Actions.dial(context, firstPhone.v)) }
                    if (waPhone != null) Quick(T("card.whatsapp"), brandIcon("whatsapp")!!, c1, Modifier.weight(1f)) { run(Actions.open(context, CardRules.waUrl(waPhone.v))) }
                    if (firstEmail != null) Quick(T("card.email"), Icons.Rounded.MailOutline, c1, Modifier.weight(1f)) { run(Actions.mail(context, firstEmail.v)) }
                    if (firstLink != null) Quick(T("card.website"), Icons.Rounded.Language, c1, Modifier.weight(1f)) { run(Actions.open(context, firstLink)) }
                }
            }

            Column(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                for (p in data.phones) {
                    InfoRow(Icons.Rounded.Call, p.v, T("t." + p.type), c1, ltr = true, onClick = { run(Actions.dial(context, p.v)) }) {
                        if (p.wa) {
                            IconButton(onClick = { run(Actions.open(context, CardRules.waUrl(p.v))) }) {
                                Icon(brandIcon("whatsapp")!!, T("card.whatsapp"), Modifier.size(22.dp), tint = Palette.WhatsApp)
                            }
                        }
                    }
                }
                for (e in data.emails) {
                    InfoRow(Icons.Rounded.MailOutline, e.v, T("card.email") + " · " + T("t." + e.type), c1, ltr = true, onClick = { run(Actions.mail(context, e.v)) })
                }
                for (l in data.links) {
                    val u = CardRules.normUrl(l.v)
                    if (u.isNotEmpty()) InfoRow(Icons.Rounded.Language, CardRules.prettyUrl(u), l.label.ifEmpty { T("card.website") }, c1, ltr = true, onClick = { run(Actions.open(context, u)) })
                }
                if (address.isNotEmpty() || data.map.isNotEmpty()) {
                    val mapUrl = CardRules.normUrl(data.map).ifEmpty { "https://www.google.com/maps/search/?api=1&query=" + java.net.URLEncoder.encode(address, "UTF-8") }
                    InfoRow(Icons.Rounded.Place, address.ifEmpty { CardRules.prettyUrl(mapUrl) }, T("card.address"), c1, ltr = address.isEmpty(), onClick = { run(Actions.open(context, mapUrl)) })
                }
            }

            val socials = CardRules.SOCIALS.keys.mapNotNull { k -> CardRules.socialUrl(k, data.socials[k] ?: "").takeIf { it.isNotEmpty() }?.let { k to it } }
            if (socials.isNotEmpty()) {
                FlowRow(
                    Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 18.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    for ((k, url) in socials) {
                        Box(
                            Modifier.size(46.dp).clip(CircleShape).background(c1.copy(alpha = 0.09f))
                                .clickable(role = Role.Button, onClickLabel = CardRules.SOCIALS.getValue(k).first) { run(Actions.open(context, url)) },
                            contentAlignment = Alignment.Center,
                        ) {
                            Icon(brandIcon(k)!!, CardRules.SOCIALS.getValue(k).first, Modifier.size(20.dp), tint = c1)
                        }
                    }
                }
            }

            if (actions != null) {
                Column(Modifier.fillMaxWidth().padding(start = 20.dp, end = 20.dp, top = 22.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    val other = if (lang == "ar") "en" else "ar"
                    PrimaryButton(T("card.save"), { actions.saveContact(lang) }, Modifier.fillMaxWidth(), Icons.Rounded.PersonAddAlt1, loading = actions.busy == "save-$lang", brush = brush)
                    if (data.bilingual) {
                        // هذا الزر مكتوب بلغته هو، كما في الموقع
                        GhostButton(L10n(other)("card.save" + if (other == "ar") "Ar" else "En"), { actions.saveContact(other) }, Modifier.fillMaxWidth(), Icons.Rounded.PersonAddAlt1, loading = actions.busy == "save-$other")
                    }
                    GhostButton(T("card.shareCard"), { actions.shareCard(lang) }, Modifier.fillMaxWidth(), Icons.Rounded.Image, loading = actions.busy == "image")
                    GhostButton(T("card.shareLink"), actions.shareLink, Modifier.fillMaxWidth(), Icons.Rounded.Link)
                }
            }
            Spacer(Modifier.height(22.dp))
        }
    }
}

@Composable
private fun HeadChip(text: String?, icon: ImageVector, label: String? = null, onClick: () -> Unit) {
    Row(
        Modifier.heightIn(min = 38.dp).widthIn(min = 38.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.2f))
            .clickable(role = Role.Button, onClickLabel = label ?: text, onClick = onClick).padding(horizontal = if (text == null) 9.dp else 13.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.Center,
    ) {
        Icon(icon, label, Modifier.size(if (text == null) 20.dp else 16.dp), tint = Color.White)
        if (text != null) {
            Spacer(Modifier.width(6.dp))
            Text(text, color = Color.White, style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold))
        }
    }
}

@Composable
private fun Quick(label: String, icon: ImageVector, color: Color, modifier: Modifier, onClick: () -> Unit) {
    Column(
        modifier.clip(RoundedCornerShape(16.dp)).background(color.copy(alpha = 0.08f)).clickable(role = Role.Button, onClick = onClick).padding(vertical = 12.dp, horizontal = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Icon(icon, null, Modifier.size(22.dp), tint = color)
        Spacer(Modifier.height(5.dp))
        Text(label, color = color, style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold), maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
private fun InfoRow(icon: ImageVector, value: String, label: String, color: Color, ltr: Boolean, onClick: () -> Unit, trailing: @Composable () -> Unit = {}) {
    Row(
        Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).border(1.dp, Palette.Line, RoundedCornerShape(16.dp))
            .clickable(onClick = onClick).padding(start = 12.dp, end = 4.dp).heightIn(min = 60.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(38.dp).clip(RoundedCornerShape(12.dp)).background(color.copy(alpha = 0.09f)), contentAlignment = Alignment.Center) {
            Icon(icon, null, Modifier.size(19.dp), tint = color)
        }
        Column(Modifier.weight(1f).padding(horizontal = 12.dp, vertical = 8.dp)) {
            Text(
                value,
                Modifier.fillMaxWidth(),
                style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.Medium, textDirection = if (ltr) TextDirection.Ltr else TextDirection.Content),
                // القيمة اللاتينية تُحاذى إلى بداية السطر في البطاقة العربية أيضًا
                textAlign = if (ltr && LocalLayoutDirection.current == LayoutDirection.Rtl) TextAlign.Right else TextAlign.Start,
                color = Palette.Ink, maxLines = 2, overflow = TextOverflow.Ellipsis,
            )
            Text(label, style = MaterialTheme.typography.bodySmall, color = Palette.Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        trailing()
    }
}

/** شاشة عرض بطاقة محفوظة، مع المشاركة والحفظ ورمز QR. */
@Composable
fun CardViewScreen(cardId: String) {
    val model = LocalModel.current
    val L = LocalL10n.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val card = model.card(cardId) ?: return
    val data = card.data
    var lang by remember(cardId) { mutableStateOf(if (data.hasLang(data.defLang) || !data.hasLang(if (data.defLang == "ar") "en" else "ar")) data.defLang else if (data.defLang == "ar") "en" else "ar") }
    var busy by remember { mutableStateOf<String?>(null) }
    var qr by remember { mutableStateOf(false) }
    var menu by remember { mutableStateOf(false) }
    var confirmDelete by remember { mutableStateOf(false) }
    val url = Config.cardUrl(card.slug)

    fun task(key: String, block: suspend () -> Boolean) {
        if (busy != null) return
        busy = key
        scope.launch {
            try {
                if (!block()) model.fail(L("card.noApp"))
            } catch (e: ApiException) {
                model.report(e)
            } finally {
                busy = null
            }
        }
    }

    val actions = CardActions(
        saveContact = { l -> task("save-$l") { Actions.openVcard(context, data.name.tr(l), model.api.vcard(card.slug, l)) } },
        shareCard = { l -> task("image") { Actions.shareImage(context, data.name.tr(l), CardImage.png(context, model.api, data, l, card.slug), CardRules.cardText(data, l, url)) } },
        shareLink = { if (!Actions.shareText(context, url)) model.fail(L("card.noApp")) },
        showQr = { qr = true },
        busy = busy,
    )

    Column(Modifier.fillMaxSize().background(Palette.Paper).statusBarsPadding()) {
        TopBar(data.name.tr(lang).ifEmpty { L("home.untitled") }, Icons.AutoMirrored.Rounded.ArrowBack, L("c.back"), { model.stack.remove(Screen.View(cardId)) }) {
            IconButton(onClick = { model.stack.add(Screen.Edit(cardId)) }) { Icon(Icons.Rounded.Edit, L("home.edit"), tint = Palette.Ink) }
            Box {
                IconButton(onClick = { menu = true }) { Icon(Icons.Rounded.MoreVert, L("c.more"), tint = Palette.Ink) }
                DropdownMenu(menu, { menu = false }, containerColor = Palette.Surface) {
                    DropdownMenuItem({ Text(L("card.copyLink")) }, { menu = false; Actions.copy(context, url); model.notice = L("c.copied") }, leadingIcon = { Icon(Icons.Rounded.ContentCopy, null) })
                    if (Actions.canSaveToGallery) {
                        DropdownMenuItem({ Text(L("card.saveImage")) }, {
                            menu = false
                            task("gallery") {
                                val ok = Actions.saveToGallery(context, data.name.tr(lang), CardImage.png(context, model.api, data, lang, card.slug))
                                if (ok) model.notice = L("card.imageSaved") else model.fail(L("card.imageFailed"))
                                true
                            }
                        }, leadingIcon = { Icon(Icons.Rounded.Image, null) })
                    }
                    DropdownMenuItem({ Text(L("card.openWeb")) }, { menu = false; if (!Actions.open(context, url)) model.fail(L("card.noApp")) }, leadingIcon = { Icon(Icons.AutoMirrored.Rounded.OpenInNew, null) })
                    DropdownMenuItem({ Text(L("card.delete"), color = Palette.Danger) }, { menu = false; confirmDelete = true }, leadingIcon = { Icon(Icons.Rounded.DeleteOutline, null, tint = Palette.Danger) })
                }
            }
        }
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp).navigationBarsPadding()) {
            Spacer(Modifier.height(6.dp))
            LinkStrip(card.slug)
            Spacer(Modifier.height(14.dp))
            CardContent(data, lang, { lang = it }, actions)
            Spacer(Modifier.height(28.dp))
        }
    }

    if (qr) QrDialog(card.slug, lang) { qr = false }
    if (confirmDelete) {
        ConfirmDialog(L("card.deleteAsk"), L("card.deleteBody"), L("c.delete"), danger = true, onDismiss = { confirmDelete = false }, onConfirm = {
            confirmDelete = false
            task("delete") {
                model.deleteCard(cardId)
                model.notice = L("card.deleted")
                true
            }
        })
    }
}

/** شريط رابط البطاقة مع زر النسخ. */
@Composable
fun LinkStrip(slug: String, modifier: Modifier = Modifier) {
    val model = LocalModel.current
    val L = LocalL10n.current
    val context = LocalContext.current
    Row(
        modifier.fillMaxWidth().clip(RoundedCornerShape(14.dp)).background(Palette.Surface).border(1.dp, Palette.Line, RoundedCornerShape(14.dp))
            .clickable(onClickLabel = L("card.copyLink")) { Actions.copy(context, Config.cardUrl(slug)); model.notice = L("c.copied") }
            .padding(horizontal = 14.dp, vertical = 11.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Rounded.Link, null, Modifier.size(18.dp), tint = Palette.Emerald)
        Spacer(Modifier.width(10.dp))
        Text(
            Config.cardLabel(slug), Modifier.weight(1f),
            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium, textDirection = TextDirection.Ltr, fontSize = 15.sp),
            textAlign = if (LocalLayoutDirection.current == LayoutDirection.Rtl) TextAlign.Right else TextAlign.Start,
            color = Palette.Ink, maxLines = 1, overflow = TextOverflow.Ellipsis,
        )
        Spacer(Modifier.width(10.dp))
        Icon(Icons.Rounded.ContentCopy, L("card.copyLink"), Modifier.size(18.dp), tint = Palette.Muted)
    }
}

@Composable
fun QrDialog(slug: String, lang: String, onDismiss: () -> Unit) {
    val model = LocalModel.current
    val L = LocalL10n.current
    val context = LocalContext.current
    val url = Config.cardUrl(slug)
    val bitmap = remember(slug) { Qr.bitmap(url, 720).asImageBitmap() }
    Dialog(onDismissRequest = onDismiss) {
        Column(
            Modifier.clip(RoundedCornerShape(28.dp)).background(Palette.Surface).padding(22.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(L10n(lang)("card.qrCaption"), style = MaterialTheme.typography.titleMedium, color = Palette.Ink, textAlign = TextAlign.Center)
            Spacer(Modifier.height(16.dp))
            Image(bitmap, L("card.qr"), Modifier.size(232.dp).clip(RoundedCornerShape(12.dp)).background(Color.White).padding(8.dp), filterQuality = FilterQuality.None)
            Spacer(Modifier.height(12.dp))
            Text(Config.cardLabel(slug), style = MaterialTheme.typography.bodyMedium.copy(textDirection = TextDirection.Ltr), color = Palette.Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(18.dp))
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                GhostButton(L("c.copy"), { Actions.copy(context, url); model.notice = L("c.copied"); onDismiss() }, Modifier.weight(1f), Icons.Rounded.ContentCopy)
                PrimaryButton(L("c.close"), onDismiss, Modifier.weight(1f))
            }
        }
    }
}
