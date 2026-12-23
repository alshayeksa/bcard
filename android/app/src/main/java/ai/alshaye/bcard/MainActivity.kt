package ai.alshaye.bcard

import ai.alshaye.bcard.ui.BcardTheme
import ai.alshaye.bcard.ui.BrandMark
import ai.alshaye.bcard.ui.CardViewScreen
import ai.alshaye.bcard.ui.AuthScreen
import ai.alshaye.bcard.ui.EditorScreen
import ai.alshaye.bcard.ui.HomeScreen
import ai.alshaye.bcard.ui.Palette
import ai.alshaye.bcard.ui.PrimaryButton
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.saveable.rememberSaveableStateHolder
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import kotlinx.coroutines.delay

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        // الحالة تبقى ما بقيت العملية، حتى لو أعاد النظام إنشاء الشاشة
        val model = shared ?: AppModel(applicationContext).also {
            shared = it
            it.start()
        }
        setContent { Root(model) }
    }

    private companion object {
        var shared: AppModel? = null
    }
}

@Composable
private fun Root(model: AppModel) {
    val l10n = model.l10n
    CompositionLocalProvider(
        LocalModel provides model,
        LocalL10n provides l10n,
        LocalLayoutDirection provides if (l10n.isArabic) LayoutDirection.Rtl else LayoutDirection.Ltr,
    ) {
        BcardTheme {
            Box(Modifier.fillMaxSize().background(Palette.Paper)) {
                when (model.phase) {
                    Phase.Loading -> Splash()
                    Phase.Offline -> Offline { model.start() }
                    Phase.SignedOut -> AuthScreen()
                    Phase.SignedIn -> SignedIn(model)
                }
                Notice(model)
            }
        }
    }
}

@Composable
private fun SignedIn(model: AppModel) {
    val holder = rememberSaveableStateHolder()
    // الرئيسية تبقى في الخلفية بحالتها (موضع التمرير والتبويب) تحت الشاشات المفتوحة
    val top = model.stack.lastOrNull()
    BackHandler(enabled = top != null) { model.stack.removeAt(model.stack.lastIndex) }
    when (top) {
        null -> holder.SaveableStateProvider("home") { HomeScreen() }
        is Screen.View -> holder.SaveableStateProvider("view:" + top.cardId) { CardViewScreen(top.cardId) }
        is Screen.Edit -> EditorScreen(top.cardId)
    }
}

@Composable
private fun Splash() {
    Column(Modifier.fillMaxSize(), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = androidx.compose.foundation.layout.Arrangement.Center) {
        BrandMark(84.dp)
        Spacer(Modifier.height(24.dp))
        CircularProgressIndicator(Modifier.size(26.dp), color = Palette.Emerald, strokeWidth = 2.5.dp)
    }
}

@Composable
private fun Offline(onRetry: () -> Unit) {
    val L = LocalL10n.current
    Column(Modifier.fillMaxSize().padding(32.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = androidx.compose.foundation.layout.Arrangement.Center) {
        Icon(Icons.Rounded.CloudOff, null, Modifier.size(54.dp), tint = Palette.Muted)
        Spacer(Modifier.height(14.dp))
        Text(L("app.offline"), style = MaterialTheme.typography.headlineSmall, color = Palette.Ink)
        Text(L("app.offlineBody"), Modifier.padding(top = 6.dp, bottom = 22.dp), style = MaterialTheme.typography.bodyLarge, color = Palette.Muted, textAlign = TextAlign.Center)
        PrimaryButton(L("app.retry"), onRetry)
    }
}

/** رسالة قصيرة أسفل الشاشة تختفي وحدها. */
@Composable
private fun Notice(model: AppModel) {
    val text = model.notice ?: return
    LaunchedEffect(text) {
        delay(3200)
        if (model.notice == text) model.notice = null
    }
    Box(Modifier.fillMaxSize().navigationBarsPadding().imePadding().padding(start = 16.dp, end = 16.dp, bottom = 84.dp), contentAlignment = Alignment.BottomCenter) {
        Text(
            text,
            Modifier.clip(RoundedCornerShape(14.dp)).background(Palette.Ink).padding(horizontal = 18.dp, vertical = 12.dp),
            color = Color.White, style = MaterialTheme.typography.bodyMedium, textAlign = TextAlign.Center,
        )
    }
}
