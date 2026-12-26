param([string]$Output=(Join-Path $PSScriptRoot 'ResourceMeter.exe'))
$ErrorActionPreference='Stop'
$lib=[IO.Path]::Combine($env:SystemRoot,'Microsoft.NET','Framework64','v4.0.30319')
$ref=Join-Path ${env:ProgramFiles(x86)} 'Reference Assemblies\Microsoft\Framework\.NETFramework\v4.7\Facades'
$wm=Join-Path $env:SystemRoot 'System32\WinMetadata'
$target=$Output
$source=Join-Path $PSScriptRoot 'ResourceMeter.cs'
& (Join-Path $lib 'csc.exe') /nologo /platform:x64 /optimize+ /target:exe /codepage:65001 "/out:$target" "/r:$ref\System.Runtime.dll" "/r:$ref\System.Runtime.InteropServices.WindowsRuntime.dll" "/r:$lib\System.Runtime.WindowsRuntime.dll" "/r:$wm\Windows.Foundation.winmd" "/r:$wm\Windows.Networking.winmd" /r:System.Web.Extensions.dll $source
if($LASTEXITCODE){throw 'Compilation failed'}
Get-Item -LiteralPath $target | Select-Object Name,Length
