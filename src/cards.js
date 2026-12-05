// SVG card renderer. Every card body draws into a 495 x 195 box; small (S) and
// large (L) sizes reuse it. GitHub's image proxy blocks remote fonts and images,
// so text uses system fonts and the avatar arrives as a data: URI.
import {THEMES} from "./themes.js";
import {PIECES} from "./derive.js";

const F = `font-family="'Segoe UI',Ubuntu,'Helvetica Neue',Arial,sans-serif"`;
const B = 'font-weight="700"', MID = 'text-anchor="middle"', END = 'text-anchor="end"';
export const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const clip = (s, n) => { s = String(s ?? ""); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const tx = (x, y, v, s, fill, ex = "") => `<text x="${x}" y="${y}" font-size="${s}" fill="${fill}" ${ex}>${esc(v)}</text>`;
const hx = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => { const A = hx(a), C = hx(b); return `#${A.map((v, i) => Math.round(v + (C[i] - v) * t).toString(16).padStart(2, "0")).join("")}`; };
const pad = h => String(h % 24).padStart(2, "0");
const sq = (t, i) => ((i % 8) + Math.floor(i / 8)) % 2 === 0 ? t.D : t.L;
const label2h = h => `${pad(h)}:00–${pad(h + 2)}:00`;
const pct = (a, b) => b ? Math.round(100 * a / b) : 0;

function wrap(w, h, t, o, label, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label)}" ${F}>`
    + `<defs><clipPath id="c"><rect width="${w}" height="${h}" rx="${o.radius}"/></clipPath>`
    + `<pattern id="p" width="20" height="20" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${t.ink}"/><rect x="10" y="10" width="10" height="10" fill="${t.ink}"/></pattern>`
    + `<linearGradient id="g" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#000"/></linearGradient>`
    + `<mask id="m"><rect width="${w}" height="${h}" fill="url(#g)"/></mask></defs>`
    + `<g clip-path="url(#c)"><rect width="${w}" height="${h}" fill="${t.bg}"/><rect x="${w - 200}" width="200" height="${h}" fill="url(#p)" opacity=".07" mask="url(#m)"/>${body}</g>`
    + `<rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="${o.radius}" fill="none" stroke="${t.line}"/></svg>`;
}

function avatar(t, M, cx, cy, r) {
  const p = M.profile;
  if (p.avatar) return `<clipPath id="av"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath><image href="${esc(p.avatar)}" x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" clip-path="url(#av)"/>`;
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${t.acc}"/>` + tx(cx, cy + r * .36, (p.name || "?")[0].toUpperCase(), r * 1.05, t.bg, `${B} ${MID}`);
}

function wld(x, y, w, h, m, t) {
  const n = m.w + m.l + m.d;
  if (!n) return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${t.line}"/>`;
  const a = w * m.w / n, d = w * m.d / n;
  return `<rect x="${x}" y="${y}" width="${a}" height="${h}" fill="${t.win}"/><rect x="${x + a}" y="${y}" width="${d}" height="${h}" fill="${t.draw}"/><rect x="${x + a + d}" y="${y}" width="${w - a - d}" height="${h}" fill="${t.loss}"/>`;
}

const token = (x, y, r, l, white) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${white ? "#F7F5EE" : "#1C1B1A"}" stroke="${white ? "#1C1B1A" : "#F7F5EE"}" stroke-width="${Math.max(1, r / 9)}"/>`
  + (l ? tx(x, y + r * .38, l, r * 1.05, white ? "#1C1B1A" : "#F7F5EE", `${B} ${MID}`) : "");

const actColor = (t, M, i) => { const n = M.activity.days[i], mx = Math.max(1, ...M.activity.days); return n ? mix(sq(t, i), t.acc, .3 + .7 * n / mx) : mix(sq(t, i), t.bg, .6); };
const shown = (M, o) => M.modes.filter(m => !o.hide.includes(m.k));
const kv = (x, y, k, v, t) => `<text x="${x}" y="${y}" font-size="13" fill="${t.sub}">${esc(k)} <tspan fill="${t.ink}" font-weight="700">${esc(v)}</tspan></text>`;

function boardSquares(t, x, y, s, flip, color) {
  let b = "";
  for (let i = 0; i < 64; i++) {
    const f = i % 8, r = Math.floor(i / 8);
    b += `<rect x="${x + (flip ? 7 - f : f) * s}" y="${y + (flip ? r : 7 - r) * s}" width="${s}" height="${s}" fill="${color(i)}"/>`;
  }
  return b;
}

