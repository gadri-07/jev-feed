const toggle = document.querySelector('#enabled');
chrome.storage.local.get({enabled:true}).then(settings => { toggle.checked = settings.enabled; });
toggle.onchange = () => chrome.storage.local.set({enabled:toggle.checked});
fetch('http://127.0.0.1:48731/health', {signal: AbortSignal.timeout(2000)})
  .then(res => { if (!res.ok) throw Error(); document.querySelector('#status').textContent = 'Local service connected'; })
  .catch(() => { document.querySelector('#status').textContent = 'Local service offline · posts stay visible'; });
