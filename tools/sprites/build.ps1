# Recrée assets/sprites.webp et js/render/spriteAtlas.js (Blender + Python avec Pillow)
#   powershell -ExecutionPolicy Bypass -File tools/sprites/build.ps1 [-Only "body_|acc_"]
# -Only : expression régulière, ne re-rend que ces sprites (les autres rendus sont repris du dossier de travail)
param([string]$Only = "", [string]$Work = "$env:TEMP\bpm-battle-sprites", [string]$Blender = "")
$ErrorActionPreference = "Stop"
if (-not $Blender) {
    $Blender = Get-ChildItem "$env:ProgramFiles\Blender Foundation\*\blender.exe" | Sort-Object FullName | Select-Object -Last 1 -ExpandProperty FullName
}
if (-not $Blender) { throw "Blender introuvable : indiquer son chemin avec -Blender" }

# Quatre groupes rendus en parallèle
$groups = if ($Only) { @($Only) } else { @("^tile_(grass|meadow)", "^(tile_(stone|wood)|wall|tip)_", "^(pebble|flag|acc)_", "^(body|feet|face|cheek)") }
$jobs = foreach ($g in $groups) {
    $a = "-b --factory-startup --python-exit-code 1 --python `"$PSScriptRoot\render.py`" -- `"$Work`" `"$g`""
    $p = Start-Process $Blender $a -NoNewWindow -PassThru -RedirectStandardOutput ([IO.Path]::GetTempFileName())
    $null = $p.Handle   # Sans cet accès, ExitCode reste vide
    $p
}
$jobs | Wait-Process
if ($jobs | Where-Object { $_.ExitCode -ne 0 }) { throw "Le rendu Blender a échoué" }
python "$PSScriptRoot\pack.py" $Work
if ($LASTEXITCODE -ne 0) { throw "L'assemblage de l'atlas a échoué" }