export const CARDS = {
  profile: {
    name: "Profile and ratings",
    head: (M, o) => { const m = shown(M, o)[0]; return m ? [`@${M.profile.username} · ${m.label}`, m.now, `best ${m.best}`] : [`@${M.profile.username}`, "–", ""]; },
    mini: (t, M, o) => avatar(t, o.avatar ? M : {...M, profile: {...M.profile, avatar: null}}, 46, 48, 24),
    body: (t, M, o) => {
      const p = M.profile, ms = shown(M, o), x0 = o.avatar ? 80 : 20, col = 455 / Math.max(1, ms.length);
      let b = (o.avatar ? avatar(t, M, 44, 48, 24) : "") + tx(x0, 44, clip(`${p.title ? `${p.title} ` : ""}${p.name}`, 26), 19, t.ink, B)
        + tx(x0, 66, clip([`@${p.username}`, p.league && `${p.league} league`, p.country].filter(Boolean).join(" · "), 46), 12, t.sub)
        + (p.lastOnline ? tx(475, 44, `last online ${p.lastOnline}`, 12, t.sub, END) : "") + tx(475, 66, `${p.followers} followers`, 12, t.sub, END)
        + `<line x1="20" x2="475" y1="88" y2="88" stroke="${t.line}"/>`;
      if (!ms.length) return b + tx(20, 140, "No rated games yet", 14, t.sub);
      ms.forEach((m, i) => { const x = 20 + i * col;
        b += tx(x, 114, m.label, 13, t.acc, B) + tx(x, 146, m.now, 28, t.ink, B) + tx(x, 166, `best ${m.best}`, 11, t.sub) + wld(x, 176, col - 20, 5, m, t); });
      return b;
    }
  },
  activity: {
    name: "64-day activity board",
    head: M => ["Last 64 days", `${M.activity.total} games`, `${M.activity.streak}-day streak`],
    mini: (t, M) => boardSquares(t, 26, 28, 5, false, i => actColor(t, M, i)),
    body: (t, M, o) => {
      const s = 21, X = 20, Y = 14, a = M.activity;
      const style = o.anim ? `<style>.pu{animation:pu 1.6s ease-in-out infinite}@keyframes pu{50%{opacity:.25}}@media (prefers-reduced-motion:reduce){.pu{animation:none}}</style>` : "";
      return style + boardSquares(t, X, Y, s, false, i => actColor(t, M, i))
        + `<rect class="pu" x="${X + 7 * s + 1}" y="${Y + 1}" width="${s - 2}" height="${s - 2}" fill="none" stroke="${t.ink}" stroke-width="2"/>`
        + tx(212, 36, "64 days at the board", 15, t.acc, B) + tx(212, 84, `${a.total} games`, 30, t.ink, B) + tx(212, 106, "a1 is 63 days ago, h8 is today", 12, t.sub)
        + kv(212, 140, "Longest streak", `${a.streak} day${a.streak === 1 ? "" : "s"}`, t) + kv(212, 160, "Busiest day", a.busiest || "–", t)
        + kv(212, 180, "Today", `${a.today} game${a.today === 1 ? "" : "s"}`, t);
    }
  },
  replay: {
    name: "Signature win",
    head: M => M.signature ? ["Signature win", clip(M.signature.method, 16), M.signature.gap > 0 ? `+${M.signature.gap}` : `vs ${M.signature.opp}`] : ["Signature win", "No wins yet", ""],
    mini: (t, M) => boardSquares(t, 26, 28, 5, false, i => sq(t, i)),
    body: (t, M, o) => {
      const s = 21, X = 20, Y = 14, g = M.signature, flip = g ? !g.white : false;
      const pos = i => [X + (flip ? 7 - (i % 8) : i % 8) * s + s / 2, Y + (flip ? Math.floor(i / 8) : 7 - Math.floor(i / 8)) * s + s / 2];
      const mv = g?.move, hl = mv ? [mv.from, mv.to] : [];
      let b = boardSquares(t, X, Y, s, flip, i => hl.includes(i) ? mix(sq(t, i), t.acc, .45) : sq(t, i));
      if (!g) return b + tx(212, 36, "Signature win", 15, t.acc, B) + tx(212, 80, "No wins in the last", 16, t.ink, B) + tx(212, 100, "64 days yet", 16, t.ink, B);
      const loserKing = g.mate && g.board.find(p => p.p === "K" && p.w === !g.white);
      if (mv) {
        const [fx, fy] = pos(mv.from), [tx2, ty2] = pos(mv.to), dx = fx - tx2, dy = fy - ty2;
        const still = `.mv{animation:none;transform:none}.ck{animation:none;opacity:.85}`;
        b += `<style>.mv{animation:mv 4.5s ease-in-out infinite}.ck{opacity:0;animation:ck 4.5s ease-in-out infinite}@keyframes mv{0%,30%{transform:translate(${dx}px,${dy}px)}55%,100%{transform:translate(0,0)}}@keyframes ck{0%,55%{opacity:0}62%,100%{opacity:.85}}@media (prefers-reduced-motion:reduce){${still}}${o.anim ? "" : still}</style>`;
      }
      if (loserKing) { const [kx, ky] = pos(loserKing.sq); b += `<rect class="ck" x="${kx - s / 2}" y="${ky - s / 2}" width="${s}" height="${s}" fill="${t.loss}"${mv ? "" : ' opacity=".85"'}/>`; }
      for (const p of g.board) { const [x, y] = pos(p.sq), tok = token(x, y, 8, p.p === "P" ? "" : p.p, p.w); b += mv && p.sq === mv.to ? `<g class="mv">${tok}</g>` : tok; }
      return b + tx(212, 36, "Signature win", 15, t.acc, B) + tx(212, 72, clip(g.method, 18), 24, t.ink, B)
        + tx(212, 96, `vs an opponent rated ${g.opp}`, 13, t.sub) + tx(212, 116, `${g.moves} moves · ${g.tc} · ${g.date}`, 13, t.sub)
        + (g.gap > 0 ? `<text x="212" y="150" font-size="13" fill="${t.sub}">Rating gap beaten <tspan fill="${t.win}" font-weight="700">+${g.gap}</tspan></text>` : kv(212, 150, "Their rating", g.opp, t))
        + (mv ? tx(212, 180, "Replays the final move", 12, t.sub) : "");
    }
  },
  mates: {
    name: "Checkmate gallery",
    head: M => { const top = PIECES.map(([p, n]) => [n, M.mates.counts[p]]).sort((a, b) => b[1] - a[1])[0]; return ["Checkmates delivered", M.mates.total, M.mates.total ? `${top[1]} by ${top[0].toLowerCase()}` : ""]; },
    mini: () => token(46, 48, 20, "Q", true),
    body: (t, M) => {
      const mt = M.mates;
      let b = tx(20, 32, "How you checkmate", 15, t.acc, B) + tx(475, 32, `${mt.total} mates in 64 days`, 13, t.sub, END);
      if (!mt.wins) return b + tx(20, 100, "No wins in the last 64 days yet", 15, t.sub);
      PIECES.forEach(([l, nm], i) => { const x = 50 + i * 79; b += token(x, 72, 20, l, i % 2 === 0) + tx(x, 118, mt.counts[l], 17, t.ink, `${B} ${MID}`) + tx(x, 135, nm, 11, t.sub, MID); });
      const order = ["Checkmate", "Resignation", "On time", "Abandoned", "Other"], cols = [t.acc, t.win, mix(t.win, t.bg, .45), t.draw, t.line];
      let x = 20;
      order.forEach((k, i) => { const w = 455 * (mt.winBy[k] || 0) / mt.wins; if (w) b += `<rect x="${x}" y="152" width="${w}" height="9" fill="${cols[i]}"/>`; x += w; });
      return b + tx(20, 182, clip(`Wins by ${order.filter(k => mt.winBy[k]).map(k => `${k.toLowerCase()} ${pct(mt.winBy[k], mt.wins)}%`).join(" · ")}`, 80), 11, t.sub);
    }
  },
  clock: {
    name: "When you play best",
    head: M => M.clock.best ? ["Best hours", label2h(M.clock.best.h), `${Math.round(M.clock.best.rate * 100)}% wins`] : ["Best hours", "Not enough games", ""],
    mini: (t, M) => clockArcs(t, M, 46, 48, 6, 16),
    body: (t, M) => {
      const c = M.clock;
      let b = `<circle cx="105" cy="97" r="74" fill="none" stroke="${t.line}"/>` + clockArcs(t, M, 105, 97, 20, 46)
        + [0, 6, 12, 18].map(h => { const a = h / 24 * 2 * Math.PI - Math.PI / 2; return tx((105 + 84 * Math.cos(a)).toFixed(1), (97 + 84 * Math.sin(a) + 4).toFixed(1), h, 10, t.sub, MID); }).join("")
        + tx(230, 36, "When you play best", 15, t.acc, B);
      if (!c.best) return b + tx(230, 80, "Needs 20+ games in", 15, t.ink, B) + tx(230, 100, "the last 64 days", 15, t.ink, B);
      return b + tx(230, 76, label2h(c.best.h), 26, t.ink, B) + tx(230, 98, `${Math.round(c.best.rate * 100)}% wins over ${c.best.n} games`, 13, t.sub)
        + `<text x="230" y="136" font-size="13" fill="${t.sub}">Worst <tspan fill="${t.loss}" font-weight="700">${label2h(c.worst.h)}</tspan>, ${Math.round(c.worst.rate * 100)}% wins</text>`
        + tx(230, 180, clip(`Hours in ${c.tz}`, 34), 12, t.sub);
    }
  },
  trophies: {
    name: "Trophy cabinet",
    head: M => ["Trophies", M.trophies.map(x => x[0]).filter(r => r !== "C").slice(0, 3).join(" · ") || "C", `${M.trophies.filter(x => x[0] !== "C").length} ranked`],
    mini: t => `<path d="M30,26 h32 v18 q0,12 -16,20 q-16,-8 -16,-20z" fill="${mix(t.bg, t.acc, .2)}" stroke="${t.acc}" stroke-width="2"/>` + tx(46, 51, "SS", 12, t.acc, `${B} ${MID}`),
    body: (t, M) => {
      const rc = {SS: t.acc, S: t.win, A: mix(t.acc, t.ink, .45), B: t.sub, C: t.line};
      return tx(20, 32, "Trophy cabinet", 15, t.acc, B) + M.trophies.map(([r, v, l], i) => { const x = 20 + i * 92, c = rc[r];
        return `<path d="M${x},46 h80 v44 q0,26 -40,44 q-40,-18 -40,-44z" fill="${mix(t.bg, c, .16)}" stroke="${c}" stroke-width="2"/>`
          + tx(x + 40, 96, r, 26, r === "C" ? t.sub : c, `${B} ${MID}`) + tx(x + 40, 160, v, 15, t.ink, `${B} ${MID}`) + tx(x + 40, 178, l, 11, t.sub, MID); }).join("");
    }
  }
};

