# Rigenera data.js a partire dall'export CSV di MusicBuddy.
# Uso:  powershell -ExecutionPolicy Bypass -File update-data.ps1 [-Csv "percorso\MusicBuddy.csv"]
param([string]$Csv = "$env:USERPROFILE\Desktop\MusicBuddy.csv")

if (-not (Test-Path $Csv)) { Write-Error "CSV non trovato: $Csv"; exit 1 }
$r = Import-Csv $Csv -Encoding UTF8
$i = 0
$out = foreach ($x in $r) {
  $i++
  [ordered]@{
    id = $i; t = $x.Title; a = $x.Artist; y = $x.'Release Year'; oy = $x.'Original Release Year'
    tr = $x.Tracks; v = $x.'Online Videos'; g = $x.Genres; s = $x.Styles; p = $x.Performers
    pr = $x.Producers; c = $x.Country; ct = $x.'Content Type'; upc = $x.'UPC-EAN13'
    d = $x.'discogs Release ID'; img = $x.'Uploaded Image URL'; da = $x.'Date Added'
  }
}
$json = @($out) | ConvertTo-Json -Compress -Depth 3
$dest = Join-Path $PSScriptRoot 'data.js'
[IO.File]::WriteAllText($dest, "window.ALBUMS=$json;", (New-Object Text.UTF8Encoding $false))
Write-Host "data.js aggiornato: $i dischi ($([math]::Round((Get-Item $dest).Length / 1MB, 1)) MB)"
