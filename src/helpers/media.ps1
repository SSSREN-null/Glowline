# Prints what Spotify is playing, at short intervals, using the Windows media controls.
$ErrorActionPreference = 'Stop'
function Out-Line($text) { [Console]::Out.WriteLine($text); [Console]::Out.Flush() }
function B64($text) { [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes([string]$text)) }
function Send-WindowTitle {
    $caption=Get-Process -Name Spotify -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowTitle -like '* - *' } | Select-Object -First 1 -ExpandProperty MainWindowTitle
    if ($caption) {
        $parts=$caption -split ' - ',2
        Out-Line ('window|{0}|{1}' -f (B64 $parts[1]),(B64 $parts[0]))
    } else {Out-Line 'none'}
}
try {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
        $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and
        $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' })[0]
    function Await($op, $type) {
        $task = $asTask.MakeGenericMethod($type).Invoke($null, @($op))
        if (-not $task.Wait(2500)) {throw 'Media request timed out'}
        $task.Result
    }
    $managerType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionManager,Windows.Media.Control,ContentType=WindowsRuntime]
    $propsType = [Windows.Media.Control.GlobalSystemMediaTransportControlsSessionMediaProperties,Windows.Media.Control,ContentType=WindowsRuntime]
    $manager = Await ($managerType::RequestAsync()) $managerType
} catch {
    foreach ($attempt in 1..8) { Send-WindowTitle; Start-Sleep -Milliseconds 850 }
    exit 1
}
# Only read artwork supplied locally by the active Windows session.
function Read-Cover($thumb) {
    if (-not $thumb) { return }
    try {
        Add-Type -AssemblyName System.Drawing
        $streamType=[Windows.Storage.Streams.IRandomAccessStreamWithContentType,Windows.Storage.Streams,ContentType=WindowsRuntime]
        $stream=Await ($thumb.OpenReadAsync()) $streamType
        # PowerShell sees the WinRT stream as a bare COM object, so its methods are reached through .NET.
        $inputType=[Windows.Storage.Streams.IInputStream,Windows.Storage.Streams,ContentType=WindowsRuntime]
        $method=[System.IO.WindowsRuntimeStreamExtensions].GetMethod('AsStreamForRead',[Type[]]@($inputType))
        $net=$method.Invoke($null,[object[]]@($stream))
        $memory=[System.IO.MemoryStream]::new()
        $net.CopyTo($memory)
        if ($memory.Length -le 0 -or $memory.Length -gt 5242880) {return}
        $memory.Position=0
        $image=[Drawing.Image]::FromStream($memory)
        # Keep the regular overlay bitmap small. Send one lossless high-resolution image
        # only once per track, and only when Windows provides extra detail.
        $side=[Math]::Min(1024,[Math]::Min($image.Width,$image.Height))
        $x=[int](($image.Width-[Math]::Min($image.Width,$image.Height))/2)
        $y=[int](($image.Height-[Math]::Min($image.Width,$image.Height))/2)
        $edge=[Math]::Min($image.Width,$image.Height)
        $bmp=[Drawing.Bitmap]::new(256,256)
        $g=[Drawing.Graphics]::FromImage($bmp)
        $g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
        $g.PixelOffsetMode=[Drawing.Drawing2D.PixelOffsetMode]::HighQuality
        $g.DrawImage($image,[Drawing.Rectangle]::new(0,0,256,256),$x,$y,$edge,$edge,[Drawing.GraphicsUnit]::Pixel)
        $g.Dispose()
        $lock=$bmp.LockBits([Drawing.Rectangle]::new(0,0,256,256),[Drawing.Imaging.ImageLockMode]::ReadOnly,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
        $rgba=New-Object byte[] 262144
        [Runtime.InteropServices.Marshal]::Copy($lock.Scan0,$rgba,0,262144)
        $bmp.UnlockBits($lock)
        $result=[Convert]::ToBase64String($rgba)
        if ($side -gt 256) {
            try {
                $large=[Drawing.Bitmap]::new($side,$side)
                $draw=[Drawing.Graphics]::FromImage($large)
                $draw.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
                $draw.PixelOffsetMode=[Drawing.Drawing2D.PixelOffsetMode]::HighQuality
                $draw.DrawImage($image,[Drawing.Rectangle]::new(0,0,$side,$side),$x,$y,$edge,$edge,[Drawing.GraphicsUnit]::Pixel)
                $draw.Dispose()
                $png=[System.IO.MemoryStream]::new()
                $large.Save($png,[Drawing.Imaging.ImageFormat]::Png)
                $result+='|'+[Convert]::ToBase64String($png.ToArray())
            } catch { } # The overlay bitmap remains a usable fallback.
        }
        $result
    } catch {return} finally {
        foreach ($o in @($draw,$large,$png,$g,$bmp,$image,$memory,$net,$stream)) {if ($o) {try {$o.Dispose()} catch {}}}
    }
}
$coverKey=''
$tries=0
while ($true) {
    try {
        $s = $manager.GetSessions() | Where-Object { $_.SourceAppUserModelId -match 'Spotify|AppleMusic' } |
            Sort-Object { 2*[int]([string]$_.GetPlaybackInfo().PlaybackStatus -ne 'Playing') + [int]($_.SourceAppUserModelId -notmatch 'Spotify') } | Select-Object -First 1
        if (-not $s) {
            $coverKey=''; Send-WindowTitle
        } else {
            $info = $s.GetPlaybackInfo()
            $playing = [string]$info.PlaybackStatus -eq 'Playing'
            $rate=1.0
            try {
                $reportedRate=[double]$info.PlaybackRate
                if ($reportedRate -ge 0.25 -and $reportedRate -le 4) { $rate=$reportedRate }
            } catch { }
            $source = if ($s.SourceAppUserModelId -match 'Spotify') {'spotify'} else {'apple'}
            $props = Await ($s.TryGetMediaPropertiesAsync()) $propsType
            $artist = [string]$props.Artist
            # Apple Music puts 'Artist <long dash> Album' in the artist field.
            if ($s.SourceAppUserModelId -like '*AppleMusic*') { $artist = ($artist -split (' ' + [char]0x2014 + ' '))[0] }
            if (-not $artist) { $artist=[string]$props.AlbumArtist }
            $pos=0; $duration=0
            try {
                $line=$s.GetTimelineProperties()
                $duration=[long]$line.EndTime.TotalMilliseconds
                $pos=$line.Position.TotalMilliseconds
                $age=([DateTimeOffset]::Now-$line.LastUpdatedTime).TotalMilliseconds
                if ($playing -and $age -gt 0 -and $age -lt 86400000) { $pos+=$age*$rate }
                if ($duration -gt 0) { $pos=[Math]::Min([double]$pos,[double]$duration) }
            } catch {}
            $stamp=[DateTimeOffset]::UtcNow.ToUnixTimeMilliseconds()
            $key=('{0}|{1}|{2}|{3}' -f (B64 $props.Title),(B64 $artist),(B64 $props.AlbumTitle),$source)
            Out-Line ('ok|{0}|{1}|{2}|{3}|{4}|{5}' -f [int]$playing,[long]$pos,$duration,$key,[int]($rate*1000),$stamp)
            if ($coverKey -ne $key) {$coverKey=$key;$tries=0}
            if ($tries -lt 3) {
                $tries++
                $art=Read-Cover $props.Thumbnail
                if ($art) {Out-Line ('art|'+$key+'|'+$art);$tries=3}
            }
        }
    } catch {
        $coverKey=''; Send-WindowTitle
    }
    Start-Sleep -Milliseconds 350
}
