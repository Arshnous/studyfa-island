(() => {
  if (window.__studyfaIslandExtContent) return;
  window.__studyfaIslandExtContent = true;

  async function runCmd(cmd) {
    const driver = window.__studyfaIslandDriver;
    if (!driver) return;
    const result = await driver.runAction(cmd);
    try {
      await chrome.runtime.sendMessage({ type: 'command_result', result });
    } catch { /* ignore */ }
  }

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (msg?.type === 'execute_command' && msg.command) {
      (async () => {
        await runCmd(msg.command);
        sendResponse({ ok: true });
      })();
      return true;
    }
    return false;
  });

  async function tick() {
    const driver = window.__studyfaIslandDriver;
    if (!driver) return;
    try {
      const resp = await chrome.runtime.sendMessage({ type: 'studyfa_state', state: driver.snapshot() });
      if (resp?.command) await runCmd(resp.command);
    } catch { /* reloaded */ }
  }

  tick();
  setInterval(tick, 1800);
})();
