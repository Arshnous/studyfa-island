const BRIDGE_BASE = 'http://127.0.0.1:47822';
const STUDYFA_TIMER_URL = 'https://studyfa.ir/timer';
const ALARM_NAME = 'studyfa-island-keepalive';

async function fetchJson(path, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 3500);
  try {
    const res = await fetch(`${BRIDGE_BASE}${path}`, {
      ...options,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

async function findStudyfaTabs() {
  return chrome.tabs.query({ url: ['https://studyfa.ir/*', 'https://*.studyfa.ir/*'] });
}

async function focusTab(tab) {
  if (!tab) return;
  try {
    await chrome.tabs.update(tab.id, { active: true });
    if (typeof tab.windowId === 'number') {
      await chrome.windows.update(tab.windowId, { focused: true });
    }
  } catch (err) {
    console.warn('[StudyfaIsland SW] focus failed:', err?.message);
  }
}

async function dispatchCommand(cmd) {
  const tabs = await findStudyfaTabs();
  if (tabs.length === 0) {
    await chrome.storage.local.set({ pendingCommand: cmd });
    return;
  }
  const target =
    tabs.find((t) => (t.url || '').includes('/timer')) ||
    tabs.find((t) => (t.url || '').includes('/app')) ||
    tabs[0];

  const needsFocus = ['start_timer', 'focus_timer', 'switch_lesson'].includes(cmd.action);
  if (needsFocus) await focusTab(target);

  const needsTimer = ['start_timer', 'pause_timer', 'resume_timer', 'finish_session', 'switch_lesson'].includes(cmd.action);
  if (needsTimer && !(target.url || '').includes('/timer')) {
    await chrome.storage.local.set({ pendingCommand: cmd });
    await chrome.tabs.update(target.id, { url: STUDYFA_TIMER_URL });
    return;
  }

  try {
    await chrome.tabs.sendMessage(target.id, { type: 'execute_command', command: cmd });
  } catch {
    await chrome.storage.local.set({ pendingCommand: cmd });
  }
}

async function sendHeartbeat(statePayload) {
  try {
    const res = await fetchJson('/bridge/heartbeat', {
      method: 'POST',
      body: JSON.stringify(statePayload || {}),
    });
    await chrome.storage.local.set({
      bridgeOnline: true,
      lastSyncAt: Date.now(),
      ...(statePayload ? { lastState: statePayload } : {}),
    });
    if (res?.command) await dispatchCommand(res.command);
    return { ok: true, bridgeOnline: true };
  } catch {
    await chrome.storage.local.set({ bridgeOnline: false });
    return { ok: false, bridgeOnline: false };
  }
}

async function ensureAlarm() {
  const existing = await chrome.alarms.get(ALARM_NAME);
  if (!existing) await chrome.alarms.create(ALARM_NAME, { periodInMinutes: 0.5 });
}

chrome.runtime.onInstalled.addListener(async () => { await ensureAlarm(); });
chrome.runtime.onStartup.addListener(async () => { await ensureAlarm(); });
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== ALARM_NAME) return;
  const tabs = await findStudyfaTabs();
  if (tabs.length === 0) {
    await sendHeartbeat({ pageType: 'closed', timerRunning: false, url: '' });
    return;
  }
  const { lastState } = await chrome.storage.local.get('lastState');
  await sendHeartbeat(lastState || { pageType: 'open', url: tabs[0].url || '' });
});

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  (async () => {
    try {
      if (msg?.type === 'studyfa_state') {
        const hb = await sendHeartbeat(msg.state);
        const { pendingCommand } = await chrome.storage.local.get('pendingCommand');
        let commandToRun = null;
        if (pendingCommand) {
          const ageMs = Date.now() - (pendingCommand.createdAt * 1000 || 0);
          const url = msg.state?.url || sender?.tab?.url || '';
          if (ageMs > 22000) {
            await chrome.storage.local.remove('pendingCommand');
          } else if (url.includes('/timer') || msg.state?.pageType === 'login' || pendingCommand.action === 'sync_lessons') {
            commandToRun = pendingCommand;
            await chrome.storage.local.remove('pendingCommand');
          }
        }
        sendResponse({ ok: true, bridgeOnline: hb.bridgeOnline, command: commandToRun });
        return;
      }

      if (msg?.type === 'command_result') {
        await fetchJson('/bridge/result', { method: 'POST', body: JSON.stringify(msg.result) });
        sendResponse({ ok: true });
        return;
      }

      if (msg?.type === 'popup_status') {
        const stored = await chrome.storage.local.get(['bridgeOnline', 'lastState']);
        const tabs = await findStudyfaTabs();
        sendResponse({ ok: true, ...stored, tabCount: tabs.length });
        return;
      }

      if (msg?.type === 'popup_open_timer') {
        const tabs = await findStudyfaTabs();
        if (tabs.length > 0) {
          const target = tabs.find((t) => (t.url || '').includes('/timer')) || tabs[0];
          await chrome.tabs.update(target.id, { url: STUDYFA_TIMER_URL, active: true });
          await focusTab(target);
        } else {
          await chrome.tabs.create({ url: STUDYFA_TIMER_URL });
        }
        sendResponse({ ok: true });
        return;
      }

      sendResponse({ ok: false });
    } catch (err) {
      sendResponse({ ok: false, error: err?.message });
    }
  })();
  return true;
});
