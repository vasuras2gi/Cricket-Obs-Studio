chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === 'PUSH_SCORE') {
    fetch('http://localhost:5000/api/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(message.payload)
    })
      .then((res) => res.json())
      .then((data) => sendResponse({ ok: true, data }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  // On-demand Player Career Stats Fetch from CREX profile URL
  if (message.type === 'FETCH_PLAYER_PROFILE') {
    const fullUrl = message.url.startsWith('http')
      ? message.url
      : `https://crex.com${message.url}`;

    fetch(fullUrl)
      .then((res) => res.text())
      .then((html) => sendResponse({ ok: true, html }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }
});