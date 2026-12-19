// The server provides a separate, account-bound key only after authentication.
// No plaintext or key is written to browser storage. Encryption is not protection
// against a compromised browser or someone who can restore the authenticated session.
export const CONVERSATION_KEY = 'cm-bot-last-conversation-v2';
export const DRAFT_KEY = 'cm-bot-draft-v2';
export const CONVERSATION_TTL = 30 * 24 * 60 * 60 * 1000;
export const DRAFT_TTL = 30 * 60 * 1000;
const encoder = new TextEncoder();
const decoder = new TextDecoder();
function encode(bytes) { return btoa(Array.from(bytes, b=>String.fromCharCode(b)).join('')); }
function decode(s) { return Uint8Array.from(atob(s), c=>c.charCodeAt(0)); }
export async function importStorageKey(encoded) {
  const raw = decode(encoded.replace(/-/g,'+').replace(/_/g,'/'));
  if (raw.length !== 32) throw new Error('Invalid storage key');
  try { return await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']); }
  finally { raw.fill(0); }
}
function aad(owner,kind,expires) { return encoder.encode(JSON.stringify([2,owner,kind,expires])); }
export function getRecord(storage,key,owner,now=Date.now()) {
  const raw = storage.getItem(key);
  if (!raw) return null;
  let record;
  try { record=JSON.parse(raw); } catch { storage.removeItem(key); return null; }
  if (record?.version!==2 || record.owner!==owner || !Number.isFinite(record.expires) || record.expires<=now ||
      typeof record.iv!=='string' || typeof record.cipher!=='string') {
    storage.removeItem(key); return null;
  }
  return record;
}
export async function readEncrypted(storage,key,owner,cryptoKey) {
  const record=getRecord(storage,key,owner);
  if (!record) return null;
  try {
    const plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv:decode(record.iv),additionalData:aad(owner,key,record.expires)},cryptoKey,decode(record.cipher));
    return JSON.parse(decoder.decode(plaintext));
  } catch {
    // Don't erase another tab's newer record.
    if(storage.getItem(key)===JSON.stringify(record)) storage.removeItem(key);
    return null;
  }
}
export async function writeEncrypted(storage,key,owner,cryptoKey,value,ttl,valid=()=>true) {
  if(!owner||!cryptoKey||!valid()) return false;
  const expires=Date.now()+ttl, iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(owner,key,expires)},cryptoKey,encoder.encode(JSON.stringify(value)));
  if(!valid())return false;
  storage.setItem(key,JSON.stringify({version:2,owner,expires,iv:encode(iv),cipher:encode(new Uint8Array(cipher))}));
  return true;
}
export function normalizeConversation(conversation) {
  const messages=(conversation?.messages||[]).filter(m=>typeof m.content==='string'&&['user','assistant'].includes(m.role)).map(({role,content})=>({role,content}));
  return messages.length?{id:conversation.id,title:conversation.title,date:conversation.date,messages}:null;
}
