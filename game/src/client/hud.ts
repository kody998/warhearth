import type { World } from '../sim/world';
import type { Soldier } from '../sim/soldier';
import type { V3 } from '../sim/math';
import { WEAPONS, type WeaponId } from '../sim/weapons';
import { FACTIONS } from '../sim/match';
import type { MapData } from '../sim/map';
import type { Zone } from '../sim/modes';
import { solidsOf } from '../sim/solids';
export const el = (tag: string, cls = '', html = '') => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html) e.innerHTML = html;
  return e;
};
export const esc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
const acc = (s: Soldier) => (s.shotsFired ? Math.min(100, Math.round((100 * s.shotsHit) / s.shotsFired)) + '%' : '–');
/** Two tables for sides, one for everyone-for-themselves. */
export function boardHtml(w: World, me: Soldier) {
  const d = w.rules.def,
    cls = (s: Soldier) => (s === me ? 'me' : s.alive ? '' : 'dead');
  if (d.solo) {
    const what = d.id === 'ladder' ? 'Rungs' : 'Kills',
      L = [...w.soldiers].sort((a, b) => b.tally - a.tally || b.score - a.score);
    return `<div class="teams solo"><div><table class="board"><tr><th>Name</th><th>${what}</th><th>Score</th><th>Deaths</th><th>Accuracy</th></tr>${L.map((s) => `<tr class="${cls(s)}"><td>${esc(s.name)}</td><td>${s.tally}</td><td>${s.score}</td><td>${s.deaths}</td><td>${acc(s)}</td></tr>`).join('')}</table></div></div>`;
  }
  const side = (t: number) => {
    const L = w.soldiers.filter((s) => s.team === t).sort((a, b) => b.score - a.score || a.deaths - b.deaths);
    return `<div><div class="thead ${t === me.team ? 'ally' : 'foe'}"><span>${FACTIONS[t].name}</span><b>${w.score[t]}</b></div><table class="board"><tr><th>Name</th><th>Score</th><th>Kills</th><th>Deaths</th><th>Accuracy</th></tr>${L.map((s) => `<tr class="${cls(s)}"><td>${esc(s.name)}</td><td>${s.score}</td><td>${s.kills}</td><td>${s.deaths}</td><td>${acc(s)}</td></tr>`).join('')}</table></div>`;
  };
  return `<div class="teams">${side(me.team)}${side(1 - me.team)}</div>`;
}
/** Something in the world the player should find: already projected to pixels. */
export interface Mark {
  id: string;
  x: number;
  y: number;
  label: string;
  sub: string;
  cls: string;
  /** World position, for the radar. */
  p: V3;
  a: number;
}
/** A name over a soldier: always for your side, and for an enemy only while you have eyes on them. */
export interface Tag {
  id: string;
  x: number;
  y: number;
  /** Size, 1 up close. */
  k: number;
  a: number;
  name: string;
  /** Health to draw as a bar, or -1 for none. */
  hp: number;
  cls: 'ally' | 'foe' | 'ally down';
}
/** A map from above: raised ground, then everything a person cannot walk through on either level. K is pixels to the metre. */
export function planOf(map: MapData, K: number) {
  const c = document.createElement('canvas'),
    Q = map.deck,
    B = map.bounds;
  c.width = (B.x * 2 + 8) * K;
  c.height = (B.z * 2 + 8) * K;
  const g = c.getContext('2d')!;
  g.translate(c.width / 2, c.height / 2);
  g.scale(K, K);
  g.fillStyle = 'rgba(214,218,214,.13)';
  g.fillRect(-B.x, -B.z, B.x * 2, B.z * 2);
  for (const s of solidsOf(map)) {
    const lo = s.c.y - s.h.y,
      hi = s.c.y + s.h.y;
    const floor = Q && hi > Q - 0.05 && hi < Q + 0.1 && lo < 0.1,
      low = hi >= 0.8 && lo <= 1.6 && !(Q && lo < 0.1 && hi > Q - 0.6 && hi < Q + 0.1),
      up = Q > 0 && hi >= Q + 0.8 && lo <= Q + 1.6;
    if (s.pitch || (!floor && !low && !up)) continue;
    g.save();
    g.translate(s.c.x, s.c.z);
    g.rotate(-s.yaw);
    g.fillStyle = floor
      ? 'rgba(205,212,206,.26)'
      : hi - (up ? Q : 0) > 2.6
        ? 'rgba(236,238,234,.78)'
        : 'rgba(224,226,222,.42)';
    if (s.kind === 'cyl') {
      g.beginPath();
      g.arc(0, 0, s.h.x, 0, 7);
      g.fill();
    } else g.fillRect(-s.h.x, -s.h.z, s.h.x * 2, s.h.z * 2);
    g.restore();
  }
  return c;
}
/** In-match overlay. Plain DOM, touched only when a value changes. */
export class Hud {
  private q: Record<string, HTMLElement> = {};
  private memo = new Map<string, string>();
  private map = document.createElement('canvas');
  private markL = new Map<string, HTMLElement>();
  private tagL = new Map<string, HTMLElement>();
  /** Your side and theirs, for what is drawn rather than styled. */
  colors = { ally: '#6db8f2', foe: '#ff5136' };
  private hard = false;
  private rctx: CanvasRenderingContext2D;
  private pings = new Map<number, number>();
  private hitT = 9;
  private hitKill = false;
  private hurts: { e: HTMLElement; dir: V3; t: number }[] = [];
  private feedL: { e: HTMLElement; t: number }[] = [];
  private popL: { e: HTMLElement; t: number }[] = [];
  private bigT = 0;
  private K = 5;
  constructor(private root: HTMLElement) {
    const add = (k: string, cls: string, html = '') => {
      const e = el('div', cls, html);
      this.q[k] = e;
      root.append(e);
      return e;
    };
    add(
      'scope',
      'scope hide',
      `<svg viewBox="-100 -100 200 200" fill="none" stroke="#0a0a0a"><path stroke-width="1.5" d="M-100 0H-34M34 0H100M0 34V100"/><path stroke-width=".32" d="M-34 0H-1.6M1.6 0H34M0 1.6V34M0-1.6V-20"/>${[8, 16, 24].map((v) => `<path stroke-width=".4" d="M${-v}-1.5v3M${v}-1.5v3M-1.8 ${v}h3.6"/>`).join('')}<circle r=".55" fill="#ff5a1a" stroke="none"/></svg><div class="breath"><i></i></div>`,
    );
    add('dmg', 'dmg');
    add('tags', 'tags');
    add('marks', 'marks');
    add('x', 'x', '<i></i><i></i><i></i><i></i><i></i>');
    add('hit', 'hit', '<i></i><i></i><i></i><i></i>');
    [45, 135, 225, 315].forEach((a, i) => ((this.q.hit.children[i] as HTMLElement).dataset.a = String(a)));
    add('pop', 'pop');
    add(
      'score',
      'score',
      '<b class="ally">0</b><time>0:00</time><b class="foe">0</b><div class="line"><i></i><i></i></div>',
    );
    add('zones', 'zones hide');
    add('status', 'status');
    add('work', 'work hide', '<p></p><div class="bar2"><i></i></div>');
    const rd = document.createElement('canvas');
    rd.className = 'radar';
    rd.width = rd.height = 408;
    root.append(rd);
    this.rctx = rd.getContext('2d')!;
    add('feed', 'feed');
    add('ammo', 'ammo', '<div class="n"><b></b><span></span></div><p></p>');
    add('next', 'nextkit');
    add('kits', 'kitbar hide');
    add('vital', 'vital', '<p></p><div class="hp"><i></i></div>');
    add('hint', 'hint');
    add('big', 'big hide', '<h1></h1><p></p>');
    add('fps', 'fps hide');
    add('board', 'boardwrap hide');
  }
  private reach = 40;
  setMap(map: MapData, hard = false) {
    this.hard = hard;
    this.reach = Math.min(map.bounds.x, map.bounds.z * 1.4);
    this.map = planOf(map, this.K);
  }
  private set(k: string, v: string, f: () => void) {
    if (this.memo.get(k) !== v) {
      this.memo.set(k, v);
      f();
    }
  }
  show(on: boolean) {
    this.root.classList.toggle('hide', !on);
  }
  hit(kill: boolean) {
    this.hitT = 0;
    this.hitKill = kill || (this.hitKill && this.hitT < 0.1);
  }
  ping(id: number) {
    this.pings.set(id, 1.6);
  }
  hurt(dir: V3) {
    const e = el('i');
    this.q.dmg.append(e);
    this.hurts.push({ e, dir, t: 0 });
    if (this.hurts.length > 5) this.hurts.shift()!.e.remove();
  }
  kill(
    w: World,
    who: Soldier,
    by: Soldier,
    weapon: WeaponId | 'melee' | 'blast',
    head: boolean,
    my: Soldier,
    bounce = false,
  ) {
    const c = (s: Soldier) => (w.foe(s, my) ? 'foe' : 'ally'),
      e = el(
        'div',
        by === my || who === my ? 'mine' : '',
        `<span class="${c(by)}">${by === who ? '' : esc(by.name)}</span><em class="${head ? 'hs' : ''}">${by === who ? 'fell' : weapon === 'melee' ? 'strike' : weapon === 'blast' ? 'charge' : WEAPONS[weapon].name + (bounce ? ' · off the wall' : head ? ' · head' : '')}</em><span class="${c(who)}">${esc(who.name)}</span>`,
      );
    this.q.feed.append(e);
    this.feedL.push({ e, t: 0 });
    if (this.feedL.length > 5) this.feedL.shift()!.e.remove();
  }
  pop(pts: number, text: string) {
    const e = el('div', '', (pts ? `<b>+${pts}</b>` : '') + esc(text));
    this.q.pop.prepend(e);
    this.popL.unshift({ e, t: 0 });
    if (this.popL.length > 3) this.popL.pop()!.e.remove();
  }
  /** A line in the feed about an objective. */
  note(text: string, good: boolean) {
    const e = el('div', '', `<span class="${good ? 'ally' : 'foe'}">${esc(text)}</span>`);
    this.q.feed.append(e);
    this.feedL.push({ e, t: 0 });
    if (this.feedL.length > 5) this.feedL.shift()!.e.remove();
  }
  big(title: string, sub: string, secs: number) {
    this.bigT = secs;
    const b = this.q.big;
    b.classList.remove('hide');
    b.children[0].textContent = title;
    b.children[1].textContent = sub;
  }
  clear() {
    for (const l of [this.feedL, this.popL, this.hurts]) {
      for (const x of l) x.e.remove();
      l.length = 0;
    }
    this.bigT = 0;
    for (const e of this.markL.values()) e.remove();
    this.markL.clear();
    for (const e of this.tagL.values()) e.remove();
    this.tagL.clear();
    this.q.big.classList.add('hide');
    this.hitT = 9;
    this.pings.clear();
    this.memo.clear();
  }
  update(
    dt: number,
    w: World,
    me: Soldier,
    o: {
      yaw: number;
      spread: number;
      vfov: number;
      scope: number;
      hint: string;
      /** Who the crosshair is on. */
      aim: 'foe' | 'ally' | '';
      tags: Tag[];
      /** Loadouts to choose from while you wait to come back. */
      kits: { names: string[]; guns: string[]; active: number; hint: string } | null;
      /** A loadout on its way. */
      next: string;
      board: boolean;
      dead: string;
      fps: string;
      limit: number;
      status: string;
      marks: Mark[];
      work: { text: string; k: number } | null;
      watching: Soldier | null;
    },
  ) {
    const { q } = this,
      my = me.team,
      dead = !me.alive;
    const sc = w.standing(me),
      seen = o.watching || me;
    this.set('s', sc.join(), () => {
      q.score.children[0].textContent = String(sc[0]);
      q.score.children[2].textContent = String(sc[1]);
      const l = q.score.children[3].children;
      (l[0] as HTMLElement).style.width = Math.min(50, (sc[0] / o.limit) * 50) + '%';
      (l[1] as HTMLElement).style.width = Math.min(50, (sc[1] / o.limit) * 50) + '%';
    });
    const tl = Math.ceil(w.timeLeft());
    this.set('t', w.phase + tl, () => {
      const t = q.score.children[1];
      t.textContent = mmss(tl);
      t.className = w.phase === 'live' && tl <= 30 ? 'low' : '';
    });
    this.set('st', o.status, () => (q.status.textContent = o.status));
    this.zones(w.rules.zones, my, !!w.rules.def.solo);
    this.marks(o.marks);
    this.tags(o.tags);
    this.set('nx', o.next, () => (q.next.textContent = o.next));
    this.set('kt', o.kits ? o.kits.active + o.kits.hint + o.kits.names.join() : '', () => {
      q.kits.classList.toggle('hide', !o.kits);
      if (o.kits)
        q.kits.innerHTML = `<div>${o.kits.names.map((n, i) => `<p class="${i === o.kits!.active ? 'on' : ''}"><span class="key">${i + 1}</span><b>${esc(n)}</b><small>${esc(o.kits!.guns[i])}</small></p>`).join('')}</div><span>${o.kits.hint}</span>`;
    });
    this.set('wk', o.work ? o.work.text + o.work.k.toFixed(2) : '', () => {
      q.work.classList.toggle('hide', !o.work);
      if (!o.work) return;
      q.work.children[0].textContent = o.work.text;
      (q.work.children[1].children[0] as HTMLElement).style.width = o.work.k * 100 + '%';
    });
    const d = me.def,
      sl = me.slot;
    this.set('a', sl.ammo + '/' + sl.reserve + d.id + me.wstate, () => {
      const n = q.ammo.children[0].children;
      n[0].textContent = String(sl.ammo);
      n[0].className = sl.ammo <= d.mag * 0.25 ? 'low' : '';
      n[1].textContent = String(sl.reserve);
      const other = me.slots[me.cur ^ 1];
      q.ammo.children[1].innerHTML = d.name + (other.id === d.id ? '' : `<span>${WEAPONS[other.id].name}</span>`);
    });
    this.set('h', String(Math.ceil(me.health)), () => {
      const h = q.vital.children[1];
      (h.children[0] as HTMLElement).style.width = me.health + '%';
      h.className = 'hp' + (me.health < 40 ? ' low' : '');
    });
    this.set('n', String(me.team), () => {
      q.vital.children[0].textContent = FACTIONS[me.team].name;
    });
    // Crosshair gap is the real cone of fire, projected through the current lens.
    const H = innerHeight,
      gap = ((Math.tan((o.spread * Math.PI) / 180) / Math.tan((o.vfov * Math.PI) / 360)) * H) / 2 + 3,
      a = dead || this.hard || o.scope > 0.2 ? 0 : Math.max(0, 1 - me.ads * 2.4) * (1 - me.sprintT);
    this.set('x', gap.toFixed(1) + a.toFixed(2) + o.aim, () => {
      const x = q.x,
        L = 9 + H * 0.004,
        W = 2;
      x.style.opacity = String(a);
      x.className = 'x ' + o.aim;
      const p = [
        [-gap - L, -W / 2, L, W],
        [gap, -W / 2, L, W],
        [-W / 2, -gap - L, W, L],
        [-W / 2, gap, W, L],
        [-W / 2, -W / 2, W, W],
      ];
      p.forEach(
        (r, i) =>
          ((x.children[i] as HTMLElement).style.cssText =
            `left:${r[0]}px;top:${r[1]}px;width:${r[2]}px;height:${r[3]}px`),
      );
    });
    this.hitT += dt;
    const ha = Math.max(0, 1 - this.hitT / (this.hitKill ? 0.34 : 0.2)),
      hs = 1 + Math.max(0, 0.07 - this.hitT) * (this.hitKill ? 9 : 5);
    q.hit.style.opacity = String(ha);
    if (ha > 0) {
      q.hit.className = 'hit' + (this.hitKill ? ' kill' : '');
      const r = 15 * hs * (this.hitKill ? 1.2 : 1);
      for (const c of q.hit.children as unknown as HTMLElement[])
        c.style.transform = `rotate(${c.dataset.a}deg) translateX(calc(${r} * var(--u)))`;
    } else this.hitKill = false;
    for (let i = this.hurts.length - 1; i >= 0; i--) {
      const h = this.hurts[i];
      h.t += dt;
      const ang = Math.atan2(-h.dir.x, -h.dir.z),
        rel = ang - o.yaw - Math.PI;
      h.e.style.transform = `rotate(${-rel + Math.PI}rad)`;
      h.e.style.opacity = String(Math.min(1, 2.6 - h.t * 2));
      if (h.t > 1.3) {
        h.e.remove();
        this.hurts.splice(i, 1);
      }
    }
    for (let i = this.feedL.length - 1; i >= 0; i--) {
      const f = this.feedL[i];
      f.t += dt;
      if (f.t > 5) f.e.style.opacity = String(Math.max(0, 5.5 - f.t) * 2);
      if (f.t > 5.5) {
        f.e.remove();
        this.feedL.splice(i, 1);
      }
    }
    for (let i = this.popL.length - 1; i >= 0; i--) {
      const f = this.popL[i];
      f.t += dt;
      if (f.t > 1.5) f.e.style.opacity = String(Math.max(0, 1.8 - f.t) * 3.3);
      if (f.t > 1.8) {
        f.e.remove();
        this.popL.splice(i, 1);
      }
    }
    if (this.bigT > 0) {
      this.bigT -= dt;
      if (this.bigT <= 0) q.big.classList.add('hide');
    }
    this.set('dead', o.dead, () => {
      if (o.dead) {
        const [t, s] = o.dead.split('|');
        this.big(t, s, 99);
      } else if (this.bigT > 20) {
        this.bigT = 0;
        q.big.classList.add('hide');
      }
    });
    this.set('hint', o.hint, () => {
      q.hint.innerHTML = o.hint;
    });
    const sco = o.scope > 0.55 && !dead;
    this.set('scope', String(sco), () => q.scope.classList.toggle('hide', !sco));
    if (sco) (q.scope.querySelector('.breath i') as HTMLElement).style.width = me.breath * 100 + '%';
    this.set('hid', String(dead), () => {
      for (const k of ['ammo', 'vital']) q[k].classList.toggle('hide', dead);
    });
    this.set('fps', o.fps, () => {
      q.fps.classList.toggle('hide', !o.fps);
      q.fps.textContent = o.fps;
    });
    this.set('board', String(o.board), () => q.board.classList.toggle('hide', !o.board));
    if (o.board) {
      const h = boardHtml(w, me);
      this.set('bh', h, () => {
        q.board.innerHTML = h;
      });
    }
    this.radar(dt, w, me, seen, o.yaw, o.marks);
  }
  /** A, B and C under the score, filling with the colour of whoever is taking them. */
  private zones(Z: Zone[], my: number, solo: boolean) {
    const key = Z.map((z) => `${z.label}${z.owner}${z.hold.toFixed(2)}${z.contested}${z.next}`).join();
    this.set('zn', key, () => {
      const n = this.q.zones;
      n.classList.toggle('hide', !Z.length);
      n.innerHTML = Z.filter((z) => !z.next)
        .map((z) => {
          const own = z.owner < 0 || solo ? '' : z.owner === my ? 'ally' : 'foe',
            lead = z.hold === 0 ? '' : (z.hold < 0 ? 0 : 1) === my ? 'ally' : 'foe';
          return `<div class="${own}${z.contested ? ' hot' : ''}"><i class="${lead}" style="height:${Math.abs(z.hold) * 100}%"></i><b>${z.label}</b></div>`;
        })
        .join('');
    });
  }
  private marks(L: Mark[]) {
    const seen = new Set<string>();
    for (const m of L) {
      seen.add(m.id);
      let e = this.markL.get(m.id);
      if (!e) {
        this.markL.set(m.id, (e = el('div', '', '<b></b><span></span>')));
        this.q.marks.append(e);
      }
      if (e.className !== m.cls) e.className = m.cls;
      if (e.children[0].textContent !== m.label) e.children[0].textContent = m.label;
      if (e.children[1].textContent !== m.sub) e.children[1].textContent = m.sub;
      e.style.transform = `translate(${m.x.toFixed(1)}px,${m.y.toFixed(1)}px) translate(-50%,-50%)`;
      e.style.opacity = m.a.toFixed(2);
    }
    for (const [id, e] of this.markL)
      if (!seen.has(id)) {
        e.remove();
        this.markL.delete(id);
      }
  }
  private tags(L: Tag[]) {
    const seen = new Set<string>();
    for (const t of L) {
      seen.add(t.id);
      let e = this.tagL.get(t.id);
      if (!e) {
        this.tagL.set(t.id, (e = el('div', '', '<span></span><em><i></i></em><u></u>')));
        this.q.tags.append(e);
      }
      const cls = t.cls + (t.name ? '' : ' bare') + (t.hp < 0 ? '' : ' life'),
        [n, bar] = e.children as unknown as HTMLElement[];
      if (e.className !== cls) e.className = cls;
      if (n.textContent !== t.name) n.textContent = t.name;
      if (t.hp >= 0) (bar.firstChild as HTMLElement).style.width = Math.max(2, t.hp) + '%';
      e.style.transform = `translate(${t.x.toFixed(1)}px,${t.y.toFixed(1)}px) scale(${t.k.toFixed(2)}) translate(-50%,-100%)`;
      e.style.opacity = t.a.toFixed(2);
    }
    for (const [id, e] of this.tagL)
      if (!seen.has(id)) {
        e.remove();
        this.tagL.delete(id);
      }
  }
  private radar(dt: number, w: World, me: Soldier, at: Soldier, yaw: number, marks: Mark[]) {
    const g = this.rctx,
      S = 408,
      C = S / 2,
      Z = Math.max(5.4, 175 / Math.max(this.reach, 1)), // small maps fill the dial
      K = this.K;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, S, S);
    g.save();
    g.beginPath();
    g.moveTo(26, 2);
    g.lineTo(S - 2, 2);
    g.lineTo(S - 2, S - 26);
    g.lineTo(S - 26, S - 2);
    g.lineTo(2, S - 2);
    g.lineTo(2, 26);
    g.closePath();
    g.fillStyle = 'rgba(12,14,15,.56)';
    g.fill();
    g.clip();
    g.translate(C, C);
    g.rotate(yaw);
    g.scale(Z, Z);
    g.translate(-at.pos.x, -at.pos.z);
    g.drawImage(this.map, -this.map.width / 2 / K, -this.map.height / 2 / K, this.map.width / K, this.map.height / K);
    g.restore();
    const cy = Math.cos(yaw),
      sy = Math.sin(yaw);
    for (const s of w.soldiers) {
      if (!s.alive || s === at) continue;
      const foe = w.foe(s, me);
      if (foe && this.hard) continue;
      let a = 1;
      if (foe) {
        const p = (this.pings.get(s.id) || 0) - dt;
        this.pings.set(s.id, Math.max(0, p));
        if (p <= 0) continue;
        a = Math.min(1, p * 1.2);
      }
      const dx = (s.pos.x - at.pos.x) * Z,
        dz = (s.pos.z - at.pos.z) * Z;
      let x = dx * cy - dz * sy,
        y = dx * sy + dz * cy;
      const m = C - 14,
        l = Math.max(Math.abs(x), Math.abs(y));
      if (l > m) {
        if (foe) continue;
        x *= m / l;
        y *= m / l;
      }
      g.globalAlpha = a;
      g.fillStyle = foe ? this.colors.foe : this.colors.ally;
      g.strokeStyle = 'rgba(0,0,0,.6)';
      g.lineWidth = 2;
      g.save();
      g.translate(C + x, C + y);
      if (!foe) {
        g.rotate(yaw - s.yaw);
        g.beginPath();
        g.moveTo(0, -10);
        g.lineTo(7, 8);
        g.lineTo(0, 4);
        g.lineTo(-7, 8);
        g.closePath();
      } else {
        g.beginPath();
        g.arc(0, 0, 7.5, 0, 7);
      }
      g.fill();
      g.stroke();
      g.restore();
      g.globalAlpha = 1;
    }
    g.font = '700 26px "Barlow Condensed", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.lineWidth = 5;
    for (const m of marks) {
      const dx = (m.p.x - at.pos.x) * Z,
        dz = (m.p.z - at.pos.z) * Z;
      let x = dx * cy - dz * sy,
        y = dx * sy + dz * cy;
      const e = C - 20,
        l = Math.max(Math.abs(x), Math.abs(y));
      if (l > e) {
        x *= e / l;
        y *= e / l;
      }
      const small = m.cls.includes('case'),
        t = small ? '◆' : m.label.length > 1 ? '●' : m.label;
      g.globalAlpha = small ? 0.9 : 1;
      g.fillStyle = m.cls.includes('ally') ? this.colors.ally : m.cls.includes('foe') ? this.colors.foe : '#f3f1ec';
      g.strokeStyle = 'rgba(0,0,0,.75)';
      g.strokeText(t, C + x, C + y);
      g.fillText(t, C + x, C + y);
    }
    g.globalAlpha = 1;
    g.lineWidth = 2;
    g.fillStyle = '#fff';
    g.strokeStyle = 'rgba(0,0,0,.8)';
    g.beginPath();
    g.moveTo(C, C - 13);
    g.lineTo(C + 9, C + 10);
    g.lineTo(C, C + 5);
    g.lineTo(C - 9, C + 10);
    g.closePath();
    g.fill();
    g.stroke();
  }
}
