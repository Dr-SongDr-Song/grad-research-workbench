param([switch]$TileCheck,[string]$OutDir = (Join-Path $PSScriptRoot 'bin'))
$ErrorActionPreference = 'Stop'
$code = $PSScriptRoot
$target = [IO.Path]::GetFullPath($OutDir)
[IO.Directory]::CreateDirectory($target) | Out-Null
$fx = Join-Path ([Environment]::GetFolderPath('ProgramFilesX86')) 'Reference Assemblies\Microsoft\Framework\.NETFramework\v4.7'
if (!(Test-Path -LiteralPath (Join-Path $fx 'PresentationCore.dll'))) { $fx = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319' }
$libs = @('mscorlib','System','System.Core','System.Xaml','PresentationCore','PresentationFramework','WindowsBase','System.Drawing','System.Windows.Forms','System.Web.Extensions','System.Xml','Microsoft.CSharp','System.Configuration','System.Runtime.Serialization','System.Data')
$refs = foreach ($lib in $libs){$dll=Join-Path $fx "$lib.dll";if(!(Test-Path -LiteralPath $dll)){$dll=Join-Path $fx "WPF\$lib.dll"};"/r:$dll"}
$csc=(Get-ChildItem -Path "$env:ProgramFiles\dotnet\sdk\*\Roslyn\bincore\csc.dll" | Sort-Object { [version]($_.Directory.Parent.Parent.Name.Split('-')[0]) } -Descending | Select-Object -First 1).FullName
if (!$csc){throw 'Need .NET 8+ SDK for Roslyn.'}
$opts = @('/noconfig','/nostdlib+','/langversion:latest','/utf8output','/codepage:65001','/deterministic+','/nologo','/optimize+','/platform:anycpu')
$files=@("$code\Model.cs","$code\Desktop.cs")
Add-Type -AssemblyName System.Drawing
$ico = Join-Path $target 'DeskStacks.ico'
function New-BrandIcon([string]$dest) {
    $data = [System.Collections.Generic.List[byte[]]]::new()
    $sizes = @(16,24,32,48,64,128,256)
    foreach($size in $sizes) {
        $bitmap=[Drawing.Bitmap]::new($size,$size)
        $gfx=[Drawing.Graphics]::FromImage($bitmap)
        $gfx.SmoothingMode='AntiAlias'
        $gfx.ScaleTransform(($size/64.0),($size/64.0))
        $path = [Drawing.Drawing2D.GraphicsPath]::new()
        $path.AddArc(1,1,28,28,180,90);$path.AddArc(35,1,28,28,270,90)
        $path.AddArc(35,35,28,28,0,90);$path.AddArc(1,35,28,28,90,90);$path.CloseFigure()
        $bg=[Drawing.Drawing2D.LinearGradientBrush]::new([Drawing.Point]::new(4,0),[Drawing.Point]::new(55,61),[Drawing.ColorTranslator]::FromHtml('#77CDFF'),[Drawing.ColorTranslator]::FromHtml('#0052D7'))
        $gfx.FillPath($bg,$path)
        $rim = [Drawing.Pen]::new([Drawing.Color]::FromArgb(120,255,255,255),[single]1)
        $gfx.DrawPath($rim,$path);$rim.Dispose()
        foreach($part in @(@(19,'#8EC7FF'),@(10,'#BBE9FF'),@(1,'#FFFFFF'))) {
            $dy = $part[0]
            $poly = [Drawing.Point[]]@([Drawing.Point]::new(9,(21+$dy)),[Drawing.Point]::new(32,(10+$dy)),[Drawing.Point]::new(55,(21+$dy)),[Drawing.Point]::new(32,(32+$dy)))
            $brush=[Drawing.SolidBrush]::new([Drawing.ColorTranslator]::FromHtml($part[1]))
            $gfx.FillPolygon($brush,$poly);$brush.Dispose()
        }
        $mem=[IO.MemoryStream]::new();$bitmap.Save($mem,[Drawing.Imaging.ImageFormat]::Png);$data.Add($mem.ToArray());$mem.Dispose()
        $path.Dispose();$bg.Dispose();$gfx.Dispose();$bitmap.Dispose()
    }
    $bw=[IO.BinaryWriter]::new([IO.File]::Create($dest))
    try {
        $bw.Write([uint16]0);$bw.Write([uint16]1);$bw.Write([uint16]$sizes.Length)
        $position=6+16*$sizes.Length
        for($n=0;$n -lt $sizes.Length;$n++) {
            $bw.Write([byte]($sizes[$n]%256));$bw.Write([byte]($sizes[$n]%256));$bw.Write([uint16]0)
            $bw.Write([uint16]1);$bw.Write([uint16]32);$bw.Write([int]$data[$n].Length);$bw.Write([int]$position);$position+=$data[$n].Length
        }
        foreach ($block in $data){$bw.Write([byte[]]$block)}
    }finally{$bw.Dispose()}
}
New-BrandIcon $ico
$opts+=@("/win32icon:$ico","/win32manifest:$code\app.manifest","/resource:$code\Panel.xaml,Panel.xaml")
$files+=@("$code\Research.cs","$code\Countdown.cs","$code\LiquidGlass.cs","$code\LiquidGlassEffect.cs","$code\LiquidGlassBytecode.cs","$code\Program.cs","$code\Panel.cs","$code\Actions.cs","$code\Surface.cs","$code\Board.cs","$code\BoardView.cs","$code\FileArt.cs","$code\AppIcons.cs")
$files+=@("$code\LooseIcons.cs","$code\LooseWatcher.cs","$code\LooseFiles.cs","$code\DesktopReceiver.cs","$code\DropBridge.cs","$code\FileTransfer.cs")
$files+=@("$code\TileLayout.cs","$code\TileView.cs","$code\TileInput.cs","$code\FileActions.cs","$code\MenuDismiss.cs")
$files+=@("$code\GlassInk.cs","$code\Dashboard.cs","$code\ResearchData.cs","$code\Overview.cs")
$files+=@("$code\SleepData.cs","$code\SleepView.cs")
if($TileCheck) {
   & dotnet $csc $opts $refs /target:exe /main:DeskStacks.TileCheck "/out:$target\TileCheck.exe" $files "$code\TileCheck.cs"
} else {
   & dotnet $csc $opts $refs /target:winexe /main:DeskStacks.Program "/out:$target\DeskStacks.exe" $files
}
if($LASTEXITCODE){throw 'C# build failed.'}
