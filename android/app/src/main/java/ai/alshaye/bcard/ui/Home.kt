package ai.alshaye.bcard.ui

import ai.alshaye.bcard.Actions
import ai.alshaye.bcard.ApiException
import ai.alshaye.bcard.Card
import ai.alshaye.bcard.CardRules
import ai.alshaye.bcard.Config
import ai.alshaye.bcard.LocalL10n
import ai.alshaye.bcard.LocalModel
import ai.alshaye.bcard.Screen
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Badge
import androidx.compose.material.icons.rounded.BookmarkBorder
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.IosShare
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Translate
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch

/** الدخول وإنشاء الحساب في شاشة واحدة. */
@Composable
fun AuthScreen() {
    val model = LocalModel.current
    val L = LocalL10n.current
    val scope = rememberCoroutineScope()
    var signup by rememberSaveable { mutableStateOf(false) }
    var name by rememberSaveable { mutableStateOf("") }
    var email by rememberSaveable { mutableStateOf("") }
    var password by rememberSaveable { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<Pair<String, String>?>(null) } // الحقل ← رمز الخطأ

    fun submit() {
        if (loading) return
        val n = name.trim().replace(Regex("\\s+"), " ")
        val e = email.trim().lowercase()
        error = when {
            signup && n.length < 2 -> "name" to "name_invalid"
            !Regex("^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$").matches(e) -> "email" to "email_invalid"
            signup && password.length < 8 -> "password" to "password_short"
            password.isEmpty() -> "password" to "bad_credentials"
            else -> null
        }
        if (error != null) return
        loading = true
        scope.launch {
            try {
                if (signup) model.signup(n, e, password) else model.login(e, password)
            } catch (ex: ApiException) {
                val field = when (ex.code) {
                    "name_invalid" -> "name"
                    "email_invalid", "email_taken" -> "email"
                    "password_short", "bad_credentials" -> "password"
                    else -> null
                }
                if (field != null) error = field to ex.code else model.report(ex)
            } finally {
                loading = false
            }
        }
    }

    Column(
        Modifier.fillMaxSize().background(Palette.Paper).statusBarsPadding().navigationBarsPadding().imePadding()
            .verticalScroll(rememberScrollState()).padding(horizontal = 22.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Row(Modifier.fillMaxWidth().padding(top = 10.dp), horizontalArrangement = Arrangement.End) {
            Pill(if (L.isArabic) "English" else "العربية", false, { model.changeLang(if (L.isArabic) "en" else "ar") }, icon = Icons.Rounded.Translate)
        }
        Spacer(Modifier.height(26.dp))
        BrandMark(76.dp, Modifier.shadow(14.dp, RoundedCornerShape(22.dp), spotColor = Palette.Emerald))
        Spacer(Modifier.height(16.dp))
        Text("bcard", style = MaterialTheme.typography.displaySmall, color = Palette.Ink)
        Text(L("app.tagline"), style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Medium), color = Palette.Emerald)
        Spacer(Modifier.height(6.dp))
        Text(L("app.sub"), style = MaterialTheme.typography.bodyMedium, color = Palette.Muted, textAlign = TextAlign.Center)
        Spacer(Modifier.height(26.dp))

        Section(null) {
            Segmented(listOf(false to L("auth.login"), true to L("auth.signup")), signup, { signup = it; error = null }, Modifier.fillMaxWidth())
            Text(L(if (signup) "auth.signupTitle" else "auth.loginTitle"), style = MaterialTheme.typography.titleLarge, color = Palette.Ink)
            if (signup) {
                Field(name, { name = it; error = null }, L("auth.name"), error = error?.takeIf { it.first == "name" }?.let { L.error(it.second) })
            }
            Field(email, { email = it; error = null }, L("auth.email"), keyboard = KeyboardType.Email, ltr = true, error = error?.takeIf { it.first == "email" }?.let { L.error(it.second) })
            Field(
                password, { password = it; error = null }, L("auth.password"), password = true, ime = ImeAction.Done,
                hint = if (signup) L("auth.passwordHint") else null, onDone = ::submit,
                error = error?.takeIf { it.first == "password" }?.let { L.error(it.second) },
            )
            PrimaryButton(L(if (signup) "auth.signup" else "auth.login"), ::submit, Modifier.fillMaxWidth(), loading = loading)
        }
        Spacer(Modifier.height(14.dp))
        Text(
            L(if (signup) "auth.toLogin" else "auth.toSignup"),
            Modifier.clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button) { signup = !signup; error = null }.padding(horizontal = 14.dp, vertical = 12.dp),
            style = MaterialTheme.typography.labelLarge, color = Palette.Emerald,
        )
        Text(L("auth.terms") + " " + Config.HOST, Modifier.padding(top = 6.dp), style = MaterialTheme.typography.bodySmall, color = Palette.Muted, textAlign = TextAlign.Center)
        val linkContext = androidx.compose.ui.platform.LocalContext.current
        Text(L("auth.agree"), Modifier.padding(top = 8.dp), style = MaterialTheme.typography.bodySmall, color = Palette.Muted, textAlign = TextAlign.Center)
        Row(Modifier.padding(bottom = 24.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(L("set.terms"), Modifier.clip(RoundedCornerShape(8.dp)).clickable(role = Role.Button) { Actions.open(linkContext, Config.BASE + "/terms") }.padding(horizontal = 6.dp, vertical = 10.dp), style = MaterialTheme.typography.labelMedium, color = Palette.Emerald)
            Text(L("auth.and"), style = MaterialTheme.typography.bodySmall, color = Palette.Muted)
            Text(L("set.privacy"), Modifier.clip(RoundedCornerShape(8.dp)).clickable(role = Role.Button) { Actions.open(linkContext, Config.BASE + "/privacy") }.padding(horizontal = 6.dp, vertical = 10.dp), style = MaterialTheme.typography.labelMedium, color = Palette.Emerald)
        }
    }
}

