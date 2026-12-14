param(
    [Parameter(Mandatory)]
    [psobject]$Release
)

$ErrorActionPreference = 'Stop'
$tag = $Release.tag_name
if ($Release.draft -or $Release.prerelease -or $tag -cnotmatch '\Av[0-9]+\.[0-9]+\.[0-9]+\z') {
    throw 'Expected a published stable Glint release.'
}

$assets = $Release.assets | Where-Object state -eq 'uploaded'
$package = $assets | Where-Object name -ceq 'Glint-win-x64.zip'
if (-not $package -or $package.size -le 0 -or $package.digest -notmatch '\Asha256:[a-f0-9]{64}\z') {
    throw "Release $tag must have Glint-win-x64.zip with a size and SHA-256 digest."
}
if (-not ($assets | Where-Object name -ceq 'SHA256SUMS.txt')) {
    throw "Release $tag must have SHA256SUMS.txt."
}

$size = [Math]::Round($package.size / 1MB)
$digest = $package.digest.Substring('sha256:'.Length)
$checksum = @"
<code class="mono checksum-value" id="shaValue">$digest</code>
        <button class="checksum-copy" id="shaCopy" type="button">复制</button>
"@

$releasesUrl = 'https://github.com/VieVibe/Glint/releases'
$template = Get-Content -Raw -Encoding utf8 -LiteralPath (Join-Path $PSScriptRoot '../website/index.html')
# Pin every release link so a later publish cannot change the package behind this digest.
$template.Replace("$releasesUrl/latest/download/", "$releasesUrl/download/$tag/").
    Replace("href=`"$releasesUrl/latest`"", "href=`"$releasesUrl/tag/$tag`"").
    Replace('<!-- release-tag -->', " · $tag").
    Replace('<!-- release-size -->', " · 约 $size MiB").
    Replace('<!-- release-checksum -->', $checksum)
