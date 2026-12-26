# Windows PowerShell 5.1. Runs as a short-lived client, using only a visible
# Origin session. Never open, save, close or replace an Origin project.
$ErrorActionPreference = 'Stop'

function Read-OriginProperty($Object, [string]$Property) {
    # Some Origin installations only expose IDispatch properties by reflection.
    $Object.GetType().InvokeMember($Property, [Reflection.BindingFlags]::GetProperty, $null, $Object, $null)
}

function Read-OriginNumber($Engine, [string]$Expression) {
    $number = [double]$Engine.Evaluate($Expression)
    if ([double]::IsNaN($number) -or [double]::IsInfinity($number) -or ($number -ne 0 -and [math]::Abs($number) -lt 1e-280)) {
        throw 'Origin expression not available'
    }
    $number
}

function Get-OriginSessionProcesses {
    $session = [Diagnostics.Process]::GetCurrentProcess().SessionId
    Get-Process -Name 'Origin64','Origin' -ErrorAction SilentlyContinue | Where-Object {$_.SessionId -eq $session}
}

function Get-OriginGraph($Engine) {
    $page = Read-OriginProperty $Engine 'ActivePage'
    if ($null -eq $page) {return @{ok=$false;reason='graph'}}
    try {
        if ((Read-OriginProperty $page 'Type') -ne 3 -or (Read-OriginProperty $page 'Show') -eq 0 -or (Read-OriginNumber $Engine 'exist(%H)') -ne 3) {
            return @{ok=$false;reason='graph'}
        }
        $name = [string](Read-OriginProperty $page 'Name')
        if ($name -cnotmatch '\A[\p{L}][\p{L}\p{Nd}_]{0,127}\z') {return @{ok=$false;reason='name'}}
        $layers = [int](Read-OriginNumber $Engine 'page.nlayers')
        $layer = [int](Read-OriginNumber $Engine 'page.active')
        if ($layer -lt 1 -or $layer -gt $layers) {return @{ok=$false;reason='graph'}}
        if ((Read-OriginNumber $Engine 'layer.is3D') -ne 0 -or (Read-OriginNumber $Engine 'layer.is3DGL') -ne 0) {
            return @{ok=$false;reason='dimension'}
        }
        return @{ok=$true;source=$name;layers=$layers;layer=$layer}
    } finally {
        $null = [Runtime.InteropServices.Marshal]::ReleaseComObject($page)
    }
}

# Labels are data only. Do not expand worksheet text into LabTalk source.
function Get-PaletteLegends([string]$Text) {
    $entries = @{}
    if ($Text.Length -gt 65536) {return $entries}
    foreach ($line in ($Text -split '[\r\n]+')) {
        # Accept only literal, individually numbered series entries in this layer.
        if ($line -notmatch '^\s*\\l\(\s*(\d{1,3})\s*\)\s*(.+?)\s*$') {continue}
        $index = [int]$Matches[1]
        $value = $Matches[2] -replace '\\-\((\d+)\)','$1'
        if ($entries.ContainsKey($index) -or $value.Length -gt 96 -or $value -match '[%$]\(|\\|^--$') {
            $entries[$index] = ''
        } else {$entries[$index] = $value}
    }
    return $entries
}

function Read-PaletteText($Engine, [string]$Property) {
    try {
        $s = [string]$Engine.GetType().InvokeMember('LTStr',[Reflection.BindingFlags]::GetProperty,$null,$Engine,@($Property))
        return $s.Trim()
    } catch {return ''}
}

