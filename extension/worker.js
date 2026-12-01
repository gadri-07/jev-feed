// Bump the version when the server's criteria change.
const prefix = 'vote:v2:';
const pending = new Map();
async function getVote(id, text) {
  const key = prefix + id;
  const cached = (await chrome.storage.local.get(key))[key];
  if (cached) return cached;
  const response = await fetch('http://127.0.0.1:48731/classify', {
    method: 'POST', signal: AbortSignal.timeout(15000),
    headers: { 'Content-Type': 'application/json', 'X-Jev-Client': 'feed-v1' },
    body: JSON.stringify(text)
  });
  if (!response.ok) throw Error('Service unavailable');
  const {choice} = await response.json();
  if (!['hide','show'].includes(choice)) throw Error('Unexpected choice');
  await chrome.storage.local.set({[key]: choice});
  return choice;
}
chrome.runtime.onMessage.addListener((message, sender, reply) => {
  const sample = sender.url === chrome.runtime.getURL('sample.html');
  if (!sample && new URL(sender.url).origin !== 'https://x.com') return;
  if (message.type !== 'vote' || !/^\d{1,24}$/.test(message.id) || typeof message.text !== 'string') return;
  const id = (sample ? 'sample:' : '') + message.id;
  if (!pending.has(id)) {
    pending.set(id, getVote(id, message.text.slice(0,6000)).finally(() => pending.delete(id)));
  }
  pending.get(id).then(choice => reply({choice}), () => reply({unavailable: true}));
  return true;
});
