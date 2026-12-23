package ai.alshaye.bcard.ui

import ai.alshaye.bcard.CardData
import ai.alshaye.bcard.CardRules
import ai.alshaye.bcard.LocalL10n
import ai.alshaye.bcard.rememberRemoteImage
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

/** الزر الرئيسي: تدرّج العلامة أو تدرّج تمرّره. */
@Composable
fun PrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    loading: Boolean = false,
    enabled: Boolean = true,
    brush: Brush = Palette.Brand,
) {
    val active = enabled && !loading
    Row(
        modifier
            .heightIn(min = 52.dp)
            .alpha(if (enabled) 1f else 0.5f)
            .clip(RoundedCornerShape(16.dp))
            .background(brush)
            .clickable(enabled = active, role = Role.Button, onClick = onClick)
            .padding(horizontal = 20.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (loading) {
            CircularProgressIndicator(Modifier.size(22.dp), color = Color.White, strokeWidth = 2.5.dp)
        } else {
            if (icon != null) {
                Icon(icon, null, Modifier.size(20.dp), tint = Color.White)
                Spacer(Modifier.width(10.dp))
            }
            Text(text, color = Color.White, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** زر ثانوي بإطار. */
@Composable
fun GhostButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    icon: ImageVector? = null,
    color: Color = Palette.Ink,
    loading: Boolean = false,
    enabled: Boolean = true,
) {
    Row(
        modifier
            .heightIn(min = 52.dp)
            .alpha(if (enabled) 1f else 0.5f)
            .clip(RoundedCornerShape(16.dp))
            .background(Palette.Surface)
            .border(1.dp, Palette.Line, RoundedCornerShape(16.dp))
            .clickable(enabled = enabled && !loading, role = Role.Button, onClick = onClick)
            .padding(horizontal = 16.dp, vertical = 12.dp),
        horizontalArrangement = Arrangement.Center,
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (loading) {
            CircularProgressIndicator(Modifier.size(20.dp), color = color, strokeWidth = 2.5.dp)
        } else {
            if (icon != null) {
                Icon(icon, null, Modifier.size(19.dp), tint = color)
                Spacer(Modifier.width(9.dp))
            }
            Text(text, color = color, style = MaterialTheme.typography.labelLarge, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
    }
}

/** حقل إدخال موحّد. ltr للقيم اللاتينية دائمًا (بريد، هاتف، رابط). */
@Composable
fun Field(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    error: String? = null,
    hint: String? = null,
    keyboard: KeyboardType = KeyboardType.Text,
    ime: ImeAction = ImeAction.Next,
    ltr: Boolean = false,
    password: Boolean = false,
    lines: Int = 1,
    prefix: String? = null,
    enabled: Boolean = true,
    onDone: (() -> Unit)? = null,
) {
    val L = LocalL10n.current
    var shown by remember { mutableStateOf(false) }
    val base = MaterialTheme.typography.bodyLarge
    OutlinedTextField(
        value = value,
        onValueChange = onValueChange,
        modifier = modifier.fillMaxWidth(),
        enabled = enabled,
        label = { Text(label, maxLines = 1, overflow = TextOverflow.Ellipsis) },
        isError = error != null,
        supportingText = (error ?: hint)?.let { msg -> { Text(msg) } },
        singleLine = lines == 1,
        minLines = lines,
        maxLines = if (lines == 1) 1 else lines + 3,
        textStyle = if (ltr || password) base.copy(textDirection = TextDirection.Ltr, textAlign = TextAlign.Left) else base.copy(textDirection = TextDirection.Content),
        prefix = prefix?.let { p -> { Text(p, color = Palette.Muted, style = base.copy(textDirection = TextDirection.Ltr)) } },
        visualTransformation = if (password && !shown) PasswordVisualTransformation() else VisualTransformation.None,
        trailingIcon = if (password) {
            {
                IconButton(onClick = { shown = !shown }) {
                    Icon(if (shown) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility, L(if (shown) "auth.hide" else "auth.show"), tint = Palette.Muted)
                }
            }
        } else null,
        keyboardOptions = KeyboardOptions(keyboardType = if (password) KeyboardType.Password else keyboard, imeAction = if (lines == 1) ime else ImeAction.Default),
        keyboardActions = KeyboardActions(onDone = onDone?.let { done -> { done() } }),
        shape = RoundedCornerShape(14.dp),
        colors = OutlinedTextFieldDefaults.colors(
            focusedContainerColor = Palette.Surface,
            unfocusedContainerColor = Palette.Field,
            disabledContainerColor = Palette.Field,
            errorContainerColor = Palette.Surface,
            unfocusedBorderColor = Palette.Line,
            focusedBorderColor = Palette.Emerald2,
            unfocusedLabelColor = Palette.Muted,
            cursorColor = Palette.Emerald,
        ),
    )
}

/** بطاقة قسم بيضاء بعنوان. */
@Composable
fun Section(title: String?, modifier: Modifier = Modifier, action: (@Composable RowScope.() -> Unit)? = null, content: @Composable () -> Unit) {
    Column(
        modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(22.dp))
            .background(Palette.Surface)
            .border(1.dp, Palette.Line, RoundedCornerShape(22.dp))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (title != null) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(title, Modifier.weight(1f), style = MaterialTheme.typography.titleMedium, color = Palette.Ink)
                action?.invoke(this)
            }
        }
        content()
    }
}

/** اختيار واحد من عدة خيارات على شكل شريط. */
@Composable
fun <T> Segmented(options: List<Pair<T, String>>, selected: T, onSelect: (T) -> Unit, modifier: Modifier = Modifier) {
    Row(
        modifier
            .clip(RoundedCornerShape(14.dp))
            .background(Palette.Field)
            .border(1.dp, Palette.Line, RoundedCornerShape(14.dp))
            .padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        for ((value, label) in options) {
            val on = value == selected
            Box(
                Modifier
                    .weight(1f)
                    .heightIn(min = 40.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(if (on) Palette.Emerald else Color.Transparent)
                    .clickable(role = Role.Tab) { onSelect(value) }
                    .padding(horizontal = 10.dp, vertical = 8.dp),
                contentAlignment = Alignment.Center,
            ) {
                Text(label, color = if (on) Color.White else Palette.Muted, style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.Bold, fontSize = 14.sp), maxLines = 1)
            }
        }
    }
}

/** رقاقة اختيار صغيرة. */
@Composable
fun Pill(text: String, selected: Boolean, onClick: () -> Unit, modifier: Modifier = Modifier, icon: ImageVector? = null, tint: Color = Palette.Emerald) {
    Row(
        modifier
            .heightIn(min = 36.dp)
            .clip(CircleShape)
            .background(if (selected) tint.copy(alpha = 0.12f) else Palette.Field)
            .border(1.dp, if (selected) tint else Palette.Line, CircleShape)
            .clickable(role = Role.Checkbox, onClick = onClick)
            .padding(horizontal = 13.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        if (icon != null) {
            Icon(icon, null, Modifier.size(15.dp), tint = if (selected) tint else Palette.Muted)
            Spacer(Modifier.width(6.dp))
        }
        Text(text, color = if (selected) tint else Palette.Muted, style = MaterialTheme.typography.labelMedium, maxLines = 1)
    }
}

/** الصورة الشخصية، أو الحروف الأولى على تدرّج السمة. */
@Composable
fun Avatar(data: CardData, lang: String, size: Dp, modifier: Modifier = Modifier, ring: Dp = 4.dp) {
    val photo = rememberRemoteImage(data.photo)
    Box(
        modifier
            .size(size)
            .clip(CircleShape)
            .background(Palette.Surface)
            .padding(ring)
            .clip(CircleShape)
            .background(themeBrush(data.theme)),
        contentAlignment = Alignment.Center,
    ) {
        if (photo != null) {
            Image(photo, data.name.tr(lang), Modifier.matchParentSize(), contentScale = ContentScale.Crop)
        } else if (data.photo.isEmpty()) {
            Text(
                CardRules.initials(data.name.tr(lang)),
                color = Color.White,
                style = TextStyle(fontFamily = Tajawal, fontWeight = FontWeight.Bold, fontSize = (size.value * 0.34f).sp),
                maxLines = 1,
            )
        }
    }
}

/** علامة التطبيق: مربع أخضر مدوّر بداخله رمز البطاقة. */
@Composable
fun BrandMark(size: Dp, modifier: Modifier = Modifier) {
    androidx.compose.foundation.Canvas(modifier.size(size).clip(RoundedCornerShape(size * 0.28f)).background(Palette.Brand)) {
        val u = this.size.width / 64f
        drawCircle(Color.White, radius = 8 * u, center = androidx.compose.ui.geometry.Offset(23 * u, 25 * u))
        drawRoundRect(Color.White.copy(alpha = 0.9f), androidx.compose.ui.geometry.Offset(15 * u, 43 * u), androidx.compose.ui.geometry.Size(34 * u, 5.5f * u), androidx.compose.ui.geometry.CornerRadius(2.75f * u))
        drawRoundRect(Color.White.copy(alpha = 0.55f), androidx.compose.ui.geometry.Offset(36 * u, 22 * u), androidx.compose.ui.geometry.Size(13 * u, 5.5f * u), androidx.compose.ui.geometry.CornerRadius(2.75f * u))
    }
}

@Composable
fun ConfirmDialog(title: String, body: String, confirm: String, onConfirm: () -> Unit, onDismiss: () -> Unit, danger: Boolean = false, dismiss: String? = null) {
    val L = LocalL10n.current
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(title, style = MaterialTheme.typography.titleLarge) },
        text = { Text(body, style = MaterialTheme.typography.bodyLarge, color = Palette.Muted) },
        confirmButton = { TextButton(onClick = onConfirm) { Text(confirm, color = if (danger) Palette.Danger else Palette.Emerald, style = MaterialTheme.typography.labelLarge) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(dismiss ?: L("c.cancel"), color = Palette.Muted, style = MaterialTheme.typography.labelLarge) } },
        containerColor = Palette.Surface,
        shape = RoundedCornerShape(24.dp),
    )
}

/** حوار بنموذج: عنوان، محتوى، زر تأكيد يعرض التحميل. */
@Composable
fun FormDialog(
    title: String,
    confirm: String,
    onConfirm: () -> Unit,
    onDismiss: () -> Unit,
    loading: Boolean = false,
    danger: Boolean = false,
    confirmEnabled: Boolean = true,
    content: @Composable () -> Unit,
) {
    val L = LocalL10n.current
    AlertDialog(
        onDismissRequest = { if (!loading) onDismiss() },
        title = { Text(title, style = MaterialTheme.typography.titleLarge) },
        text = { Column(verticalArrangement = Arrangement.spacedBy(10.dp)) { content() } },
        confirmButton = {
            TextButton(onClick = onConfirm, enabled = confirmEnabled && !loading) {
                if (loading) CircularProgressIndicator(Modifier.size(18.dp), strokeWidth = 2.dp, color = Palette.Emerald)
                else Text(confirm, color = if (!confirmEnabled) Palette.Muted else if (danger) Palette.Danger else Palette.Emerald, style = MaterialTheme.typography.labelLarge)
            }
        },
        dismissButton = { TextButton(onClick = onDismiss, enabled = !loading) { Text(L("c.cancel"), color = Palette.Muted, style = MaterialTheme.typography.labelLarge) } },
        containerColor = Palette.Surface,
        shape = RoundedCornerShape(24.dp),
    )
}

/** شريط علوي بسيط: زر في البداية، عنوان، وأزرار في النهاية. */
@Composable
fun TopBar(title: String, navIcon: ImageVector, navLabel: String, onNav: () -> Unit, actions: @Composable RowScope.() -> Unit = {}) {
    Row(
        Modifier.fillMaxWidth().height(60.dp).padding(horizontal = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        IconButton(onClick = onNav) { Icon(navIcon, navLabel, tint = Palette.Ink) }
        Text(title, Modifier.weight(1f).padding(horizontal = 4.dp), style = MaterialTheme.typography.titleLarge, color = Palette.Ink, maxLines = 1, overflow = TextOverflow.Ellipsis)
        actions()
    }
}

val ScreenPadding = PaddingValues(horizontal = 16.dp)