function Get-PaletteTarget($Engine,$Graph) {
    if (!$Graph.ok) {return $Graph}
    if (!$Engine.Execute('layer -c;')) {return @{ok=$false;reason='palette'}}
    $n = [int](Read-OriginNumber $Engine 'count')
    if ($n -lt 1 -or $n -gt 256) {return @{ok=$false;reason='palette'}}
    $rows = @()
    $legends = Get-PaletteLegends (Read-PaletteText $Engine 'legend.text$')
    $comments = @{}
    $var = 'rp' + [guid]::NewGuid().ToString('N').Substring(0,12)
    $guard = 'if (exist(%H)==3 && "%H"=="'+$Graph.source+'" && page.active=='+$Graph.layer+') { '
    try {
        for ($i=1;$i -le $n;$i++) {
            $kind = [int](Read-OriginNumber $Engine ('layer.plot'+$i+'.pid'))
            if ($kind -notin @(200,201,202,203,215)) {continue}
            $label = [string]$legends[$i]
            $origin = if ($label) {'legend'} else {''}
            try {
                $query = $var+'$=""; '+$var+'c$=""; '+$guard+'range wpcRef=!'+$i+'; '+$var+'$=wpcRef[L]$; '+$var+'c$=wpcRef[C]$; };'
                if (!$label -and $Engine.Execute($query)) {
                    $s = Read-PaletteText $Engine ($var+'$')
                    if ($s -and $s.Length -le 96 -and $s -notmatch '^--$|[\r\n]') {$label=$s; $origin='long'}
                    $c = Read-PaletteText $Engine ($var+'c$')
                    if ($c -and $c.Length -le 96 -and $c -notmatch '^--$|[\r\n]|[%$]\(') {$comments[$i]=$c}
                }
            } catch {}
            $rgb = ''
            try {
                $option = if ($kind -in @(203,215)) {'pfb'} else {'c'}
                $colorQuery = $guard+'range wpcRef=!'+$i+'; '+$var+'=0; get wpcRef -'+$option+' '+$var+'; };'
                if ($Engine.Execute($colorQuery)) {
                    $raw = [int](Read-OriginNumber $Engine $var)
                    if ($raw -ge 16777216 -and $raw -le 33554431) {
                        $rgb = '#{0:X2}{1:X2}{2:X2}' -f ($raw -band 255),(($raw -shr 8) -band 255),(($raw -shr 16) -band 255)
                    }
                }
            } catch {}
            $rows += [pscustomobject]@{index=$i;type=$kind;name=$label;nameSource=$origin;rgb=$rgb}
        }
    } finally {try {$null=$Engine.Execute('del -vs '+$var+'; del -vs '+$var+'c; del -v '+$var+';')} catch {}}
    if (!$rows.Count) {return @{ok=$false;reason='palette'}}
    $counts = @{}
    foreach ($row in $rows) {if ($row.name) {$counts[$row.name]++}}
    foreach ($row in $rows) {
        if ($row.nameSource -eq 'legend' -or !$comments.ContainsKey($row.index)) {continue}
        if (!$row.name -or $counts[$row.name] -gt 1 -or $row.name -match '^(Intensity|Signal|Counts|Absorbance|Y\d*)\s*(\(.+\))?$') {
            $row.name = $comments[$row.index]
            $row.nameSource = 'comment'
        }
    }
    $Graph.totalPlots = $n
    $Graph.plots = $rows
    $Graph.stamp = ConvertTo-Json -InputObject @($Graph.source,$Graph.layer,$Graph.layers,$n,$rows,@(Get-OriginSessionProcesses | ForEach-Object {$_.Id})) -Depth 5 -Compress
    $Graph
}


