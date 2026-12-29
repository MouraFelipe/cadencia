plugins {
    id("com.android.application")
}

val keystorePath = System.getenv("CADENCIA_KEYSTORE")
val hasReleaseKey = !keystorePath.isNullOrBlank()

android {
    namespace = "dev.cadencia.app"
    compileSdk = 35

    defaultConfig {
        applicationId = "dev.cadencia.app"
        minSdk = 24
        targetSdk = 35
        versionCode = 2
        versionName = "1.1.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    if (hasReleaseKey) {
        signingConfigs {
            create("release") {
                storeFile = file(keystorePath!!)
                storePassword = System.getenv("CADENCIA_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("CADENCIA_KEY_ALIAS")
                keyPassword = System.getenv("CADENCIA_KEY_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            if (hasReleaseKey) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }
}

dependencies {
}

tasks.register<Copy>("copyWeb") {
    from(rootProject.layout.projectDirectory.dir("../dist"))
    into(layout.projectDirectory.dir("src/main/assets/www"))
}

tasks.named("preBuild") {
    dependsOn("copyWeb")
}