/** الرئيسية: تبويب البطاقات وتبويب الإعدادات. */
@Composable
fun HomeScreen() {
    val L = LocalL10n.current
    var tab by rememberSaveable { mutableStateOf(0) }
    Column(Modifier.fillMaxSize().background(Palette.Paper)) {
        Box(Modifier.weight(1f).fillMaxWidth().statusBarsPadding()) {
            if (tab == 0) CardsTab() else SettingsTab()
        }
        HorizontalDivider(color = Palette.Line)
        Row(
            Modifier.fillMaxWidth().background(Palette.Surface).navigationBarsPadding().padding(horizontal = 12.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            TabItem(L("tab.cards"), Icons.Rounded.Badge, tab == 0, Modifier.weight(1f)) { tab = 0 }
            TabItem(L("tab.settings"), Icons.Rounded.Settings, tab == 1, Modifier.weight(1f)) { tab = 1 }
        }
    }
}

@Composable
private fun TabItem(label: String, icon: ImageVector, selected: Boolean, modifier: Modifier, onClick: () -> Unit) {
    val color = if (selected) Palette.Emerald else Palette.Muted
    Column(
        modifier.heightIn(min = 54.dp).clip(RoundedCornerShape(14.dp)).clickable(role = Role.Tab, onClick = onClick).padding(vertical = 5.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center,
    ) {
        Box(Modifier.clip(CircleShape).background(if (selected) Palette.Mint else Color.Transparent).padding(horizontal = 18.dp, vertical = 3.dp)) {
            Icon(icon, null, Modifier.size(22.dp), tint = color)
        }
        Text(label, color = color, style = MaterialTheme.typography.labelSmall.copy(fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium), maxLines = 1)
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CardsTab() {
    val model = LocalModel.current
    val L = LocalL10n.current
    val scope = rememberCoroutineScope()
    var creating by remember { mutableStateOf(false) }
    var qrFor by remember { mutableStateOf<Card?>(null) }

    fun create() {
        if (creating) return
        if (model.cards.size >= CardRules.MAX_CARDS) {
            model.fail(L.error("card_limit"))
            return
        }
        creating = true
        scope.launch {
            try {
                val card = model.createCard()
                model.stack.add(Screen.Edit(card.id))
            } catch (e: ApiException) {
                model.report(e)
            } finally {
                creating = false
            }
        }
    }

    PullToRefreshBox(isRefreshing = model.refreshing, onRefresh = { model.refresh() }, modifier = Modifier.fillMaxSize()) {
        LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 16.dp, end = 16.dp, top = 14.dp, bottom = 24.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            item(key = "head") {
                Row(Modifier.fillMaxWidth().padding(bottom = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                    BrandMark(42.dp)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(L("home.hello") + (model.user?.name?.let { " " + it.substringBefore(' ') } ?: ""), style = MaterialTheme.typography.bodyMedium, color = Palette.Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        Text(L("tab.cards"), style = MaterialTheme.typography.headlineSmall, color = Palette.Ink)
                    }
                    PrimaryButton(L("home.new"), ::create, icon = Icons.Rounded.Add, loading = creating)
                }
            }
            if (model.cards.isEmpty()) {
                item(key = "empty") {
                    Section(null, Modifier.padding(top = 30.dp)) {
                        Column(Modifier.fillMaxWidth().padding(vertical = 18.dp), horizontalAlignment = Alignment.CenterHorizontally) {
                            Box(Modifier.size(64.dp).clip(CircleShape).background(Palette.Mint), contentAlignment = Alignment.Center) {
                                Icon(Icons.Rounded.Badge, null, Modifier.size(30.dp), tint = Palette.Emerald)
                            }
                            Spacer(Modifier.height(12.dp))
                            Text(L("home.empty"), style = MaterialTheme.typography.titleLarge, color = Palette.Ink)
                            Text(L("home.emptyBody"), Modifier.padding(top = 4.dp, bottom = 16.dp), style = MaterialTheme.typography.bodyMedium, color = Palette.Muted, textAlign = TextAlign.Center)
                            PrimaryButton(L("home.new"), ::create, icon = Icons.Rounded.Add, loading = creating)
                        }
                    }
                }
            }
            items(model.cards, key = { it.id }) { card -> CardTile(card) { qrFor = card } }
        }
    }
    qrFor?.let { c -> QrDialog(c.slug, model.lang) { qrFor = null } }
}

@Composable
private fun CardTile(card: Card, onQr: () -> Unit) {
    val model = LocalModel.current
    val L = LocalL10n.current
    val context = LocalContext.current
    val data = card.data
    val lang = model.lang
    val name = data.name.tr(lang)
    val sub = listOf(data.title.tr(lang), data.company.tr(lang)).filter { it.isNotEmpty() }.joinToString(" · ")
    Column(
        Modifier.fillMaxWidth().shadow(6.dp, RoundedCornerShape(24.dp), spotColor = Color(0x26101623)).clip(RoundedCornerShape(24.dp)).background(Palette.Surface)
            .clickable { model.stack.add(Screen.View(card.id)) },
    ) {
        Box(Modifier.fillMaxWidth()) {
            Box(Modifier.fillMaxWidth().height(68.dp).background(themeBrush(data.theme))) {
                Box(Modifier.align(Alignment.TopEnd).offset(x = 30.dp, y = (-50).dp).size(130.dp).clip(CircleShape).background(Color.White.copy(alpha = 0.1f)))
            }
            Avatar(data, lang, 72.dp, Modifier.align(Alignment.TopStart).offset(x = 16.dp, y = 28.dp), ring = 3.dp)
            Spacer(Modifier.height(104.dp))
        }
        Column(Modifier.fillMaxWidth().padding(start = 16.dp, end = 16.dp, top = 6.dp, bottom = 14.dp)) {
            Text(name.ifEmpty { L("home.untitled") }, style = MaterialTheme.typography.titleLarge, color = if (name.isEmpty()) Palette.Muted else Palette.Ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            if (sub.isNotEmpty()) Text(sub, style = MaterialTheme.typography.bodyMedium, color = Palette.Muted, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.height(10.dp))
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(
                    Config.cardLabel(card.slug), Modifier.weight(1f),
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium, textDirection = TextDirection.Ltr),
                    textAlign = if (LocalLayoutDirection.current == LayoutDirection.Rtl) TextAlign.Right else TextAlign.Start,
                    color = Palette.Emerald, maxLines = 1, overflow = TextOverflow.Ellipsis,
                )
                Stat(Icons.Rounded.Visibility, card.views, L("home.views"))
                Spacer(Modifier.width(12.dp))
                Stat(Icons.Rounded.BookmarkBorder, card.saves, L("home.saves"))
            }
            Spacer(Modifier.height(12.dp))
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PrimaryButton(L("home.share"), { if (!Actions.shareText(context, Config.cardUrl(card.slug))) model.fail(L("card.noApp")) }, Modifier.weight(1f), Icons.Rounded.IosShare, brush = themeBrush(data.theme))
                GhostButton(L("home.edit"), { model.stack.add(Screen.Edit(card.id)) }, Modifier.weight(1f), Icons.Rounded.Edit)
                Box(
                    Modifier.size(52.dp).clip(RoundedCornerShape(16.dp)).background(Palette.Surface).border(1.dp, Palette.Line, RoundedCornerShape(16.dp))
                        .clickable(role = Role.Button, onClickLabel = L("card.qr"), onClick = onQr),
                    contentAlignment = Alignment.Center,
                ) { Icon(Icons.Rounded.QrCode2, L("card.qr"), Modifier.size(22.dp), tint = Palette.Ink) }
            }
        }
    }
}

@Composable
private fun Stat(icon: ImageVector, value: Int, label: String) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Icon(icon, label, Modifier.size(15.dp), tint = Palette.Muted)
        Spacer(Modifier.width(4.dp))
        Text(value.toString(), style = MaterialTheme.typography.labelMedium, color = Palette.Muted)
    }
}
