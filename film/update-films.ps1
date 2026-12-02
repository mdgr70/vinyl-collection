# Rigenera data.js della sezione Film a partire dall'export CSV di MovieBuddy.
# (Locandine e pagine Wikipedia vengono recuperate dal browser di chi visita il sito, tramite il codice IMDb.)
# Uso:  powershell -ExecutionPolicy Bypass -File update-films.ps1 [-Csv "percorso\MovieBuddy.csv"]
param([string]$Csv = "$env:USERPROFILE\Downloads\MovieBuddy.csv")

if (-not (Test-Path $Csv)) { Write-Error "CSV non trovato: $Csv"; exit 1 }
$rows = Import-Csv $Csv -Encoding UTF8
$i = 0
$out = foreach ($x in $rows) {
  $i++
  [ordered]@{
    id = $i; t = $x.Title; ot = $x.'Original Title'; y = $x.'Release Year'; rd = $x.'Release Date'
    rt = $x.Runtime; g = $x.Genres; d = $x.Directors; w = $x.Writers; c = $x.Cast; s = $x.Summary
    ct = $x.'Content Type'; cat = $x.Category; se = $x.'Number Of Seasons'; net = $x.'TV Networks'; cr = $x.'TV Creators'
    lang = $x.Languages; fr = $x.'Film Rating'; imdb = $x.'IMDB ID'; yt = $x.'Trailer YouTube ID'
    da = $x.'Date Added'; img = $x.'Uploaded Image URL'
  }
}
$json = @($out) | ConvertTo-Json -Compress -Depth 3
$dest = Join-Path $PSScriptRoot 'data.js'
[IO.File]::WriteAllText($dest, "window.FILMS=$json;", (New-Object Text.UTF8Encoding $false))
Write-Host "data.js aggiornato: $i titoli ($([math]::Round((Get-Item $dest).Length / 1KB)) KB)"
