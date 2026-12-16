$ErrorActionPreference = "Stop"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " FieldOps Resilience — Compilación de APK Android Release" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

$RepoRoot = Split-Path -Parent $PSScriptRoot
$MobileDir = Join-Path $RepoRoot "mobile"
$AndroidDir = Join-Path $MobileDir "android"

# 1. Detectar Android SDK
if (-not $env:ANDROID_HOME) {
    $DefaultSdk = Join-Path $env:LOCALAPPDATA "Android\Sdk"
    if (Test-Path $DefaultSdk) {
        $env:ANDROID_HOME = $DefaultSdk
        $env:ANDROID_SDK_ROOT = $DefaultSdk
    } else {
        throw "No se encontró Android SDK. Configure ANDROID_HOME apuntando a su Android SDK."
    }
}
Write-Host "[1/4] ANDROID_HOME: $env:ANDROID_HOME" -ForegroundColor Green

# 2. Detectar JAVA_HOME si no está definido
if (-not $env:JAVA_HOME) {
    $Candidates = @(
        "C:\Program Files\Eclipse Adoptium\jdk-17*",
        "C:\Program Files\Eclipse Adoptium\jdk-21*",
        "C:\Program Files\Microsoft\jdk-17*",
        "C:\Program Files\Microsoft\jdk-21*",
        "C:\Program Files\Java\jdk-17*",
        "C:\Program Files\Java\jdk-21*",
        "C:\Program Files\Android\Android Studio\jbr"
    )
    foreach ($Pattern in $Candidates) {
        $Match = Get-Item $Pattern -ErrorAction SilentlyContinue | Select-Object -First 1
        if ($Match) {
            $env:JAVA_HOME = $Match.FullName
            break
        }
    }
}
if ($env:JAVA_HOME) {
    $env:PATH = "$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:PATH"
    Write-Host "[2/4] JAVA_HOME:    $env:JAVA_HOME" -ForegroundColor Green
}

# 3. Generar proyecto nativo Android si aún no existe
Push-Location $MobileDir
try {
    if (-not (Test-Path $AndroidDir)) {
        Write-Host "[3/4] Ejecutando Expo Prebuild para Android..." -ForegroundColor Yellow
        npx expo prebuild --platform android --no-install
    } else {
        Write-Host "[3/4] Carpeta nativa mobile/android detectada." -ForegroundColor Green
    }

    # Escribir local.properties con ruta escapada para Gradle en Windows
    $EscapedSdk = $env:ANDROID_HOME.Replace("\", "\\").Replace(":", "\:")
    Set-Content -Path (Join-Path $AndroidDir "local.properties") -Value "sdk.dir=$EscapedSdk" -Encoding ASCII

    # 4. Compilar APK Release Standalone (incluye bundle JS y assets locales para ejecución 100% offline)
    Write-Host "[4/4] Compilando APK Release Standalone con Gradle..." -ForegroundColor Yellow
    Push-Location $AndroidDir
    try {
        .\gradlew.bat assembleRelease --no-daemon
        if ($LASTEXITCODE -ne 0) {
            throw "La compilación de Gradle falló con código de salida $LASTEXITCODE."
        }
    } finally {
        Pop-Location
    }

    $ApkSource = Join-Path $AndroidDir "app\build\outputs\apk\release\app-release.apk"
    if (Test-Path $ApkSource) {
        $ReleasesDir = Join-Path $RepoRoot "releases"
        New-Item -ItemType Directory -Force -Path $ReleasesDir | Out-Null
        $ApkDest = Join-Path $ReleasesDir "fieldops-resilience-v1.0.0.apk"
        Copy-Item -Force $ApkSource $ApkDest
        Write-Host "============================================================" -ForegroundColor Cyan
        Write-Host " APK COMPILADA EXITOSAMENTE:" -ForegroundColor Green
        Write-Host " -> $ApkDest" -ForegroundColor White
        Write-Host "============================================================" -ForegroundColor Cyan
    } else {
        throw "Gradle finalizó pero no se encontró app-release.apk en la ruta esperada."
    }
} finally {
    Pop-Location
}
