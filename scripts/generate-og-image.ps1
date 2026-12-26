$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$root = Split-Path -Parent $PSScriptRoot
$logoPath = Join-Path $root 'public\logo.png'
$outputPath = Join-Path $root 'public\og-playforge.png'
$renderWidth = 2400
$renderHeight = 1260
$format = [System.Drawing.Imaging.PixelFormat]::Format32bppArgb
$bitmap = [System.Drawing.Bitmap]::new($renderWidth, $renderHeight, $format)
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$graphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$graphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$graphics.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit

$background = [System.Drawing.Rectangle]::new(0, 0, $renderWidth, $renderHeight)
$backgroundBrush = [System.Drawing.Drawing2D.LinearGradientBrush]::new(
  $background,
  [System.Drawing.Color]::FromArgb(255, 7, 9, 20),
  [System.Drawing.Color]::FromArgb(255, 15, 10, 31),
  0
)
$graphics.FillRectangle($backgroundBrush, $background)

$glowPath = [System.Drawing.Drawing2D.GraphicsPath]::new()
$glowPath.AddEllipse(790, 18, 820, 820)
$glowBrush = [System.Drawing.Drawing2D.PathGradientBrush]::new($glowPath)
$glowBrush.CenterColor = [System.Drawing.Color]::FromArgb(50, 100, 54, 220)
$glowBrush.SurroundColors = [System.Drawing.Color[]]@([System.Drawing.Color]::FromArgb(0, 100, 54, 220))
$graphics.FillPath($glowBrush, $glowPath)

$logo = [System.Drawing.Image]::FromFile($logoPath)
$logoBounds = [System.Drawing.Rectangle]::new(1010, 54, 380, 380)
$logoClip = [System.Drawing.Drawing2D.GraphicsPath]::new()
$logoClip.AddEllipse($logoBounds)
$graphicsState = $graphics.Save()
$graphics.SetClip($logoClip)
$graphics.DrawImage($logo, $logoBounds)
$graphics.Restore($graphicsState)

$centered = [System.Drawing.StringFormat]::new()
$centered.Alignment = [System.Drawing.StringAlignment]::Center
$centered.LineAlignment = [System.Drawing.StringAlignment]::Near
$titleFont = [System.Drawing.Font]::new('Arial', 128, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$subtitleFont = [System.Drawing.Font]::new('Arial', 60, [System.Drawing.FontStyle]::Regular, [System.Drawing.GraphicsUnit]::Pixel)
$taglineFont = [System.Drawing.Font]::new('Arial', 40, [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
$titleBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 248, 247, 255))
$subtitleBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 205, 200, 224))
$taglineBrush = [System.Drawing.SolidBrush]::new([System.Drawing.Color]::FromArgb(255, 190, 156, 255))
$separator = [char]0x00B7
$graphics.DrawString('PlayForge Hub', $titleFont, $titleBrush, [System.Drawing.RectangleF]::new(0, 520, $renderWidth, 170), $centered)
$graphics.DrawString("Indie Developer Games $separator Web Arcade", $subtitleFont, $subtitleBrush, [System.Drawing.RectangleF]::new(0, 704, $renderWidth, 100), $centered)
$graphics.DrawString("FREE GAMES $separator MOBILE & PC $separator SUBMIT YOUR GAME", $taglineFont, $taglineBrush, [System.Drawing.RectangleF]::new(0, 818, $renderWidth, 90), $centered)

$final = [System.Drawing.Bitmap]::new(1200, 630, $format)
$final.SetResolution(192, 192)
$finalGraphics = [System.Drawing.Graphics]::FromImage($final)
$finalGraphics.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$finalGraphics.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$finalGraphics.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
$finalGraphics.DrawImage($bitmap, [System.Drawing.Rectangle]::new(0, 0, 1200, 630))
$final.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)

$finalGraphics.Dispose()
$final.Dispose()
$logo.Dispose()
$centered.Dispose()
$titleFont.Dispose()
$subtitleFont.Dispose()
$taglineFont.Dispose()
$titleBrush.Dispose()
$subtitleBrush.Dispose()
$taglineBrush.Dispose()
$glowBrush.Dispose()
$glowPath.Dispose()
$logoClip.Dispose()
$backgroundBrush.Dispose()
$graphics.Dispose()
$bitmap.Dispose()

Write-Output "Generated $outputPath (1200x630 PNG)"