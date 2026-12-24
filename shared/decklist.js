// Parses pasted decklists and collection exports from the usual sites and apps.
const SECTIONS = { commander: 'commander', commanders: 'commander', deck: 'main', main: 'main', mainboard: 'main', sideboard: 'side', maybeboard: 'side', considering: 'side', tokens: 'side', companion: 'main', 'about': 'skip' };
export function parseDecklist(text) {
  const out = { name: '', cards: [], bad: [] }; let sec = 'main', sawCmd = false, blank = false;
  const lines = String(text || '').replace(/\r/g, '').split('\n');
  if (/<deck|<cards /i.test(text)) { // MTGO .dek
    for (const m of text.matchAll(/<Cards\b[^>]*>/gi)) { const g = k => (m[0].match(new RegExp(`${k}="([^"]*)"`, 'i')) || [])[1]; if (g('Sideboard') !== 'true') out.cards.push({ q: +g('Quantity') || 1, name: decode(g('Name') || '') }); }
    return out;
  }
  if (/^("?[\w \-#().]+"?,){2,}/.test(lines[0] || '') && /name/i.test(lines[0])) return parseCsv(lines, out);
  for (const raw of lines) {
    let l = raw.trim(); if (!l) { blank = out.cards.length > 0; continue; }
    const head = l.replace(/^[#/\s*[]+|[\]:*]+$|\s*\(\d+\)\s*:?$/g, '').trim().toLowerCase();
    if (SECTIONS[head] && !/^\d/.test(l)) { sec = SECTIONS[head]; continue; }
    let m = l.match(/^name\s+(.+)$/i); if (m && sec === 'skip') { out.name = m[1]; continue; }
    if (/^(\/\/|#)/.test(l)) { sec = SECTIONS[head] || sec; continue; }
    if (sec === 'skip' && !/^\d/.test(l)) continue; if (sec === 'skip') sec = 'main';
    let side = sec === 'side'; if ((m = l.match(/^SB:\s*(.+)$/i))) { l = m[1]; side = true; }
    let cmd = sec === 'commander' || /\*CMDR\*|\[Commander[^\]]*\]|#!Commander/i.test(l);
    l = l.replace(/\*[A-Z]+\*|\s#\S.*$|\s\^.*?\^|\s\[[^\]]*\]$/g, ' ').trim();
    m = l.match(/^(?:(\d+)\s*x?\s+)?(.+?)(?:\s+\(([A-Za-z0-9]{2,6})\)(?:\s+([\w★†-]+))?)?(?:\s+\*?F\*?)?$/);
    if (!m || (!m[1] && /^[A-Z][a-z]+s?\s*\(\d+\)$/.test(l)) || /^(creatures?|lands?|instants?|sorcer(y|ies)|artifacts?|enchantments?|planeswalkers?|battles?)$/i.test(l)) continue;
    if (!/[a-z]/i.test(m[2])) { out.bad.push(raw); continue; }
    if (side) continue; if (cmd) sawCmd = true;
    out.cards.push({ q: Math.min(99, +m[1] || 1), name: m[2].trim(), set: m[3], cn: m[4], commander: cmd || undefined, afterBlank: blank || undefined }); 
  }
  // Moxfield and others put the commander last after a blank line; treat one or two trailing singles that way.
  if (!sawCmd) { const tail = out.cards.filter(c => c.afterBlank), n = out.cards.reduce((s, c) => s + c.q, 0); if (tail.length && tail.length <= 2 && n >= 60) tail.forEach(c => { c.commander = true; c.guess = true; }); }
  out.cards.forEach(c => delete c.afterBlank); return out;
}
function decode(s) { return s.replace(/&apos;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'); }
function row(l) { const r = []; let c = '', q = false; for (let i = 0; i < l.length; i++) { const ch = l[i]; if (q) { if (ch === '"') { if (l[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; } else if (ch === '"') q = true; else if (ch === ',') { r.push(c); c = ''; } else c += ch; } r.push(c); return r; }
function parseCsv(lines, out) {
  const h = row(lines[0]).map(x => x.trim().toLowerCase()), at = (...k) => h.findIndex(x => k.includes(x));
  const N = at('name', 'card name', 'card'), Q = at('quantity', 'count', 'qty', 'amount'), S = at('set code', 'edition code', 'set', 'edition'), C = at('collector number', 'collector_number', 'card number', 'number'), I = at('scryfall id', 'scryfall_id');
  for (const l of lines.slice(1)) { if (!l.trim()) continue; const r = row(l), name = (r[N] || '').trim(); if (!name) { out.bad.push(l); continue; } const set = (r[S] || '').trim(); const id = (r[I] || '').trim(); out.cards.push({ q: Math.min(99, parseInt(r[Q], 10) || 1), name, id: /^[0-9a-f-]{36}$/.test(id) ? id : undefined, set: /^[a-z0-9]{2,6}$/i.test(set) && r[C] ? set : undefined, cn: (r[C] || '').trim() || undefined }); }
  return out;
}
