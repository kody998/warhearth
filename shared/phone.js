// Inviting friends by text. The game only writes the message: the player's own phone sends it, and no number ever reaches the server.
const MARKS = /[\s().\-–/·]/g;
// A number as a phone wants it, or null if it can't be one.
export const tidy = s => { s = String(s ?? '').normalize('NFKC').replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').trim().replace(MARKS, ''); return /^\+?\d{7,15}$/.test(s) ? s : null; };
// Somebody typed a phone number where a name goes.
export const isPhone = s => !/\p{L}/u.test(s) && !!tidy(s);
// Opens Messages with the text written. Apple's phones and Macs want an & before the text, everyone else a ?. With no number, the player picks who gets it there.
export const smsLink = (number, text, apple) => `sms:${number || ''}${apple ? '&' : '?'}body=${encodeURIComponent(text)}`;
// What the phone's own contact list hands back: one line for each person's number, without doubles.
export function fromContacts(list) { const had = new Set(); return (list || []).flatMap(c => (c.tel || []).map(t => ({ name: String(c.name?.[0] || '').trim(), tel: tidy(t), shown: String(t).trim() })).filter(x => x.tel && !had.has(x.tel) && had.add(x.tel))); }
