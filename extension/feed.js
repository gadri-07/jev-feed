(() => {
  const sample = location.href === chrome.runtime.getURL('sample.html');
  if (!sample && location.origin !== 'https://x.com') return;
  const articleSelector = 'article[data-testid="tweet"]';
  const revealed = new Set();
  const choices = new Map();
  const inFlight = new Set();
  let enabled = false;
  let timer;
  let retryAfter = 0;
  function onForYou() {
    if (sample) return true;
    if (location.pathname !== '/home') return false;
    const tab = document.querySelector('main [role="tablist"] [role="tab"][aria-selected="true"]');
    return tab?.textContent.trim().toLowerCase() === 'for you';
  }
  function postId(article) {
    const link = article.querySelector('time')?.closest('a');
    return link?.pathname.match(/\/status\/(\d+)(?:\/|$)/)?.[1];
  }
  function restore(article) {
    article.removeAttribute('data-jev-folded');
    article.querySelector(':scope > .jev-row')?.remove();
  }
  function fold(article, id) {
    if (article.dataset.jevFolded === id) return;
    const row = document.createElement('div');
    row.className = 'jev-row';
    row.textContent = 'Filtered by Jev';
    const button = document.createElement('button');
    button.textContent = 'Show post';
    button.onclick = event => {
      event.preventDefault();
      event.stopPropagation();
      revealed.add(id);
      restore(article);
    };
    row.append(button);
    article.append(row);
    article.dataset.jevFolded = id;
  }
  function schedule() {
    if (!timer) timer = setTimeout(() => { timer = null; scan(); }, 80);
  }
  async function requestVote(id, text) {
    inFlight.add(id);
    try {
      const result = await chrome.runtime.sendMessage({type:'vote', id, text});
      if (!['show','hide'].includes(result?.choice)) throw Error('Unavailable');
      choices.set(id, result.choice);
    } catch {
      retryAfter = Date.now() + 60000;
      setTimeout(schedule, 61000);
    } finally {
      inFlight.delete(id);
      schedule();
    }
  }
  function scan() {
    const active = enabled && onForYou();
    for (const article of document.querySelectorAll('article[data-jev-folded]')) {
      const id = postId(article);
      if (!active || id !== article.dataset.jevFolded || revealed.has(id)) restore(article);
    }
    if (!active) return;
    for (const article of document.querySelectorAll('main ' + articleSelector)) {
      const id = postId(article);
      if (!id || revealed.has(id)) continue;
      if (choices.get(id) === 'hide') { fold(article, id); continue; }
      if (choices.has(id) || inFlight.has(id) || inFlight.size >= 3 || Date.now() < retryAfter) continue;
      const bounds = article.getBoundingClientRect();
      if (bounds.bottom < 0 || bounds.top > innerHeight * 2) continue;
      const parts = Array.from(article.querySelectorAll('[data-testid="tweetText"]'), el => el.innerText.trim()).filter(Boolean);
      if (!parts.length) continue;
      const text = parts[0] + (parts.length > 1 ? '\nQuoted context: ' + parts.slice(1).join('\n') : '');
      requestVote(id, text);
    }
  }
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === 'local' && changes.enabled) { enabled = changes.enabled.newValue !== false; scan(); }
  });
  chrome.storage.local.get({enabled:true}).then(settings => { enabled = settings.enabled; schedule(); });
  new MutationObserver(schedule).observe(document.body, {
    subtree:true, childList:true, characterData:true, attributes:true, attributeFilter:['aria-selected','href']
  });
  addEventListener('scroll', schedule, {passive:true});
  addEventListener('popstate', schedule);
})();