function clockArcs(t, M, cx, cy, r0, len) {
  // hours with under 3 games get a stub: one or two results say nothing about form
  const hs = M.clock.hours, rates = hs.filter(h => h.n >= 3).map(h => h.w / h.n), lo = Math.min(...rates), hi = Math.max(...rates), mxn = Math.max(1, ...hs.map(h => h.n));
  const best = M.clock.best ? [M.clock.best.h, (M.clock.best.h + 1) % 24] : [];
  const p = (r, a) => `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`;
  return hs.map((h, i) => {
    if (!h.n) return "";
    const a0 = i / 24 * 2 * Math.PI - Math.PI / 2, a1 = (i + 1) / 24 * 2 * Math.PI - Math.PI / 2 - .03, r1 = r0 + 4 + (h.n < 3 ? 0 : len * (hi > lo ? (h.w / h.n - lo) / (hi - lo) : .5));
    return `<path d="M${p(r0, a0)}L${p(r1, a0)}A${r1.toFixed(1)},${r1.toFixed(1)} 0 0 1 ${p(r1, a1)}L${p(r0, a1)}A${r0},${r0} 0 0 0 ${p(r0, a0)}Z" fill="${best.includes(i) ? t.acc : t.sub}" opacity="${(.3 + .7 * h.n / mxn).toFixed(2)}"/>`;
  }).join("");
}

