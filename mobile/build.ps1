param(
    [string] $ToolRoot,
    [Parameter(Mandatory)] [string] $OutputFile,
    [string] $SdkRoot = $env:ANDROID_SDK_ROOT,
    [string] $JavaHome = $env:JAVA_HOME
)

$ErrorActionPreference = 'Stop'
if ($ToolRoot) {
    $SdkRoot = Join-Path $ToolRoot 'sdk'
    $JavaHome = Join-Path $ToolRoot 'jdk/PFiles64/Microsoft/jdk-17.0.21.21-hotspot'
}
if (!$SdkRoot) { $SdkRoot = $env:ANDROID_HOME }
if (!$SdkRoot -or !$JavaHome) {
    throw 'Set ANDROID_SDK_ROOT (or ANDROID_HOME) and JAVA_HOME, or pass -SdkRoot and -JavaHome.'
}
$buildTools = Join-Path $SdkRoot 'build-tools/35.0.0'
$androidJar = Join-Path $SdkRoot 'platforms/android-35/android.jar'
$jdk = Join-Path $JavaHome 'bin'
foreach ($required in $androidJar, (Join-Path $buildTools 'aapt2.exe'), (Join-Path $jdk 'javac.exe')) {
    if (!(Test-Path -LiteralPath $required -PathType Leaf)) { throw "Build dependency not found: $required" }
}
$OutputFile = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputFile)
$source = Join-Path $PSScriptRoot 'android'
$scratch = Join-Path $PSScriptRoot 'build'
$buildId = [guid]::NewGuid().ToString('N')
$stage = Join-Path $scratch $buildId
$generated = Join-Path $stage 'generated'
$classes = Join-Path $stage 'classes'
$apk = Join-Path $stage 'apk'
$signing = Join-Path $PSScriptRoot 'signing'
$key = Join-Path $signing 'lite.p12'
$passFile = Join-Path $signing 'lite-password.txt'

function Invoke-BuildTool([string] $Executable, [string[]] $Arguments) {
    & $Executable @Arguments
    if ($LASTEXITCODE) { throw "$Executable failed with exit $LASTEXITCODE" }
}

New-Item -ItemType Directory -Path $generated,$classes,$apk,$signing -Force | Out-Null
$resources = Join-Path $stage 'resources.zip'
$unsigned = Join-Path $apk 'unsigned.apk'
$aligned = Join-Path $apk 'aligned.apk'
$java = Join-Path $jdk 'java.exe'
$signer = Join-Path $buildTools 'lib/apksigner.jar'
$aapt2 = Join-Path $buildTools 'aapt2.exe'

Invoke-BuildTool $aapt2 @('compile', '--dir', "$source/res", '-o', $resources)
Invoke-BuildTool $aapt2 @('link', '-o', $unsigned, '-I', $androidJar, '--manifest',
    "$source/AndroidManifest.xml", '--java', $generated, '--custom-package', 'local.ttfwidget', $resources)
$sources = (Get-ChildItem -LiteralPath "$source/src",$generated -Recurse -Filter '*.java').FullName
Invoke-BuildTool (Join-Path $jdk 'javac.exe') (@('--release', '8', '-encoding', 'UTF-8',
    '-classpath', $androidJar, '-d', $classes) + $sources)
$bytecode = (Get-ChildItem -LiteralPath $classes -Recurse -Filter '*.class').FullName
Invoke-BuildTool $java (@('-cp', "$buildTools/lib/d8.jar", 'com.android.tools.r8.D8', '--lib',
    $androidJar, '--min-api', '26', '--release', '--output', $apk) + $bytecode)
Push-Location -LiteralPath $apk
try {
    Invoke-BuildTool (Join-Path $buildTools 'aapt.exe') @('add', 'unsigned.apk', 'classes.dex')
} finally {
    Pop-Location
}
Invoke-BuildTool (Join-Path $buildTools 'zipalign.exe') @('-f', '4', $unsigned, $aligned)

try {
    if (Test-Path -LiteralPath $passFile) {
        $securePassword = Get-Content -LiteralPath $passFile -Raw | ConvertTo-SecureString
        $env:ASSET_LITE_SIGNING_PASSWORD = [Net.NetworkCredential]::new('', $securePassword).Password
    } else {
        if (Test-Path -LiteralPath $key) { throw 'The existing signing key needs its password file.' }
        $randomBytes = [byte[]]::new(32)
        [Security.Cryptography.RandomNumberGenerator]::Fill($randomBytes)
        $env:ASSET_LITE_SIGNING_PASSWORD = [Convert]::ToBase64String($randomBytes)
        ConvertTo-SecureString -String $env:ASSET_LITE_SIGNING_PASSWORD -AsPlainText -Force |
            ConvertFrom-SecureString | Set-Content -LiteralPath $passFile -NoNewline
    }
    if (!(Test-Path -LiteralPath $key)) {
        Invoke-BuildTool (Join-Path $jdk 'keytool.exe') @('-genkeypair', '-storetype', 'PKCS12',
            '-keystore', $key, '-alias', 'asset-lite', '-storepass:env', 'ASSET_LITE_SIGNING_PASSWORD',
            '-keyalg', 'RSA', '-keysize', '3072', '-validity', '10000',
            '-dname', 'CN=Asset Research Workspace Lite')
    }
    Invoke-BuildTool $java @('-jar', $signer, 'sign', '--ks', $key, '--ks-key-alias', 'asset-lite',
        '--ks-pass', 'env:ASSET_LITE_SIGNING_PASSWORD', '--v4-signing-enabled', 'false',
        '--out', $OutputFile, $aligned)
} finally {
    Remove-Item Env:ASSET_LITE_SIGNING_PASSWORD -ErrorAction SilentlyContinue
}
Invoke-BuildTool $java @('-jar', $signer, 'verify', '--verbose', '--print-certs', $OutputFile)
