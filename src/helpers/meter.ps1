# Prints a 0..1 beat brightness from the peak level of the Spotify / Apple Music audio sessions.
# It reads peak levels only and never records audio.
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Runtime.InteropServices;
namespace Glow {
  [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumerator { }
  [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDeviceEnumerator {
    int EnumAudioEndpoints();
    [PreserveSig] int GetDefaultAudioEndpoint(int flow, int role, out IMMDevice device);
  }
  [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IMMDevice {
    [PreserveSig] int Activate(ref Guid iid, int context, IntPtr p, [MarshalAs(UnmanagedType.IUnknown)] out object obj);
  }
  [Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioSessionManager2 {
    int GetAudioSessionControl();
    int GetSimpleAudioVolume();
    [PreserveSig] int GetSessionEnumerator(out IAudioSessionEnumerator sessions);
  }
  [Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioSessionEnumerator {
    [PreserveSig] int GetCount(out int count);
    [PreserveSig] int GetSession(int index, [MarshalAs(UnmanagedType.IUnknown)] out object session);
  }
  [Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioSessionControl2 {
    int M3(); int M4(); int M5(); int M6(); int M7(); int M8(); int M9(); int M10(); int M11(); int M12(); int M13();
    [PreserveSig] int GetProcessId(out uint pid);
  }
  [Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IAudioMeterInformation { [PreserveSig] int GetPeakValue(out float peak); }

  public static class Meter {
    static List<IAudioMeterInformation> meters = new List<IAudioMeterInformation>();
    public static int Refresh() {
      meters.Clear();
      var devices = (IMMDeviceEnumerator)new Enumerator();
      IMMDevice device;
      if (devices.GetDefaultAudioEndpoint(0, 1, out device) < 0) return 0;
      var iid = typeof(IAudioSessionManager2).GUID;
      object manager;
      if (device.Activate(ref iid, 23, IntPtr.Zero, out manager) < 0) return 0;
      IAudioSessionEnumerator sessions;
      if (((IAudioSessionManager2)manager).GetSessionEnumerator(out sessions) < 0) return 0;
      int count;
      sessions.GetCount(out count);
      for (int i = 0; i < count; i++) {
        object session;
        if (sessions.GetSession(i, out session) < 0) continue;
        uint pid;
        if (((IAudioSessionControl2)session).GetProcessId(out pid) < 0 || pid == 0) continue;
        try {
          var name = Process.GetProcessById((int)pid).ProcessName.ToLowerInvariant();
          if (name == "spotify" || name == "applemusic") meters.Add((IAudioMeterInformation)session);
        } catch (ArgumentException) { }
      }
      return meters.Count;
    }
    public static float Peak() {
      float max = 0;
      foreach (var m in meters) { float p; if (m.GetPeakValue(out p) >= 0 && p > max) max = p; }
      return max;
    }
  }
}
'@
$mean = 0.0; $pulse = 0.0; $next = [DateTime]::MinValue
$clock = [Diagnostics.Stopwatch]::StartNew()
while ($true) {
    try {
        if ([DateTime]::Now -ge $next) {
            $found = [Glow.Meter]::Refresh()
            $next = [DateTime]::Now.AddSeconds($(if ($found) { 6 } else { 2 }))
        }
        $peak = [Glow.Meter]::Peak()
    } catch { $peak = 0; $next = [DateTime]::Now.AddSeconds(2) }
    $dt = [Math]::Min($clock.Elapsed.TotalSeconds, 0.1); $clock.Restart()
    $hit = [Math]::Max(0.0, [Math]::Min(1.0, ($peak - $mean * 1.12) / ($mean + 0.045)))
    $mean += ($peak - $mean) * (1 - [Math]::Exp(-$dt / 0.23))
    $pulse = [Math]::Max($hit, $pulse * [Math]::Exp(-$dt / 0.145))
    [Console]::Out.WriteLine($pulse.ToString('0.###', [Globalization.CultureInfo]::InvariantCulture))
    [Console]::Out.Flush()
    Start-Sleep -Milliseconds 25
}
