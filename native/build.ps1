$ErrorActionPreference='Stop'
$modelRoot=Split-Path $PSScriptRoot -Parent
$outDir=Join-Path $modelRoot 'dist'
New-Item -ItemType Directory -Force $outDir | Out-Null
$compiler=Join-Path $env:WINDIR 'Microsoft.NET/Framework/v4.0.30319/csc.exe'
$setup=Join-Path $outDir 'WaterFloorModel-Setup-3.5.exe'
$html=Join-Path $modelRoot 'index.html'
$icon=Join-Path $modelRoot 'assets/app-icon.ico'
$source=Join-Path $PSScriptRoot 'WaterFloorModel.cs'
$readme=Join-Path $PSScriptRoot 'README.txt'
& $compiler /nologo /target:winexe /platform:anycpu /optimize+ "/win32icon:$icon" "/out:$setup" /reference:System.Windows.Forms.dll /reference:Microsoft.CSharp.dll "/resource:$html,model.html" "/resource:$readme,readme.txt" $source
if($LASTEXITCODE -ne 0){throw '编译失败'}
Copy-Item -LiteralPath $readme -Destination $outDir -Force
Copy-Item -LiteralPath (Join-Path $modelRoot 'THIRD-PARTY-NOTICES.txt') -Destination $outDir -Force
$hash=(Get-FileHash -LiteralPath $setup -Algorithm SHA256).Hash.ToLowerInvariant()
"$hash  $(Split-Path $setup -Leaf)" | Set-Content -LiteralPath (Join-Path $outDir 'SHA256.txt') -Encoding utf8
Get-Item -LiteralPath $setup | Select-Object FullName,Length
