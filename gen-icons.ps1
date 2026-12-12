# gen-icons.ps1 - PWA rasmlarini yaratish (Windows PowerShell)
Add-Type -AssemblyName System.Drawing

$bg = [System.Drawing.Color]::FromArgb(255, 15, 12, 10)
$orange = [System.Drawing.Color]::FromArgb(255, 255, 90, 31)
$orangeLight = [System.Drawing.Color]::FromArgb(255, 255, 138, 43)
$dark = [System.Drawing.Color]::FromArgb(255, 26, 15, 6)

function New-Icon($size, $path, $maskable) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::AntiAliasGridFit
    $g.Clear($bg)

    $badge = if ($maskable) { [int]($size * 0.62) } else { [int]($size * 0.74) }
    $bx = [int](($size - $badge) / 2)
    $by = $bx

    # orange badge
    $brush = New-Object System.Drawing.SolidBrush $orange
    $g.FillRectangle($brush, $bx, $by, $badge, $badge)
    # lighter top band
    $bandH = [int]($badge * 0.4)
    $brush2 = New-Object System.Drawing.SolidBrush $orangeLight
    $g.FillRectangle($brush2, $bx, $by, $badge, $bandH)

    # letter P
    $font = New-Object System.Drawing.Font 'Arial', ([int]($badge * 0.66)), ([System.Drawing.FontStyle]::Bold)
    $sf = New-Object System.Drawing.StringFormat
    $sf.Alignment = [System.Drawing.StringAlignment]::Center
    $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
    $darkBrush = New-Object System.Drawing.SolidBrush $dark
    $rect = New-Object System.Drawing.RectangleF $bx, $by, $badge, $badge
    $g.DrawString('P', $font, $darkBrush, $rect, $sf)

    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose()
    $bmp.Dispose()
    Write-Host "yaratildi: $path"
}

New-Icon 192 'public\icons\icon-192.png' $false
New-Icon 512 'public\icons\icon-512.png' $false
New-Icon 512 'public\icons\icon-512-maskable.png' $true

# favicon.ico (32x32)
$bmp = New-Object System.Drawing.Bitmap 64, 64
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear($bg)
$badge = 48; $bx = 8; $by = 8
$brush = New-Object System.Drawing.SolidBrush $orange
$g.FillRectangle($brush, $bx, $by, $badge, $badge)
$font = New-Object System.Drawing.Font 'Arial', 32, ([System.Drawing.FontStyle]::Bold)
$sf = New-Object System.Drawing.StringFormat
$sf.Alignment = [System.Drawing.StringAlignment]::Center
$sf.LineAlignment = [System.Drawing.StringAlignment]::Center
$darkBrush = New-Object System.Drawing.SolidBrush $dark
$rect = New-Object System.Drawing.RectangleF $bx, $by, $badge, $badge
$g.DrawString('P', $font, $darkBrush, $rect, $sf)
$icon = [System.Drawing.Icon]::FromHandle($bmp.GetHicon())
$fs = [System.IO.File]::Create((Resolve-Path '.').Path + '\public\favicon.ico')
$icon.Save($fs)
$fs.Close()
$g.Dispose(); $bmp.Dispose()
Write-Host "yaratildi: public\favicon.ico"
Write-Host "Tayyor!"
