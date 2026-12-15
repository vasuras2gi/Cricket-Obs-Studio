const inFlightBySource = new Set();

async function fetchWithTimeout(url, options = {}, timeoutMs = 3000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'PUSH_SCORE') {
    const source = message.payload?.source || 'live';

    // Same source ki pichli request chal rahi ho to queue/buffer mat banao
    if (inFlightBySource.has(source)) {
      sendResponse({ ok: true, skipped: true });
      return false;
    }

    inFlightBySource.add(source);

    fetchWithTimeout(
      'http://localhost:5000/api/score',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(message.payload),
      },
      3000,
    )
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = await res.json();
        sendResponse({ ok: true, data });
      })
      .catch((err) => sendResponse({ ok: false, error: err.message }))
      .finally(() => inFlightBySource.delete(source));

    return true;
  }

  // On-demand Player Career Stats Fetch from CREX profile URL
  if (message.type === 'FETCH_PLAYER_PROFILE') {
    const fullUrl = message.url.startsWith('http')
      ? message.url
      : `https://crex.com${message.url}`;

    fetchWithTimeout(fullUrl, {}, 6000)
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const html = await res.text();
        sendResponse({ ok: true, html });
      })
      .catch((err) => sendResponse({ ok: false, error: err.message }));

    return true;
  }
});





// chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
//   if (message.type === 'PUSH_SCORE') {
//     fetch('http://localhost:5000/api/score', {
//       method: 'POST',
//       headers: { 'Content-Type': 'application/json' },
//       body: JSON.stringify(message.payload)
//     })
//       .then((res) => res.json())
//       .then((data) => sendResponse({ ok: true, data }))
//       .catch((err) => sendResponse({ ok: false, error: err.message }));
//     return true;
//   }

//   // On-demand Player Career Stats Fetch from CREX profile URL
//   if (message.type === 'FETCH_PLAYER_PROFILE') {
//     const fullUrl = message.url.startsWith('http')
//       ? message.url
//       : `https://crex.com${message.url}`;

//     fetch(fullUrl)
//       .then((res) => res.text())
//       .then((html) => sendResponse({ ok: true, html }))
//       .catch((err) => sendResponse({ ok: false, error: err.message }));
//     return true;
//   }
// });