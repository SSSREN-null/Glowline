# Resolve a recording to a single credited artist and a single Spotify profile.
$ErrorActionPreference='Stop'
function Fetch($url) {
    $resp=Invoke-WebRequest -UseBasicParsing -Uri $url -TimeoutSec 6 -UserAgent 'Glowline/1.25 (Windows desktop music display)'
    [Text.Encoding]::UTF8.GetString($resp.RawContentStream.ToArray()) | ConvertFrom-Json
}
function Norm([string]$s) { ($s.Normalize().Trim() -replace '\s+',' ').ToLowerInvariant() }
function Quote-Field($s) { '"'+$s.Replace('\','\\').Replace('"','\"')+'"' }
function Resolve-Artist($title,$artist) {
    $name=($artist -split ', |; | & | feat\. | ft\. ',2)[0]
    $q='recording:'+ (Quote-Field $title)+' AND artist:'+(Quote-Field $name)
    $result=Fetch ('https://musicbrainz.org/ws/2/recording?fmt=json&limit=50&query='+[Uri]::EscapeDataString($q))
    $ids=@{}
    foreach ($r in $result.recordings) {
        if ((Norm $r.title) -ne (Norm $title) -or !$r.'artist-credit') {continue}
        $credit=$r.'artist-credit'[0]
        foreach ($candidate in @($credit.name,$credit.artist.name)) {
            if (!$candidate) {continue}
            $pattern='^'+[regex]::Escape((Norm $candidate))+'($|, |; | & | feat\. | ft\. )'
            if ((Norm $artist) -match $pattern) {$ids[$credit.artist.id]=$true}
        }
    }
    if ($ids.Count -ne 1) {return}
    $mbid=@($ids.Keys)[0]
    if ($mbid -notmatch '^[a-f0-9-]{36}$') {return}
    Start-Sleep -Milliseconds 1100
    $info=Fetch "https://musicbrainz.org/ws/2/artist/${mbid}?inc=url-rels&fmt=json"
    $links=@{}
    foreach ($rel in $info.relations) {
        if ($rel.url.resource -match '^https://open\.spotify\.com/artist/([A-Za-z0-9]{22})/?(\?.*)?$') {$links[$Matches[1]]=$true}
    }
    if ($links.Count -eq 1) {return @($links.Keys)[0]}
}
function Portrait($id) {
    $meta=Fetch ('https://open.spotify.com/oembed?url='+[Uri]::EscapeDataString("https://open.spotify.com/artist/$id"))
    if ($meta.thumbnail_url -notmatch '^https://(i\.scdn\.co|image-cdn-[a-z0-9-]+\.spotifycdn\.com)/image/[a-z0-9]+$') {return}
    $res=Invoke-WebRequest -UseBasicParsing -TimeoutSec 6 -MaximumRedirection 0 -Uri $meta.thumbnail_url
    if ($res.RawContentLength -gt 5242880) {return}
    Add-Type -AssemblyName System.Drawing
    $mem=$res.RawContentStream
    $mem.Position=0
    $image=[Drawing.Image]::FromStream($mem)
    $bmp=[Drawing.Bitmap]::new(256,256)
    $g=[Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode=[Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $scale=256.0/[Math]::Max($image.Width,$image.Height)
    $w=[int]($scale*$image.Width); $h=[int]($scale*$image.Height)
    $g.DrawImage($image,[int]((256-$w)/2),[int]((256-$h)/2),$w,$h)
    $g.Dispose()
    $lock=$bmp.LockBits([Drawing.Rectangle]::new(0,0,256,256),[Drawing.Imaging.ImageLockMode]::ReadOnly,[Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $rgba=New-Object byte[] 262144
    [Runtime.InteropServices.Marshal]::Copy($lock.Scan0,$rgba,0,262144)
    $bmp.UnlockBits($lock)
    $bmp.Dispose();$image.Dispose();$mem.Dispose()
    [Console]::Out.WriteLine($id+'|'+[Convert]::ToBase64String($rgba))
}
try {
    $id=Resolve-Artist $env:GLOW_TITLE $env:GLOW_ARTIST
    if ($id) {Portrait $id}
} catch {exit 1}
