# Presses one media key (next, previous or play/pause).
Add-Type -Namespace Glow -Name Keys -MemberDefinition '[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint flags, System.UIntPtr extra);'
$key = [byte][int]$env:GLOW_KEY
[Glow.Keys]::keybd_event($key, 0, 0, [UIntPtr]::Zero)
[Glow.Keys]::keybd_event($key, 0, 2, [UIntPtr]::Zero)
