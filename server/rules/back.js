// Taking a move back means the engine puts the whole game aside before every question it asks. That's where most of its time goes: with six people and full boards,
// each of them being passed by cost a tenth of a second or more. As soon as somebody else is asked, what was put aside for the one before is thrown away.
// So it's only worth doing for a player who's about to do something. rules/steady.jar sees to that inside the engine, which then does it once somebody has chosen to act.
// Without it the engine reads its setting right before each question, and here we work out who it asks next.
export class Back {
  constructor(game) { Object.assign(this, { game, is: null, rush: false, keep: true, actor: null }); }
  // While something is being repeated a hundred times over, nothing is put aside at all.
  hurry(on) { this.rush = on; this.set(this.keep); }
  set(on) { this.keep = on; const v = on && !this.rush ? 'Free' : 'Off'; if (v === this.is || this.game.closed) return; this.is = v; this.game.table.host.link.send('setSetting', { key: 'undoMode', value: v }); }
  // Where everybody is in the round of asking. It begins with whoever's turn it is, or with the last one who did something. Computer players are never waited for.
  round(seat) {
    const v = seat.view, on = v.order.filter(i => !v.players[i].out || i === v.turn.active), people = on.filter(i => !v.players[i].out && this.game.table.seats.has(i)), after = i => { const at = on.indexOf(i); return on.slice(at + 1).concat(on).find(x => people.includes(x)); }, from = i => (people.includes(i) ? i : after(i));
    const next = after(seat.p.id), last = next === from(v.stack.length && on.includes(this.actor) ? this.actor : v.turn.active); return { people, after, from, next, last, coming: on.concat(on)[on.indexOf(v.turn.active) + 1] };
  }
  // Something was sent for a player: did they let it go by, or do something? Once everybody has let it go by, the round begins again.
  heard(seat, what) { if (what !== 'ok' || !seat.fromPriority) this.actor = seat.p.id; else if (seat.view && this.round(seat).last) this.actor = null; }
  // A player has been asked. If there's nothing they can do they'll be passed by in a moment, and then it's about the one after them.
  look(seat) {
    if (this.game.engine?.steady) return this.set(true); const v = seat.view, a = v?.ask, T = v?.turn; if (!a || a.request || a.busy) return; if (a.kind === 'attack') return this.set(true); /* the second main phase can come right after */ if (a.kind !== 'priority') return;
    const { people, from, next, last, coming } = this.round(seat), main = /^MAIN/.test(T.raw), own = T.active === v.me && main && !v.stack.length, able = i => this.game.table.seats.get(i)?.handy !== false; if (people.length < 2) return this.set(true);
    if (!own) seat.handy = a.playable.length > 0; if (own || seat.handy) return this.set(true); if (!last) return this.set(able(next));
    /* When a step is over, the main phase may be next: the engine doesn't stop anybody in the steps before it. */
    if (!v.stack.length && /^(END_OF_TURN|CLEANUP)/.test(T.raw)) return this.set(people.includes(coming) || able(from(coming)));
    this.set(people.includes(T.active) && (v.stack.length ? main : !main) || able(from(T.active)));
  }
}