function Invoke-OriginStyle($Engine, $Request) {
    $target = Get-OriginGraph $Engine
    if ($Request.palette) {
        $target = Get-PaletteTarget $Engine $target
        if (!$target.ok) {return $target}
        if ($Request.mode -eq 'apply' -and $Request.stamp -cne $target.stamp) {return @{ok=$false;reason='stale'}}
    }
    if (!$target.ok -or $Request.mode -eq 'inspect') {return $target}
    if ($Request.mode -ne 'apply' -or $Request.receipt -cnotmatch '\Arw[0-9a-f]{16}\z' -or !$Request.code) {throw 'Invalid request'}
    if ($target.layers -lt $Request.required) {return @{ok=$false;reason='range';layers=$target.layers}}
    $receipt = $Request.receipt
    # The short name is checked above. Recheck it, the layer and the number
    # of layers inside the very same command as the guarded LabTalk script.
    $guard = 'if (exist(%H)==3 && "%H"=="'+$target.source+'" && page.active=='+$target.layer+' && page.nlayers=='+$target.layers+') {'
    $scriptText = ($guard+"`r`n"+$Request.code+"`r`n};") -replace "`r?`n","`r`n"
    try {
        if (!$Engine.Execute($scriptText)) {throw 'Script did not finish'}
        $value = Read-OriginNumber $Engine $receipt
        if ($value -eq 0 -or [math]::Abs($value) -gt (1+$target.layers) -or $value -ne [math]::Truncate($value)) {throw 'Missing receipt'}
        $count = [int]([math]::Abs($value)-1)
        $after = Get-OriginGraph $Engine
        if (!$after.ok -or $after.layer -ne $target.layer -or $after.layers -ne $target.layers -or
            ($after.source -ne $target.source) -ne [bool]$Request.duplicate) {throw 'Unexpected result window'}
        $expected = switch($Request.scope) {'all' {$target.layers} 'pick' {$Request.selected} default {1}}
        $changed = 0
        if ($Request.palette) {
            $changed = [int](Read-OriginNumber $Engine ($receipt+'p')) - 1
            if ($changed -lt 0 -or $changed -gt $target.plots.Count) {throw 'Invalid color receipt'}
            # With dependent groups the immediate receipt can be correct even
            # when the next redraw restores Origin's incremental colors.
            if ($Request.colors.Count -lt 2 -or !$Engine.Execute('doc -uw;')) {throw 'Refresh failed'}
            Start-Sleep -Milliseconds 180
            $check = Get-OriginGraph $Engine
            if (!$check.ok -or $check.source -cne $after.source -or $check.layer -ne $after.layer -or $check.layers -ne $after.layers) {throw 'Target changed'}
            $check = Get-PaletteTarget $Engine $check
            if (!$check.ok -or $check.plots.Count -ne $target.plots.Count) {throw 'Series changed'}
            for ($k=0; $k -lt $check.plots.Count; $k++) {
                $plot = $check.plots[$k]
                if ($plot.index -ne $target.plots[$k].index -or $plot.type -ne $target.plots[$k].type) {throw 'Series changed'}
                if ($plot.rgb -ne $Request.colors[$k % $Request.colors.Count]) {return @{ok=$false;reason='reverted'}}
            }
        }
        return @{ok=$true;source=$target.source;target=$after.source;layer=$target.layer;layers=$target.layers;count=$count;
            colored=$changed;partialColor=($Request.palette -and $changed -ne $target.plots.Count);
            pageOnly=$Request.pageOnly;frameSkipped=($value -lt 0);skipped=(!$Request.pageOnly -and $count -lt $expected)}
    } catch {
        return @{ok=$false;reason='uncertain'}
    } finally {
        # Remove only this call's random numeric status variable.
        if ($Request.palette) {try {$null=$Engine.Execute('del -v '+$receipt+'p;')} catch {}}
        try {$null=$Engine.Execute('del -v '+$receipt+';')} catch {}
    }
}

function Invoke-OriginConnection($Request) {
    $instances = @(Get-OriginSessionProcesses)
    if (!$instances.Count) {return @{ok=$false;reason='closed'}}
    if ($instances.Count -ne 1) {return @{ok=$false;reason='many'}}
    $process = $instances[0]
    if ($process.MainWindowHandle -eq [IntPtr]::Zero) {return @{ok=$false;reason='closed'}}
    if (!$process.Responding) {return @{ok=$false;reason='busy'}}
    $engine = $null
    try {
        $engine = New-Object -ComObject Origin.ApplicationSI
        $check = @(Get-OriginSessionProcesses)
        if ($check.Count -ne 1 -or $check[0].Id -ne $process.Id -or $process.HasExited -or
            $check[0].MainWindowHandle -eq [IntPtr]::Zero -or (Read-OriginProperty $engine 'Visible') -le 0) {
            return @{ok=$false;reason='changed'}
        }
        Invoke-OriginStyle $engine $Request
    } finally {
        if ($null -ne $engine) {$null=[Runtime.InteropServices.Marshal]::ReleaseComObject($engine)}
    }
}

if ($MyInvocation.InvocationName -ne '.') {
    [Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)
    [Console]::InputEncoding = [Text.UTF8Encoding]::new($false)
    try {
        $body = [Console]::In.ReadToEnd() | ConvertFrom-Json
        $result = Invoke-OriginConnection $body
    } catch {
        $result = @{ok=$false;reason='connect'}
    }
    [Console]::WriteLine(($result | ConvertTo-Json -Depth 6 -Compress))
}
