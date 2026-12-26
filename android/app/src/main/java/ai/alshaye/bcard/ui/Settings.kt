package ai.alshaye.bcard.ui

import androidx.compose.material.icons.rounded.Info
import ai.alshaye.bcard.Actions
import ai.alshaye.bcard.ApiException
import ai.alshaye.bcard.Config
import ai.alshaye.bcard.LocalL10n
import ai.alshaye.bcard.LocalModel
import ai.alshaye.bcard.MyNames
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.Logout
import androidx.compose.material.icons.automirrored.rounded.OpenInNew
import androidx.compose.material.icons.rounded.DeleteForever
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Language
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.MailOutline
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.Star
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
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
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.launch

private enum class Sheet { Name, Password, Logout, Delete }

@Composable
fun SettingsTab() {
    val model = LocalModel.current
    val L = LocalL10n.current
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val user = model.user ?: return
    var sheet by remember { mutableStateOf<Sheet?>(null) }
    var names by remember { mutableStateOf<MyNames?>(null) }
    val version = remember { runCatching { context.packageManager.getPackageInfo(context.packageName, 0).versionName }.getOrNull() ?: "1.0" }


    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(horizontal = 16.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Text(L("tab.settings"), Modifier.padding(top = 18.dp), style = MaterialTheme.typography.headlineSmall, color = Palette.Ink)

        Section(L("set.account")) {
            SettingRow(Icons.Rounded.Person, L("set.name"), user.name, trailing = Icons.Rounded.Edit) { sheet = Sheet.Name }
            HorizontalDivider(color = Palette.Line)
            SettingRow(Icons.Rounded.MailOutline, L("auth.email"), user.email, ltr = true)
        }

        Section(L("set.language")) {
            Segmented(listOf("ar" to "العربية", "en" to "English"), model.lang, { model.changeLang(it) }, Modifier.fillMaxWidth())
        }

        val n = names
        if (n != null && (n.requests.isNotEmpty() || n.grants.isNotEmpty())) {
            Section(L("pr.mine")) {
                for ((slug, used) in n.grants) NameRow(slug, L(if (used) "pr.used" else "pr.granted"), Palette.Emerald)
                for (r in n.requests) {
                    NameRow(r.slug, L("pr.st." + if (r.status in setOf("new", "granted", "rejected")) r.status else "new"), if (r.status == "rejected") Palette.Danger else if (r.status == "granted") Palette.Emerald else Palette.Gold)
                }
            }
        }

        Section(L("set.security")) {
            SettingRow(Icons.Rounded.Lock, L("set.changePw"), null) { sheet = Sheet.Password }
            HorizontalDivider(color = Palette.Line)
            SettingRow(Icons.AutoMirrored.Rounded.Logout, L("set.logout"), null) { sheet = Sheet.Logout }
        }

        if (model.pushAvailable) {
            Section(L("set.notifications")) {
                Row(Modifier.fillMaxWidth().heightIn(min = 48.dp), verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(L("set.push"), style = MaterialTheme.typography.titleMedium, color = Palette.Ink)
                        Text(L("set.pushHint"), style = MaterialTheme.typography.bodySmall, color = Palette.Muted)
                    }
                    Spacer(Modifier.width(12.dp))
                    Switch(
                        checked = model.pushOn, onCheckedChange = { model.setPush(it) },
                        colors = SwitchDefaults.colors(checkedTrackColor = Palette.Emerald, checkedThumbColor = Color.White),
                    )
                }
            }
        }

        Section(L("set.about")) {
            SettingRow(Icons.Rounded.Language, L("set.website"), Config.HOST, ltr = true, trailing = Icons.AutoMirrored.Rounded.OpenInNew) {
                if (!Actions.open(context, Config.BASE)) model.fail(L("card.noApp"))
            }
            HorizontalDivider(color = Palette.Line)
            SettingRow(Icons.Rounded.Lock, L("set.privacy"), null, trailing = Icons.AutoMirrored.Rounded.OpenInNew) {
                if (!Actions.open(context, Config.BASE + "/privacy")) model.fail(L("card.noApp"))
            }
            HorizontalDivider(color = Palette.Line)
            SettingRow(Icons.Rounded.Info, L("set.terms"), null, trailing = Icons.AutoMirrored.Rounded.OpenInNew) {
                if (!Actions.open(context, Config.BASE + "/terms")) model.fail(L("card.noApp"))
            }
            HorizontalDivider(color = Palette.Line)
            SettingRow(Icons.Rounded.MailOutline, L("set.support"), null, trailing = Icons.AutoMirrored.Rounded.OpenInNew) {
                if (!Actions.open(context, Config.BASE + "/support")) model.fail(L("card.noApp"))
            }
            HorizontalDivider(color = Palette.Line)
            SettingRow(Icons.Rounded.Star, L("set.version"), version, ltr = true)
        }

        Section(L("set.danger")) {
            SettingRow(Icons.Rounded.DeleteForever, L("set.delete"), null, tint = Palette.Danger) { sheet = Sheet.Delete }
        }
        Spacer(Modifier.height(18.dp))
    }

    when (sheet) {
        Sheet.Name -> {
            var name by remember { mutableStateOf(user.name) }
            var error by remember { mutableStateOf<String?>(null) }
            var loading by remember { mutableStateOf(false) }
            FormDialog(L("set.editName"), L("c.save"), loading = loading, onDismiss = { sheet = null }, onConfirm = {
                val v = name.trim().replace(Regex("\\s+"), " ")
                if (v.length < 2) error = L.error("name_invalid") else {
                    loading = true
                    scope.launch {
                        try {
                            model.renameUser(v)
                            model.notice = L("set.nameSaved")
                            sheet = null
                        } catch (e: ApiException) {
                            if (e.code == "name_invalid") error = L.error(e.code) else { sheet = null; model.report(e) }
                        } finally {
                            loading = false
                        }
                    }
                }
            }) {
                Field(name, { name = it; error = null }, L("set.name"), error = error, ime = ImeAction.Done)
            }
        }

        Sheet.Password -> {
            var current by remember { mutableStateOf("") }
            var next by remember { mutableStateOf("") }
            var error by remember { mutableStateOf<Pair<String, String>?>(null) }
            var loading by remember { mutableStateOf(false) }
            FormDialog(L("set.changePw"), L("c.save"), loading = loading, onDismiss = { sheet = null }, onConfirm = {
                if (current.isEmpty()) error = "current" to "wrong_password"
                else if (next.length < 8) error = "next" to "password_short"
                else {
                    loading = true
                    scope.launch {
                        try {
                            model.api.changePassword(current, next)
                            model.notice = L("set.pwChanged")
                            sheet = null
                        } catch (e: ApiException) {
                            when (e.code) {
                                "wrong_password" -> error = "current" to e.code
                                "password_short" -> error = "next" to e.code
                                else -> { sheet = null; model.report(e) }
                            }
                        } finally {
                            loading = false
                        }
                    }
                }
            }) {
                Field(current, { current = it; error = null }, L("set.currentPw"), password = true, error = error?.takeIf { it.first == "current" }?.let { L.error(it.second) })
                Field(next, { next = it; error = null }, L("set.newPw"), password = true, ime = ImeAction.Done, hint = L("auth.passwordHint"), error = error?.takeIf { it.first == "next" }?.let { L.error(it.second) })
            }
        }

        Sheet.Logout -> ConfirmDialog(L("set.logoutAsk"), L("set.logoutBody"), L("set.logout"), icon = Icons.AutoMirrored.Rounded.Logout, onDismiss = { sheet = null }, onConfirm = {
            sheet = null
            scope.launch { model.logout() }
        })

        Sheet.Delete -> {
            var password by remember { mutableStateOf("") }
            var error by remember { mutableStateOf<String?>(null) }
            var loading by remember { mutableStateOf(false) }
            FormDialog(L("set.delete"), L("set.delete"), danger = true, loading = loading, confirmEnabled = password.isNotEmpty(), onDismiss = { sheet = null }, onConfirm = {
                loading = true
                scope.launch {
                    try {
                        model.deleteAccount(password)
                        model.notice = L("set.deleted")
                    } catch (e: ApiException) {
                        if (e.code == "wrong_password") error = L.error(e.code) else { sheet = null; model.report(e) }
                    } finally {
                        loading = false
                    }
                }
            }) {
                Text(L("set.deleteBody"), style = MaterialTheme.typography.bodyMedium, color = Palette.Muted)
                Field(password, { password = it; error = null }, L("auth.password"), password = true, error = error, ime = ImeAction.Done)
            }
        }

        null -> {}
    }
}

