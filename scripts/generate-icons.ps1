# Rebuild the Windows icon and PNG previews from the geometry in Assets/glint.svg.
# Requires Windows and WPF; no external graphics dependencies.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName PresentationCore, WindowsBase
$assetDirectory = Join-Path (Split-Path -Parent $PSScriptRoot) 'src\Glint.App\Assets'
$previewDirectory = Join-Path (Split-Path -Parent $PSScriptRoot) 'artifacts\icon-previews'
New-Item -ItemType Directory -Path $previewDirectory -Force | Out-Null
$svgPath = Join-Path $assetDirectory 'glint.svg'
[xml]$svg = Get-Content -Raw -LiteralPath $svgPath
$namespace = New-Object System.Xml.XmlNamespaceManager($svg.NameTable)
$namespace.AddNamespace('s', 'http://www.w3.org/2000/svg')
$paths = $svg.SelectNodes('/s:svg/s:path', $namespace)
$culture = [System.Globalization.CultureInfo]::InvariantCulture
function Number([string]$value) { [single]::Parse($value, $culture) }
function Render-Icon([int]$size) {
    $scale = 4
    $visual = [System.Windows.Media.DrawingVisual]::new()
    $context = $visual.RenderOpen()
    $factor = $size * $scale / 64.0
    $context.PushTransform([System.Windows.Media.ScaleTransform]::new($factor, $factor))
    foreach ($path in $paths) {
        if ($path.fill -match '^url\(#(\w+)\)$') {
            $gradient = $svg.SelectSingleNode("//s:linearGradient[@id='$($Matches[1])']", $namespace)
            $brush = [System.Windows.Media.LinearGradientBrush]::new()
            $brush.StartPoint = [System.Windows.Point]::new((Number $gradient.x1), (Number $gradient.y1))
            $brush.EndPoint = [System.Windows.Point]::new((Number $gradient.x2), (Number $gradient.y2))
            foreach ($stop in $gradient.stop) {
                $brush.GradientStops.Add([System.Windows.Media.GradientStop]::new(
                    [System.Windows.Media.ColorConverter]::ConvertFromString($stop.'stop-color'), (Number $stop.offset)))
            }
        } else {
            $brush = [System.Windows.Media.SolidColorBrush]::new([System.Windows.Media.ColorConverter]::ConvertFromString($path.fill))
        }
        if ($path.opacity) { $brush.Opacity = Number $path.opacity }
        $context.DrawGeometry($brush, $null, [System.Windows.Media.Geometry]::Parse($path.d))
    }
    $context.Pop()
    $context.Close()
    $large = [System.Windows.Media.Imaging.RenderTargetBitmap]::new($size*$scale, $size*$scale, 96, 96, [System.Windows.Media.PixelFormats]::Pbgra32)
    $large.Render($visual)
    $bitmap = [System.Windows.Media.Imaging.TransformedBitmap]::new($large, [System.Windows.Media.ScaleTransform]::new(1/$scale, 1/$scale))
    $encoder = [System.Windows.Media.Imaging.PngBitmapEncoder]::new()
    $encoder.Frames.Add([System.Windows.Media.Imaging.BitmapFrame]::Create($bitmap))
    $stream = [System.IO.MemoryStream]::new()
    try { $encoder.Save($stream); return ,$stream.ToArray() }
    finally { $stream.Dispose() }
}
$sizes = @(16, 20, 24, 32, 40, 48, 64, 128, 256)
$frames = @($sizes | ForEach-Object { ,(Render-Icon $_) })
$iconStream = [System.IO.File]::Create((Join-Path $assetDirectory 'glint.ico'))
$writer = [System.IO.BinaryWriter]::new($iconStream)
try {
    $writer.Write([uint16]0); $writer.Write([uint16]1); $writer.Write([uint16]$sizes.Count)
    $offset = 6 + 16 * $sizes.Count
    for ($index = 0; $index -lt $sizes.Count; $index++) {
        $dimension = if ($sizes[$index] -eq 256) { 0 } else { $sizes[$index] }
        $writer.Write([byte]$dimension); $writer.Write([byte]$dimension)
        $writer.Write([byte]0); $writer.Write([byte]0)
        $writer.Write([uint16]1); $writer.Write([uint16]32)
        $writer.Write([uint32]$frames[$index].Length); $writer.Write([uint32]$offset)
        $offset += $frames[$index].Length
    }
    foreach ($frame in $frames) { $writer.Write([byte[]]$frame) }
} finally { $writer.Dispose() }
[System.IO.File]::WriteAllBytes((Join-Path $assetDirectory 'glint.png'), (Render-Icon 512))
[System.IO.File]::WriteAllBytes((Join-Path $previewDirectory 'glint-preview.png'), (Render-Icon 160))
[System.IO.File]::WriteAllBytes((Join-Path $previewDirectory 'glint-16.png'), $frames[0])
Write-Output "Generated glint.ico ($($sizes -join ', ') px) and glint.png; previews: artifacts/icon-previews"
