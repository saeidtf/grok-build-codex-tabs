'use strict';

const {execFile} = require('node:child_process');
const path = require('node:path');
const {promisify} = require('node:util');
const run = promisify(execFile);

// Ask Windows Restart Manager only which process holds this one local lock.
// The fixed command never evaluates the path as PowerShell or stops an application.
const query = String.raw`
$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;

[assembly: DefaultDllImportSearchPaths(DllImportSearchPath.System32)]
public static class CodexLock {
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
  struct App {
    public uint pid;
    public System.Runtime.InteropServices.ComTypes.FILETIME start;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst=256)] public string name;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst=64)] public string service;
    public uint type, status, session, restartable;
  }
  const string dll = "rstrtmgr.dll";
  [DllImport(dll, CharSet=CharSet.Unicode)]
  static extern int RmStartSession(out uint handle, uint flags, StringBuilder key);
  [DllImport(dll, CharSet=CharSet.Unicode)]
  static extern int RmRegisterResources(uint handle, uint count, string[] files,
    uint appCount, IntPtr apps, uint serviceCount, IntPtr services);
  [DllImport(dll)]
  static extern int RmGetList(uint handle, out uint needed, ref uint count,
    [In, Out] App[] apps, out uint reasons);
  [DllImport(dll)]
  static extern int RmEndSession(uint handle);

  public static uint Writer(string file) {
    uint handle, needed, reasons, count = 8;
    if (RmStartSession(out handle, 0, new StringBuilder(33)) != 0) return 0;
    try {
      if (RmRegisterResources(handle, 1, new string[] {file}, 0, IntPtr.Zero, 0, IntPtr.Zero) != 0) return 0;
      App[] apps = new App[count];
      if (RmGetList(handle, out needed, ref count, apps, out reasons) != 0) return 0;
      uint writer = 0;
      for (int i = 0; i < count; i++) {
        try {
          using (var process = System.Diagnostics.Process.GetProcessById((int)apps[i].pid)) {
            var stamp = apps[i].start;
            long created = ((long)stamp.dwHighDateTime << 32) | (uint)stamp.dwLowDateTime;
            if (!String.Equals(process.ProcessName, "codex", StringComparison.OrdinalIgnoreCase)
                || process.StartTime.ToFileTimeUtc() != created) continue;
            if (writer != 0) return 0;
            writer = apps[i].pid;
          }
        } catch (ArgumentException) { }
      }
      return writer;
    } finally { RmEndSession(handle); }
  }
}
'@
$writer = [CodexLock]::Writer($env:CODEX_TABS_LOCK)
if (!$writer) { return }
for ($i = 0; $i -lt 5; $i++) {
  $proc = Get-CimInstance -ClassName Win32_Process -Filter "ProcessId = $writer" -Property Name,ParentProcessId
  if (!$proc -or ($i -eq 0 -and $proc.Name -ne 'codex.exe')) { return }
  $writer = $proc.ParentProcessId
  if ($writer -eq [uint32]$env:CODEX_TABS_HOST) { 'local'; return }
  if (!$writer) { break }
}
'external'
`;

async function windowsWriter(file, hostPid) {
  const root = process.env.SystemRoot;
  if (!root || !/^[A-Za-z]:\\/.test(root) || !/^[A-Za-z]:\\/.test(file)) return;
  const shell = path.join(root, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const {stdout} = await run(shell, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', query], {
    cwd:root, windowsHide:true, timeout:8000, maxBuffer:16384,
    env:{...process.env, CODEX_TABS_LOCK:file, CODEX_TABS_HOST:String(hostPid)}
  });
  const scope = stdout.trim();
  if (scope === 'local' || scope === 'external') return scope;
}

module.exports = {windowsWriter};
