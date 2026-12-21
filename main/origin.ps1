$ErrorActionPreference='Stop'
$d=Get-Content -LiteralPath "data.json" -Raw -Encoding UTF8 | ConvertFrom-Json
$dir=$PWD.Path
$n=$d.names.Count
$m=[double[,]]::new($d.rows.Count,$n)
for($i=0;$i -lt $d.rows.Count;$i++){for($j=0;$j -lt $n;$j++){$m[$i,$j]=$d.rows[$i][$j]}}
$a=New-Object -ComObject Origin.Application
function Invoke-OriginScript([string]$s){if(!$a.Execute($s)){throw "Origin failed: $s"}}
try{
$null=$a.NewProject()
Invoke-OriginScript "newbook;wks.ncols=$n;"
if(!$a.PutWorksheet('[Book1]Sheet1',$m,0,0)){throw 'Write failed'}
for($j=1;$j -le $n;$j++){Invoke-OriginScript ('wks.col'+$j+'.lname$="'+$d.names[$j-1]+'";')}
$tpl=if($d.custom){' template:="'+$dir+'\custom.otpu"'}else{''}
Invoke-OriginScript "plotxy iy:=(1,2:$n) plot:=$($d.kind) ogl:=<new$tpl>;"
if(!$d.custom){
Invoke-OriginScript ('label -xb "'+$d.x+'";label -yl "'+$d.y+'";legend -r;')
Invoke-OriginScript "layer.x.label.pt=$($d.size);layer.y.label.pt=$($d.size);xb.fsize=$($d.size);yl.fsize=$($d.size);legend.fsize=$($d.size);"
if($d.kind -ne 203){Invoke-OriginScript "layer -gu;"}
for($j=1;$j -lt $n;$j++){
$c=$d.colors[$j-1]
if($d.kind -eq 203){Invoke-OriginScript "layer.plot=$j;set %C -cf color($c);"}
Invoke-OriginScript "layer.plot=$j;set %C -c color($c);set %C -w $($d.width*500);"
}
}
Invoke-OriginScript 'layer -a;'
Invoke-OriginScript ('expGraph type:=png filename:="Figure" path:="'+$dir+'";')
if(!(Test-Path .\Figure.png)){throw 'PNG export failed'}
$null=$a.Save("$dir\Figure.opju")
if(!(Test-Path .\Figure.opju)){throw 'OPJU save failed'}
}finally{$null=$a.Exit()}




