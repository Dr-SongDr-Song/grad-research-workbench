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

function Invoke-OriginStyle($Engine, $Request) {
    $target = Get-OriginGraph $Engine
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
        return @{ok=$true;source=$target.source;target=$after.source;layer=$target.layer;layers=$target.layers;count=$count;
            pageOnly=$Request.pageOnly;frameSkipped=($value -lt 0);skipped=(!$Request.pageOnly -and $count -lt $expected)}
    } catch {
        return @{ok=$false;reason='uncertain'}
    } finally {
        # Remove only this call's random numeric status variable.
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
    [Console]::WriteLine(($result | ConvertTo-Json -Compress))
}
