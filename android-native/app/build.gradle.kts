import com.android.build.api.variant.HasHostTestsBuilder
import com.android.build.api.variant.HostTestBuilder
import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

android {
    // namespace is the Kotlin package (R, BuildConfig) and stays; applicationId is the store identity and,
    // once published, can never change (2026-11-05: app.dashtaan, matching the dashtaan spelling).
    namespace = "com.dashtan.nativeapp"
    compileSdk = 36

    defaultConfig {
        applicationId = "app.dashtaan"
        minSdk = 26
        targetSdk = 36
        // versionCode must rise with every upload to the store; versionName is what users see.
        versionCode = 3
        versionName = "1.0.2"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    // Release signing reads android-native/keystore.properties (gitignored, never committed):
    //   storeFile=/absolute/path/to/upload-key.jks
    //   storePassword=…
    //   keyAlias=…
    //   keyPassword=…
    // Without that file the release build is produced unsigned, as before.
    val keystoreFile = rootProject.file("keystore.properties")
    signingConfigs {
        if (keystoreFile.exists()) {
            val keystore = Properties().apply { keystoreFile.inputStream().use { load(it) } }
            create("release") {
                storeFile = file(keystore.getProperty("storeFile"))
                storePassword = keystore.getProperty("storePassword")
                keyAlias = keystore.getProperty("keyAlias")
                keyPassword = keystore.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            signingConfig = signingConfigs.findByName("release")
            isMinifyEnabled = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildFeatures {
        compose = true
    }

    // No dependency-metadata block in the APK or bundle. AGP otherwise adds one, encrypted with
    // Google's public key, to the APK signing block: nobody else can read it, and it makes the signed
    // APK differ from an unsigned rebuild of the same source, so F-Droid could not verify our signed
    // release as a reproducible build and publish it with our signature.
    dependenciesInfo {
        includeInApk = false
        includeInBundle = false
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
        unitTests.isIncludeAndroidResources = true
        unitTests.all {
            // The golden files live outside this Gradle project (../test/fixtures/native-parity, written
            // by the PWA's scripts). Without declaring them, Gradle reports the tests UP-TO-DATE after a
            // regeneration and never re-runs them, so drift would pass silently.
            it.inputs.dir(rootProject.file("../test/fixtures/native-parity"))
            it.inputs.dir(rootProject.file("../test/fixtures/visual-parity"))
            it.systemProperty("dashtan.capture", if (project.hasProperty("capture")) "true" else "false")
            // scripts/visual-parity.mjs: the resolved states VisualParityCaptureTest draws (absent = none).
            it.systemProperty("dashtan.visualParityStates", project.findProperty("visualParityStates")?.toString() ?: "")
            it.systemProperty("roborazzi.test.record", "true")
        }
    }
}

// Unit tests run on the debug variant only. ui-test-manifest (the activity Compose tests launch) is
// debugImplementation on purpose: adding it to release would ship a test activity in the published app.
// Without this, `./gradlew test` also runs testReleaseUnitTest, where every activity test fails with
// "Unable to resolve activity … ComponentActivity" — a false alarm, not an app bug.
androidComponents {
    beforeVariants(selector().withBuildType("release")) { variant ->
        (variant as HasHostTestsBuilder).hostTests[HostTestBuilder.UNIT_TEST_TYPE]?.enable = false
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2025.01.00")
    implementation(composeBom)
    androidTestImplementation(composeBom)

    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    // LocalLifecycleOwner moved here from compose-ui (the compose-ui one is deprecated).
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.8.7")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.8.7")
    implementation("androidx.activity:activity-compose:1.10.0")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-graphics")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.security:security-crypto:1.1.0-alpha06")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.7.3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    // Health Connect: reads basal body temperature only (NativeHealthConnect.kt). On-device store, no network.
    implementation("androidx.health.connect:connect-client:1.1.0")

    // Parity with src/engine.js is checked by CycleEngineGoldenTest against
    // ../test/fixtures/native-parity/analyze-golden.json, not by an embedded JS runtime.
    // (app.cash.zipline:quickjs-android:0.9.2 never existed on any repository and was never
    // imported; it made every test compile fail. Removed 2026-10-21.)

    testImplementation("junit:junit:4.13.2")
    // Screen captures of the real Compose screens on the JVM (no device): ScreensCaptureTest.
    // Opt-in: `./gradlew testDebugUnitTest -Pcapture` writes PNGs to app/build/screens/.
    testImplementation("org.robolectric:robolectric:4.14.1")
    testImplementation("io.github.takahirom.roborazzi:roborazzi:1.40.1")
    testImplementation("io.github.takahirom.roborazzi:roborazzi-compose:1.40.1")
    testImplementation(composeBom)
    testImplementation("androidx.compose.ui:ui-test-junit4")
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.9.0")
    androidTestImplementation("androidx.test.ext:junit:1.2.1")
    androidTestImplementation("androidx.test.espresso:espresso-core:3.6.1")
    androidTestImplementation("androidx.compose.ui:ui-test-junit4")
    debugImplementation("androidx.compose.ui:ui-tooling")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
