const key = 'cm-bot-last-conversation-v1';
const retention = 30 * 24 * 60 * 60 * 1000;

export function readLocalConversation() {
  const saved = JSON.parse(localStorage.getItem(key) || 'null');
  if (saved && saved.expires <= Date.now()) {
    localStorage.removeItem(key);
    return null;
  }
  return saved;
}

export function saveLocalConversation(owner, conversation) {
  const messages = conversation?.messages.filter(message =>
    typeof message.content === 'string' && ['user', 'assistant'].includes(message.role)
  ).map(({ role, content }) => ({ role, content }));
  localStorage.setItem(key, JSON.stringify({
    owner,
    expires: Date.now() + retention,
    conversation: messages?.length ? { ...conversation, messages } : null,
  }));
}

export function clearLocalConversation(owner) {
  if (readLocalConversation()?.owner === owner) localStorage.removeItem(key);
}
