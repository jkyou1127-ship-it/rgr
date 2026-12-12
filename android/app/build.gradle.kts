/*
 * BEATLOG 안드로이드 앱 (패키지 com.beatlog.app)
 * 웹 앱 파일을 그대로 넣어 WebView로 연다. 버전(versionCode · versionName=코드명)은 웹 앱의 js/version.js 에서 읽는다.
 *
 *   ./gradlew assembleRelease                              저장소의 지금 웹 앱 파일로 빌드
 *   ./gradlew assembleRelease -PwebDir=../release/app  배포된 파일로 빌드 (GitHub Actions가 쓴다)
 *   ./gradlew assembleRelease -PwebDir=../release-lite/app -Plite=true
 *       라이트 버전 (패키지 com.beatlog.lite, 이름 BEATLOG Lite). 일반 버전과 따로 설치된다. 서버 기능이 없어서 Firebase 설정도 넣지 않는다.
 */
plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
// Firebase (google-services.json: 패키지 com.beatlog.app). 라이트 버전은 패키지가 달라서 넣지 않는다.
val lite = (findProperty("lite") as String?) == "true"
if (!lite) apply(plugin = "com.google.gms.google-services")

val webDir: File = rootProject.file((findProperty("webDir") as String?) ?: "..")
val versionSrc = File(webDir, "js/version.js").readText()
fun versionConst(name: String): String =
    Regex("""const $name = '?([^';]+)'?;""").find(versionSrc)?.groupValues?.get(1)
        ?: error("js/version.js 에 $name 이 없습니다")

val webAssets = layout.buildDirectory.dir("webassets")
val syncWeb by tasks.registering(Sync::class) {
    from(webDir) {
        include("index.html", "manifest.webmanifest", "css/**", "js/**", "icons/**")
    }
    into(webAssets.map { it.dir("web") })
}

android {
    namespace = "com.beatlog.app"
    compileSdk = 35

    defaultConfig {
        applicationId = if (lite) "com.beatlog.lite" else "com.beatlog.app"
        resValue("string", "app_name", if (lite) "BEATLOG Lite" else "BEATLOG")
        minSdk = 26
        targetSdk = 34
        versionCode = versionConst("VERSION_CODE").toInt()
        versionName = versionConst("CODENAME")
        buildConfigField("String", "BUILD_LABEL", "\"${versionConst("BUILD")}\"")
    }

    buildFeatures { buildConfig = true }

    sourceSets["main"].assets.srcDir(webAssets)

    // 저장소에 포함된 고정 키. 비밀이 아니며, 어디서 빌드하든 같은 서명이 되어
    // 기존 설치 위에 업데이트할 수 있게 하는 용도다.
    signingConfigs {
        create("shared") {
            storeFile = file("beatlog.keystore")
            storePassword = "beatlog"
            keyAlias = "beatlog"
            keyPassword = "beatlog"
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("shared")
        }
        debug {
            signingConfig = signingConfigs.getByName("shared")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
    lint {
        abortOnError = false
        checkReleaseBuilds = false
    }
}

tasks.named("preBuild") { dependsOn(syncWeb) }

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")

    // Firebase BoM. 커뮤니티는 웹 화면의 Firebase JS SDK로 동작하므로 지금은 따로 넣은 제품이 없다.
    // 네이티브 기능(푸시 알림 등)이 필요해지면 버전 없이 여기에 더한다. 예: implementation("com.google.firebase:firebase-messaging")
    implementation(platform("com.google.firebase:firebase-bom:35.2.0"))
}
