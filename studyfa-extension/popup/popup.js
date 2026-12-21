const toFa = (v) => String(v).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[Number(d)]);

async function refresh() {
  const dot = document.getElementById('statusDot');
  const txt = document.getElementById('statusText');
  try {
    const res = await chrome.runtime.sendMessage({ type: 'popup_status' });
    dot.className = `dot ${res?.bridgeOnline ? 'online' : 'offline'}`;
    txt.textContent = res?.bridgeOnline ? 'متصل به Studyfa Island' : 'اپ دسکتاپ باز نیست';
    document.getElementById('lessonCount').textContent = toFa(res?.lastState?.lessons?.length || 0);
    document.getElementById('timerState').textContent = res?.lastState?.timerRunning
      ? res.lastState.timerText || 'در حال اجرا'
      : res?.tabCount > 0 ? 'متوقف' : 'تب بسته';
  } catch {
    dot.className = 'dot offline';
    txt.textContent = 'خطا در اتصال';
  }
}

document.getElementById('openTimerBtn').addEventListener('click', async () => {
  await chrome.runtime.sendMessage({ type: 'popup_open_timer' });
  window.close();
});

refresh();