export function renderCard(M, o) {
  const t = THEMES[o.theme], c = CARDS[o.card];
  if (o.size === "s") {
    const [l, v, s] = c.head(M, o);
    return wrap(330, 96, t, o, `${c.name} for ${M.profile.username}`, c.mini(t, M, o) + tx(90, 36, clip(l, 30), 12, t.sub) + tx(90, 70, clip(v, 16), 24, t.ink, B) + tx(312, 70, clip(s, 16), 12, t.sub, END));
  }
  if (o.size === "m") return wrap(495, 195, t, o, `${c.name} for ${M.profile.username}`, c.body(t, M, o));
  const inner = o.card === "profile" ? CARDS.activity : c, p = M.profile, x0 = o.avatar ? 90 : 24;
  return wrap(840, 215, t, o, `${c.name} for ${p.username}`, (o.avatar ? avatar(t, M, 50, 50, 28) : "")
    + tx(x0, 46, clip(`${p.title ? `${p.title} ` : ""}${p.name}`, 20), 20, t.ink, B) + tx(x0, 68, clip([`@${p.username}`, p.league].filter(Boolean).join(" · "), 30), 12, t.sub)
    + shown(M, o).slice(0, 3).map((m, i) => tx(24, 118 + i * 32, m.label, 13, t.sub) + tx(96, 118 + i * 32, m.now, 18, t.ink, B) + wld(150, 110 + i * 32, 150, 6, m, t)).join("")
    + `<line x1="322" x2="322" y1="20" y2="195" stroke="${t.line}"/><g transform="translate(335,10)">${inner.body(t, M, o)}</g>`);
}

export function errorCard(message, o = {}) {
  const t = THEMES[o.theme] || THEMES.vinyl;
  return wrap(495, 120, t, {radius: o.radius ?? 10}, message, tx(24, 48, "chess-readme-card", 15, t.acc, B) + tx(24, 82, clip(message, 60), 15, t.ink));
}
