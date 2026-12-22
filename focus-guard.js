/**
 * Focus Guard (Strict Study Mode) — Created by Arshnous
 * Lightweight Windows foreground app watcher using a single persistent hidden PowerShell loop.
 * Alerts the user gently whenever they leave Studyfa/whitelisted study apps while studying.
 */
const { spawn } = require('child_process');

const SYSTEM_SAFE_PROCS = new Set([
  'studyfa island',
  'electron',
  'explorer',
  'searchhost',
  'shellexperiencehost',
  'startmenuexperiencehost',
  'lockapp',
  'dwm',
  'applicationframehost',
  'textinputhost',
  'snippingtool',
  'screenclippinghost',
  '',
]);

const PS_SCRIPT = `
Add-Type @"
using System;
using System.Runtime.InteropServices;
using System.Text;
public class FgWin {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
  [DllImport("user32.dll", CharSet = CharSet.Unicode)] public static extern int GetWindowText(IntPtr hWnd, StringBuilder sb, int count);
}
"@
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
while ($true) {
  try {
    $h = [FgWin]::GetForegroundWindow()
    if ($h -ne [IntPtr]::Zero) {
      [uint32]$pidVal = 0
      [void][FgWin]::GetWindowThreadProcessId($h, [ref]$pidVal)
      $p = Get-Process -Id $pidVal -ErrorAction SilentlyContinue
      $sb = New-Object System.Text.StringBuilder 256
      [void][FgWin]::GetWindowText($h, $sb, 256)
      $name = if ($p) { $p.ProcessName } else { "" }
      $title = $sb.ToString() -replace '[\\r\\n\\t]+', ' '
      Write-Output "$name|$title"
      [Console]::Out.Flush()
    }
  } catch {}
  Start-Sleep -Milliseconds 1200
}
`;

class FocusGuard {
  constructor(onSwitch, onSample = null) {
    this.onSwitch = onSwitch;
    this.onSample = onSample;
    this.proc = null;
    this.lastProc = '';
    this.candidateProc = '';
    this.candidateSince = 0;
    this.snoozedUntil = new Map(); // procName.lower -> timestamp ms
  }

  snoozeApp(procName, minutes = 10) {
    const key = String(procName || '').toLowerCase().trim();
    if (key) {
      this.snoozedUntil.set(key, Date.now() + minutes * 60 * 1000);
    }
  }

  clearSnooze() {
    this.snoozedUntil.clear();
  }

  start() {
    if (this.proc || process.platform !== 'win32') return;
    try {
      this.proc = spawn(
        'powershell.exe',
        ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-WindowStyle', 'Hidden', '-Command', PS_SCRIPT],
        { windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] }
      );
      let buf = '';
      this.proc.stdout.setEncoding('utf8');
      this.proc.stdout.on('data', (chunk) => {
        buf += chunk;
        let idx;
        while ((idx = buf.indexOf('\n')) >= 0) {
          const line = buf.slice(0, idx).trim();
          buf = buf.slice(idx + 1);
          if (!line) continue;
          const sep = line.indexOf('|');
          const procName = (sep >= 0 ? line.slice(0, sep) : line).trim();
          const title = (sep >= 0 ? line.slice(sep + 1) : '').trim();
          this._handleSample(procName, title);
        }
      });
      this.proc.on('exit', () => { this.proc = null; });
    } catch (err) {
      console.warn('[FocusGuard] Failed to start:', err.message);
    }
  }

  _handleSample(procName, title) {
    const lower = procName.toLowerCase();
    if (!lower) return;
    if (this.onSample) this.onSample(lower);
    if (SYSTEM_SAFE_PROCS.has(lower)) {
      this.candidateProc = '';
      return;
    }

    const now = Date.now();
    const snoozeExp = this.snoozedUntil.get(lower) || 0;
    if (snoozeExp > now) {
      this.lastProc = lower;
      return;
    }

    if (lower !== this.lastProc) {
      if (this.candidateProc !== lower) {
        this.candidateProc = lower;
        this.candidateSince = now;
      } else if (now - this.candidateSince >= 2000) {
        this.lastProc = lower;
        this.candidateProc = '';
        if (this.onSwitch) this.onSwitch({ procName, lower, title });
      }
    }
  }

  stop() {
    if (this.proc) {
      try { this.proc.kill(); } catch { /* ignore */ }
      this.proc = null;
    }
  }
}

module.exports = { FocusGuard };
