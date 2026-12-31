param([string]$BinDir=(Join-Path $PSScriptRoot '..\main'),[switch]$Test)
$ErrorActionPreference='Stop'
$BinDir=[IO.Path]::GetFullPath($BinDir)
$root=Split-Path -Parent $PSScriptRoot
$framework=Join-Path $env:SystemRoot 'Microsoft.NET\Framework64\v4.0.30319'
$wpf=Join-Path $framework 'WPF'
[IO.Directory]::CreateDirectory($BinDir) | Out-Null
& "$root\desktop\Build.ps1" -OutDir $BinDir
& "$root\main\BuildResourceMeter.ps1" -Output "$BinDir\ResourceMeter.exe"
& "$framework\csc.exe" /nologo /target:exe /optimize+ /platform:anycpu /codepage:65001 "/r:$wpf\UIAutomationClient.dll" "/r:$wpf\UIAutomationTypes.dll" "/r:$wpf\WindowsBase.dll" "/out:$BinDir\TrayBand.exe" "$root\main\TrayBand.cs"
if($LASTEXITCODE){throw 'TrayBand build failed'}
if($Test){
    & "$root\desktop\Build.ps1" -TileCheck -OutDir "$root\desktop\bin"
    Push-Location "$root\desktop\bin"
    try {
        & "$root\desktop\bin\TileCheck.exe"
        if($LASTEXITCODE){throw 'WPF regression tests failed'}
    } finally { Pop-Location }
}
