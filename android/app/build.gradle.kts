import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

// إشعارات Firebase: ملف الإعداد خارج git. بدونه يُبنى التطبيق ويعمل بلا إشعارات.
if (file("google-services.json").exists()) apply(plugin = "com.google.gms.google-services")

// توقيع نسخة النشر (Google Play): القيم من متغيرات البيئة، أو من android/keystore.properties محليًا.
// الملف والمفتاح خارج git. بدونهما تُبنى نسخة النشر غير موقّعة.
val keystoreProperties = Properties().apply {
    val file = rootProject.file("keystore.properties")
    if (file.exists()) file.inputStream().use { load(it) }
}
fun signingValue(name: String): String? = System.getenv(name) ?: keystoreProperties.getProperty(name)

val buildNumber = (System.getenv("BCARD_BUILD_NUMBER") ?: "1").toInt()

android {
    namespace = "ai.alshaye.bcard"
    // مكتبات Compose الحالية تشترط البناء على 37.1 أو أحدث. targetSdk مستقل عنه.
    compileSdk {
        version = release(37) { minorApiLevel = 1 }
    }

    defaultConfig {
        applicationId = "ai.alshaye.bcard"
        minSdk = 26
        targetSdk = 36
        versionCode = buildNumber
        versionName = "1.0"
    }

    signingConfigs {
        val keystore = signingValue("BCARD_KEYSTORE_FILE")
        if (keystore != null) {
            create("release") {
                storeFile = rootProject.file(keystore)
                storePassword = signingValue("BCARD_KEYSTORE_PASSWORD")
                keyAlias = signingValue("BCARD_KEY_ALIAS")
                keyPassword = signingValue("BCARD_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.findByName("release")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
    }

    // MainActivity من ComponentActivity لا FragmentActivity؛ مكتبة fragment القديمة تأتي مع خدمات Google ولا نستخدمها.
    lint { disable += "InvalidFragmentVersionForActivityResult" }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
    }

    // ردود الخادم الحقيقية المسجّلة (tests/fixtures) تُقرأ في اختبارات JVM
    sourceSets["test"].resources.srcDir(rootProject.file("../tests/fixtures"))
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20250517")
    implementation(platform("androidx.compose:compose-bom:2026.11.01"))
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("com.squareup.okhttp3:okhttp:5.5.1")
    // إشعارات رسائل لوحة التحكم (FCM)
    implementation(platform("com.google.firebase:firebase-bom:35.2.0"))
    implementation("com.google.firebase:firebase-messaging")
    // توليد رمز QR
    implementation("com.google.zxing:core:3.5.3")
}
