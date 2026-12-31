param([string]$Lyrics, [switch]$Demo, [switch]$Smoke)
$ErrorActionPreference = 'Stop'
$utf = [Text.UTF8Encoding]::new($false)
$dir = Join-Path ([IO.Path]::GetTempPath()) ('Glowline-' + [guid]::NewGuid())
$null = [IO.Directory]::CreateDirectory($dir)
$file = Join-Path $dir 'session.txt'
function Decode-Field($value) {
    ([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String($value)) -replace '[\r\n]+',' ')
}
function Read-Cues($path) {
    if (!$path -or !(Test-Path -LiteralPath $path -PathType Leaf)) { return '' }
    if ((Get-Item -LiteralPath $path).Length -gt 2000000) { throw 'LRC exceeds 2 MB' }
    $offset = 0
    $rows = foreach ($line in [IO.File]::ReadAllLines($path, $utf)) {
        if ($line -match '^\[offset:([+-]?\d+)\]') { $offset = [int]$Matches[1]; continue }
        if ($line -notmatch '^((?:\[\d{1,4}:[0-5]?\d(?:\.\d{1,3})?\])+)(.*)$') { continue }
        $tags = $Matches[1]
        $words = ($Matches[2] -replace '<\d+:\d+(?:\.\d+)?>','').Trim()
        foreach ($m in [regex]::Matches($tags,'\[(\d+):(\d+)(?:\.(\d+))?\]')) {
            $ms = [long]$m.Groups[1].Value * 60000 + [int]$m.Groups[2].Value * 1000 + [int]$m.Groups[3].Value.PadRight(3,'0')
            [pscustomobject]@{ms=$ms; text=$words}
        }
    }
    $out = [Text.StringBuilder]::new()
    foreach ($row in ($rows | Sort-Object ms)) {
        $null = $out.Append([Math]::Max([long]0, [long]($row.ms-$offset))).Append([char]10).Append($row.text).Append([char]10)
    }
    $out.ToString()
}
function Save-Frame($pos,$duration,$title,$artist,$cues) {
    $packet = "$pos`n$duration`n$title`n$artist`n$cues"
    $tmp = "$file.tmp"
    [IO.File]::WriteAllText($tmp,$packet,$utf)
    try {
        if ([IO.File]::Exists($file)) { [IO.File]::Replace($tmp,$file,"$file.old") }
        else { [IO.File]::Move($tmp,$file) }
    } catch [IO.IOException] { }
}
try {
    $app = Start-Process -FilePath (Join-Path $PSScriptRoot 'Glowline.exe') -WorkingDirectory $dir -PassThru
    if ($Demo -or $Smoke) {
        $cues = Read-Cues (Join-Path $PSScriptRoot 'demo.lrc')
        $clock = [Diagnostics.Stopwatch]::StartNew()
        while (!$app.HasExited) {
            Save-Frame ($clock.ElapsedMilliseconds % 12000) 12000 'Glowline' 'Demo' $cues
            if ($Smoke) {
                $app.Refresh()
                if ($clock.ElapsedMilliseconds -gt 15000) { throw 'Window startup timeout' }
                if ($app.MainWindowHandle -ne 0 -and $app.Responding -and $clock.ElapsedMilliseconds -gt 3500) {
                    $data = [IO.File]::ReadAllLines($file,$utf)
                    if ([long]$data[0] -lt 1 -or $data[4] -ne '0' -or $data[6] -ne '2300' -or $data[8] -ne '4900') { throw 'Invalid demo timeline' }
                    Write-Output "Native window responding, demo timestamp $($data[0])"
                    $null = $app.CloseMainWindow()
                    if (!$app.WaitForExit(5000)) { throw 'Window shutdown timeout' }
                    if ($app.ExitCode -ne 0) { throw "Exit $($app.ExitCode)" }
                    return
                }
            }
            Start-Sleep -Milliseconds 100
        }
        if ($Smoke) { throw "Window closed early: $($app.ExitCode)" }
    } else {
        $script:trackId = ''
        $script:first = ''
        $script:cues = ''
        function Out-Line($line) {
            if ($app.HasExited) { throw 'Window closed' }
            $fields = $line.Split('|')
            if ($fields[0] -ne 'ok') {
                Save-Frame 0 0 'Spotify / Apple Music' '' ''
                return
            }
            $title = Decode-Field $fields[4]
            $artist = Decode-Field $fields[5]
            $id = $fields[4..7] -join '|'
            if ($script:trackId -ne $id) {
                $script:trackId = $id
                if (!$script:first) { $script:first = $id }
                $name = "$artist - $title" -replace '[\\/:*?"<>|]', '_'
                $path = Join-Path $PSScriptRoot "$name.lrc"
                if ($Lyrics -and $id -eq $script:first) { $path = $Lyrics }
                $script:cues = Read-Cues $path
            }
            Save-Frame $fields[2] $fields[3] $title $artist $script:cues
        }
        . (Join-Path $PSScriptRoot 'media.ps1')
    }
} finally {
    if ($Smoke -and $app -and !$app.HasExited) { $app.Kill() }
    foreach ($p in @($file, "$file.tmp", "$file.old")) { if ([IO.File]::Exists($p)) { [IO.File]::Delete($p) } }
    [IO.Directory]::Delete($dir)
}