@Composable
private fun SettingRow(icon: ImageVector, title: String, value: String?, ltr: Boolean = false, tint: Color = Palette.Ink, trailing: ImageVector? = null, onClick: (() -> Unit)? = null) {
    Row(
        Modifier.fillMaxWidth().heightIn(min = 48.dp).clip(RoundedCornerShape(12.dp))
            .then(if (onClick != null) Modifier.clickable(role = Role.Button, onClick = onClick) else Modifier),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Box(Modifier.size(38.dp).clip(RoundedCornerShape(12.dp)).background(if (tint == Palette.Danger) Palette.DangerSoft else Palette.Mint), contentAlignment = Alignment.Center) {
            Icon(icon, null, Modifier.size(19.dp), tint = if (tint == Palette.Danger) Palette.Danger else Palette.Emerald)
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = if (value == null) MaterialTheme.typography.titleMedium else MaterialTheme.typography.bodySmall, color = if (value == null) tint else Palette.Muted)
            if (value != null) {
                Text(value, style = MaterialTheme.typography.bodyLarge.copy(textDirection = if (ltr) TextDirection.Ltr else TextDirection.Content), color = Palette.Ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
            }
        }
        if (trailing != null) Icon(trailing, null, Modifier.padding(horizontal = 6.dp).size(18.dp), tint = Palette.Muted)
    }
}

@Composable
private fun NameRow(slug: String, status: String, color: Color) {
    Row(Modifier.fillMaxWidth().heightIn(min = 40.dp), verticalAlignment = Alignment.CenterVertically) {
        Text("/$slug", Modifier.weight(1f), style = MaterialTheme.typography.bodyLarge.copy(textDirection = TextDirection.Ltr), textAlign = if (LocalLayoutDirection.current == LayoutDirection.Rtl) TextAlign.Right else TextAlign.Left, color = Palette.Ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(status, Modifier.clip(CircleShape).background(color.copy(alpha = 0.12f)).padding(horizontal = 12.dp, vertical = 4.dp), style = MaterialTheme.typography.labelMedium, color = color)
    }
}
