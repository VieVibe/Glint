$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$renderer = Join-Path $root 'scripts/render-website.ps1'
$releasesUrl = 'https://github.com/VieVibe/Glint/releases'
$digest = 'a' * 64
$release = [pscustomobject]@{
    tag_name = 'v1.2.3'
    draft = $false
    prerelease = $false
    assets = @(
        [pscustomobject]@{ name = 'Glint-win-x64.zip'; state = 'uploaded'; size = 81MB; digest = "sha256:$digest" }
        [pscustomobject]@{ name = 'SHA256SUMS.txt'; state = 'uploaded' }
    )
}

if (-not (Test-Path -LiteralPath $renderer)) { throw 'Website release rendering is missing.' }
$html = & $renderer -Release $release
$packageLink = 'href="' + "$releasesUrl/download/v1.2.3/Glint-win-x64.zip" + '"'
if ([regex]::Matches($html, [regex]::Escape($packageLink)).Count -ne 2) {
    throw 'Both download buttons must point to the package for the rendered version.'
}
foreach ($expected in @("$releasesUrl/tag/v1.2.3", "$releasesUrl/download/v1.2.3/SHA256SUMS.txt", '最新稳定版 · v1.2.3', 'Glint-win-x64.zip · 约 81 MiB', $digest)) {
    if (-not $html.Contains($expected)) { throw "Rendered site is missing: $expected" }
}
if ($html.Contains('/releases/latest/download/')) { throw 'Rendered links must stay paired with the rendered digest.' }

$source = Get-Content -Raw -LiteralPath (Join-Path $root 'website/index.html')
$fallbackLink = 'href="' + "$releasesUrl/latest/download/Glint-win-x64.zip" + '"'
if ([regex]::Matches($source, [regex]::Escape($fallbackLink)).Count -ne 2) {
    throw 'Both download buttons must work in an unrendered site preview.'
}

$release.assets = @($release.assets[1])
try {
    $null = & $renderer -Release $release
} catch {
    if ($_.Exception.Message -notlike '*Glint-win-x64.zip*') { throw }
    Write-Output 'Website release checks passed.'
    return
}
throw 'Rendering must fail when the package is missing.'
