// SVG card renderer: a clean chess-app panel with one 3D element per card. The 3D pieces are
// Blender-rendered sprites (src/sprites.js); boards and blocks are drawn in perspective here.
// GitHub's image proxy blocks remote fonts and images, so text uses system fonts and every image
// is a data: URI.
import {THEMES, BOARDS} from "./themes.js";
import {PIECES} from "./derive.js";
import {SPRITES, SPRITE_META as SM} from "./sprites.js";

export const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"}[c]));
const clip = (s, n) => { s = String(s ?? ""); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };
const f = v => Math.round(v * 10) / 10;
const n = v => Number(v).toLocaleString("en");
const plural = (k, w) => `${n(k)} ${w}${k === 1 ? "" : "s"}`;
const cap1 = s => s[0].toUpperCase() + s.slice(1);
const pad = h => String(h % 24).padStart(2, "0");
const slot = h => `${pad(h)}–${pad(h + 2)}`;
const shown = (M, o) => M.modes.filter(m => !o.hide.includes(m.k));
const top = ms => ms.reduce((a, m) => !a || m.now > a.now ? m : a, null);
const peak = ms => ms.reduce((a, m) => !a || m.best > a.best ? m : a, null);
const pts = a => a.map(([x, y]) => `${f(x)},${f(y)}`).join(" ");
const shade = (hex, k) => { const v = parseInt(hex.slice(1), 16), ch = s => Math.min(255, Math.round(((v >> s) & 255) * k)); return `#${[16, 8, 0].map(s => ch(s).toString(16).padStart(2, "0")).join("")}`; };
const GRADE = {SS: 5, S: 4, A: 3, B: 2, C: 1};

const T = (x, y, size, v, {w = 400, fill, a, ls, op} = {}) =>
  `<text x="${f(x)}" y="${f(y)}" font-size="${size}"${w !== 400 ? ` font-weight="${w}"` : ""}${fill ? ` fill="${fill}"` : ""}${a ? ` text-anchor="${a}"` : ""}${ls ? ` letter-spacing="${ls}"` : ""}${op ? ` opacity="${op}"` : ""}>${esc(v)}</text>`;
const CAP = (ctx, x, y, v, a) => T(x, y, 10.5, String(v).toUpperCase(), {w: 700, fill: ctx.t.sub, ls: ".09em", a});
const rise = (ctx, delay, body) => `<g class="r" style="animation-delay:${f(delay)}s">${body}</g>`;

// ---- 3D -------------------------------------------------------------------------------
// A Blender sprite standing with its base centre on (x, y); dw is the drawn width of the frame.
function sprite(ctx, key, x, y, dw) {
  ctx.used.add(key);
  const sc = dw / SM.w, sh = dw / SM.cmWide * 2; // shadow about a 2 cm piece base wide
  return `<ellipse cx="${f(x + sh * .06)}" cy="${f(y)}" rx="${f(sh * .5)}" ry="${f(sh * .17)}" fill="url(#psh)"/>`
    + `<use href="#s${key}" transform="translate(${f(x - SM.ax * dw)} ${f(y - SM.ay * SM.h * sc)}) scale(${+sc.toFixed(4)})"/>`;
}

// Isometric grid: a runs down-right, b runs down-left; up lifts in px.
const isoP = (ox, oy, hw) => (a, b, up = 0) => [ox + (a - b) * hw, oy + (a + b) * hw / 2 - up];
function box(P, a, b, sz, H, [top, left, right], base = 0) {
  const A = [a, b], B = [a + sz, b], C = [a + sz, b + sz], D = [a, b + sz], p = (q, u) => P(q[0], q[1], u);
  return `<polygon points="${pts([p(D, base), p(C, base), p(C, base + H), p(D, base + H)])}" fill="${left}"/>`
    + `<polygon points="${pts([p(B, base), p(C, base), p(C, base + H), p(B, base + H)])}" fill="${right}"/>`
    + `<polygon points="${pts([p(A, base + H), p(B, base + H), p(C, base + H), p(D, base + H)])}" fill="${top}"/>`;
}
const green = t => [t.gT, t.gL, t.gR], stone = t => [t.stoneT, t.stone, t.stoneR];

// A green plinth standing on (cx, cy) with a piece on top and an optional number on its left face.
function plinth(ctx, cx, cy, hw, H, key, face = "", dw = hw * 2.3) {
  const P = isoP(cx, cy - 1.3 * hw, hw), [tx, ty] = P(.65, .65, H), [fx, fy] = P(0, 1.3, H / 2);
  return `<ellipse cx="${f(cx + hw * .1)}" cy="${f(cy - hw * .5)}" rx="${f(hw * 1.55)}" ry="${f(hw * .62)}" fill="url(#psh)"/>` + box(P, 0, 0, 1.3, H, green(ctx.t))
    + (face ? `<text transform="matrix(1,.5,0,1,${f(fx + hw * .3)},${f(fy + 4)})" font-size="${f(hw * .37)}" font-weight="800" fill="#fff">${esc(face)}</text>` : "")
    + sprite(ctx, key, tx, ty, dw);
}

// The board seen from the player's seat; v = 0 is the near edge.
function perspBoard(ctx, {cx, farY, nearW, depth = 8.2, h = 6.4, thick = 8}, {board = [], move = null, white = true} = {}) {
  const {t, b: bd} = ctx, F = nearW * depth / 8, Z = v => depth + v, y0 = farY - F * h / Z(8);
  const P = (u, v) => [cx + F * u / Z(v), y0 + F * h / Z(v)];
  const sqAt = (col, row) => (white ? row : 7 - row) * 8 + (white ? col : 7 - col);
  const pos = sq => white ? [sq % 8, Math.floor(sq / 8)] : [7 - sq % 8, 7 - Math.floor(sq / 8)];
  const nl = P(-4, 0), nr = P(4, 0);
  let out = `<ellipse cx="${f(cx)}" cy="${f(nl[1] + thick + 4)}" rx="${f(nearW * .52)}" ry="5" fill="#000" opacity=".22"/>`
    + `<polygon points="${pts([nl, nr, [nr[0], nr[1] + thick], [nl[0], nl[1] + thick]])}" fill="${t.woodD}"/>`;
  for (let row = 7; row >= 0; row--) for (let col = 0; col < 8; col++) {
    const q = [P(col - 4, row), P(col - 3, row), P(col - 3, row + 1), P(col - 4, row + 1)], sq = sqAt(col, row);
    out += `<polygon points="${pts(q)}" fill="${(col + row) % 2 ? bd.L : bd.D}"/>`;
    if (move && (sq === move.from || sq === move.to)) out += `<polygon points="${pts(q)}" fill="${bd.hl}" opacity=".55"/>`;
  }
  for (let col = 0; col < 8; col++) { const [x, y] = P(col - 3.5, 0); out += T(x, y + thick - 2.2, 6.5, "abcdefgh"[white ? col : 7 - col], {w: 700, fill: bd.L, a: "middle", op: ".75"}); }
  for (const pc of [...board].sort((a, b) => pos(b.sq)[1] - pos(a.sq)[1])) {
    const [col, row] = pos(pc.sq), [px, py] = P(col - 3.5, row + .45), sq = F / Z(row + .45);
    let g = sprite(ctx, (pc.w ? "w" : "b") + pc.p, px, py, sq * SM.cmWide / SM.squareCm);
    if (ctx.o.anim && move && pc.sq === move.to) {
      const [fc, fr] = pos(move.from), [fx, fy] = P(fc - 3.5, fr + .45);
      ctx.css.push(`@keyframes mv{0%,35%{transform:translate(${f(fx - px)}px,${f(fy - py)}px)}100%{transform:none}}.mv{animation:mv 1.1s cubic-bezier(.65,0,.35,1) both}`);
      g = `<g class="mv">${g}</g>`;
    }
    out += g;
  }
  return out;
}

// The 64-day window as raised squares: height = games that day; hover or open the SVG for dates.
function isoActivity(ctx, ox, oy, hw, maxH) {
  const {t, M} = ctx, P = isoP(ox, oy, hw), days = M.activity.days, mx = Math.max(1, ...days), from = Date.parse(`${M.window.from}T00:00:00Z`);
  const label = i => new Date(from + i * 864e5).toLocaleDateString("en-GB", {weekday: "short", day: "numeric", month: "short", timeZone: "UTC"});
  let out = box(P, 0, 0, 8, 5, [t.woodD, shade(t.wood, .8), t.woodD]);
  const order = [...days.keys()].sort((i, j) => (i % 8 + Math.floor(i / 8)) - (j % 8 + Math.floor(j / 8)));
  for (const i of order) {
    const a = i % 8, b = Math.floor(i / 8), k = days[i], tip = `<title>${esc(label(i))} · ${plural(k, "game")}</title>`;
    if (!k) { const c = (a + b) % 2 ? t.stone : t.stoneT; out += `<g class="day">${tip}${box(P, a, b, 1, .01, [c, c, c], 5)}</g>`; continue; }
    const H = 3 + maxH * k / mx, r = k / mx, faces = [r > .66 ? t.gT : r > .33 ? t.g : shade(t.g, .9), t.gL, t.gR];
    out += `<g class="day">${tip}${rise(ctx, .15 + (a + b) * .045, box(P, a + .08, b + .08, .84, H, faces, 5))}</g>`;
    if (i === 63) { const [x, y] = P(a + .5, b + .5, 5 + H); out += `<circle cx="${f(x)}" cy="${f(y)}" r="2.2" fill="${t.ink}"/>`; }
  }
  return out;
}

// ---- shared pieces of layout ------------------------------------------------------------
function avatarHead(ctx, x, y) {
  const {M, o, t} = ctx, p = M.profile;
  const pic = o.avatar && p.avatar
    ? `<clipPath id="av"><rect x="${x}" y="${y}" width="44" height="44" rx="8"/></clipPath><image href="${esc(p.avatar)}" x="${x}" y="${y}" width="44" height="44" clip-path="url(#av)" preserveAspectRatio="xMidYMid slice"/>`
    : `<rect x="${x}" y="${y}" width="44" height="44" rx="8" fill="${t.gL}"/>` + T(x + 22, y + 30, 20, (p.username[0] || "?").toUpperCase(), {w: 800, fill: "#fff", a: "middle"});
  const meta = [p.username, p.country, p.league && `${p.league} league`].filter(Boolean).join(" · ");
  return pic + T(x + 56, y + 18, 17, clip(`${p.title ? `${p.title} ` : ""}${p.name}`, 26), {w: 700, fill: t.ink}) + T(x + 56, y + 37, 12, clip(meta, 46), {fill: t.sub});
}

const topPiece = M => PIECES.reduce((a, b) => M.mates.counts[b[0]] > M.mates.counts[a[0]] ? b : a);
const ranked = M => [...M.trophies].sort((x, y) => GRADE[y[0]] - GRADE[x[0]]);
const minN = M => Math.max(5, Math.round(M.clock.games * .03));

// ---- the six cards (M bodies draw in 495 x 195) ------------------------------------------
export const CARDS = {
  profile: {
    name: "Ratings",
    head: (M, o) => { const m = top(shown(M, o)); return m ? [`${m.label} rating`, n(m.now), `best ${n(m.best)}`] : ["Rating", "–", "no rated games"]; },
    mini: (ctx, cx, cy, s) => plinth(ctx, cx, cy, 14 * s, 14 * s, "wK"),
    body: ctx => {
      const {M, o, t} = ctx, ms = shown(M, o), best = top(ms), pk = peak(ms), A = M.accuracy;
      let b = avatarHead(ctx, 20, 20) + `<line x1="20" y1="78" x2="330" y2="78" stroke="${t.edge}"/>`;
      if (!ms.length) b += T(20, 120, 13, "No rated games yet", {fill: t.sub});
      ms.forEach((m, i) => { b += rise(ctx, .07 * i, CAP(ctx, 20 + i * 80, 99, m.label) + T(20 + i * 80, 124, 22, n(m.now), {w: 800, fill: m === best ? t.g : t.ink})); });
      const acc = A.n
        ? T(20, 178, 22, A.avg.toFixed(1), {w: 800, fill: t.ink}) + `<rect x="78" y="168" width="150" height="5" rx="2.5" fill="${t.track}"/><rect x="78" y="168" width="${f(1.5 * A.avg)}" height="5" rx="2.5" fill="${t.g}"/>`
          + `<line x1="${f(78 + 1.5 * A.best)}" y1="164" x2="${f(78 + 1.5 * A.best)}" y2="177" stroke="${t.ink}" stroke-width="1.5"/>`
          + T(238, 165, 10.5, `avg of ${n(A.n)} reviewed`, {fill: t.sub}) + T(238, 179, 10.5, `best ${A.best.toFixed(1)}`, {fill: t.sub})
        : T(20, 176, 12, "No games analysed by chess.com in the last 64 days", {fill: t.sub});
      b += rise(ctx, .3, CAP(ctx, 20, 152, "Accuracy") + acc);
      return b + rise(ctx, .25, plinth(ctx, 412, 132, 30, 34, "wK", pk ? n(pk.best) : "", 46)
        + T(412, 156, 10.5, pk ? `${pk.label} peak`.toUpperCase() : "NO RATING YET", {w: 700, fill: t.sub, a: "middle", ls: ".09em"})
        + (pk?.bestDate ? T(412, 171, 10.5, pk.bestDate, {fill: t.sub, a: "middle"}) : ""));
    }
  },
  activity: {
    name: "64-day activity",
    head: M => ["Games, last 64 days", n(M.activity.total), `${M.activity.streak}-day streak`],
    mini: (ctx, cx, cy, s) => isoActivity(ctx, cx, cy - 33 * s, 4.2 * s, 9 * s),
    body: ctx => {
      const {M, t} = ctx, a = M.activity;
      let b = isoActivity(ctx, 120, 52, 11.5, 24) + rise(ctx, 0, CAP(ctx, 258, 36, "Activity · last 64 days") + T(258, 92, 44, n(a.total), {w: 800, fill: t.ink}) + T(258, 113, 12.5, "games in 64 days", {fill: t.sub}));
      [[`${a.streak}d`, "streak"], [String(a.busiest || "–").slice(0, 3), "busiest"], [String(a.today), "today"]].forEach(([v, l], i) => {
        b += rise(ctx, .1 + .08 * i, T(258 + i * 74, 158, 18, v, {w: 700, fill: i ? t.ink : t.g}) + T(258 + i * 74, 176, 11, l, {fill: t.sub}));
      });
      return b;
    }
  },
  replay: {
    name: "Signature win",
    head: M => M.signature ? [`Highest-rated win, ${M.signature.tc}`, n(M.signature.opp), M.signature.method.replace(/^Won /, "")] : ["Highest-rated win", "–", "no wins yet"],
    mini: (ctx, cx, cy, s) => { const S = ctx.M.signature, pc = S && S.move && S.board.find(p => p.sq === S.move.to); return plinth(ctx, cx, cy, 14 * s, 14 * s, pc ? (pc.w ? "w" : "b") + pc.p : "wK"); },
    body: ctx => {
      const {M, t} = ctx, S = M.signature, x = 236;
      const b = perspBoard(ctx, {cx: 118, farY: 50, nearW: 212}, S || {});
      if (!S) return b + rise(ctx, 0, CAP(ctx, x, 36, "Signature win") + T(x, 70, 15, "No wins in the last 64 days", {w: 600, fill: t.ink}) + T(x, 90, 12, "Your highest-rated win shows here.", {fill: t.sub}));
      const foot = [S.tc, S.date, S.accuracy != null && `accuracy ${S.accuracy.toFixed(1)}`].filter(Boolean).join(" · ");
      return b + `<g class="f">` + CAP(ctx, x, 36, "Signature win") + T(x, 62, 18, `vs ${clip(S.oppName, 20)}`, {w: 700, fill: t.ink})
        + T(x, 81, 12.5, `${n(S.opp)} · you ${n(S.my)} · ${S.white ? "White" : "Black"}`, {fill: t.sub})
        + T(x, 128, 34, S.result, {w: 800, fill: t.g}) + T(x + 70, 112, 13, clip(S.method, 22), {w: 600, fill: t.ink}) + T(x + 70, 130, 12, plural(S.moves, "move"), {fill: t.sub})
        + T(x, 172, 12, foot, {fill: t.sub}) + `</g>`;
    }
  },
  mates: {
    name: "Checkmate tally",
    head: M => { const [l, nm] = topPiece(M); return ["Checkmates, last 64 days", n(M.mates.total), M.mates.total ? `${M.mates.counts[l]} by ${nm.toLowerCase()}` : "no mates yet"]; },
    mini: (ctx, cx, cy, s) => plinth(ctx, cx, cy, 14 * s, 14 * s, `w${topPiece(ctx.M)[0]}`),
    body: ctx => {
      const {M, t} = ctx, c = M.mates.counts, mx = Math.max(1, ...Object.values(c)), [tl, tn] = topPiece(M);
      let b = CAP(ctx, 20, 36, "Checkmates · last 64 days");
      PIECES.forEach(([p, name], i) => {
        const y = 60 + i * 19, w = 170 * c[p] / mx, lead = M.mates.total && p === tl;
        b += rise(ctx, .05 * i, T(20, y + 4, 12, name, {fill: lead ? t.ink : t.sub, w: lead ? 600 : 400})
          + `<rect x="78" y="${y - 4}" width="170" height="8" rx="4" fill="${t.track}"/>` + (c[p] ? `<rect x="78" y="${y - 4}" width="${f(Math.max(8, w))}" height="8" rx="4" fill="${lead ? t.g : t.stone}"/>` : "")
          + T(258, y + 4, 12, n(c[p]), {w: 700, fill: lead ? t.g : t.ink}));
      });
      const how = Object.entries(M.mates.winBy).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${v}`).join(" · ");
      b += T(20, 182, 11, clip(how || "No wins yet", 52), {fill: t.sub});
      return b + rise(ctx, .25, plinth(ctx, 412, 132, 30, 34, `w${tl}`, M.mates.total ? n(c[tl]) : "", 50)
        + T(412, 156, 10.5, M.mates.total ? `${tn} mates`.toUpperCase() : "NO MATES YET", {w: 700, fill: t.sub, a: "middle", ls: ".09em"})
        + T(412, 171, 10.5, `${plural(M.mates.total, "mate")} in all`, {fill: t.sub, a: "middle"}));
    }
  },
  clock: {
    name: "Best hours",
    head: M => M.clock.best ? ["Best hours", slot(M.clock.best.h), `${Math.round(M.clock.best.rate * 100)}% won`] : ["Best hours", "–", "needs 20+ games"],
    mini: (ctx, cx, cy, s) => box(isoP(cx, cy - 13 * s, 10 * s), 0, 0, 1.3, 34 * s, green(ctx.t)),
    body: ctx => {
      const {M, t} = ctx, {slots, best, worst, tz} = M.clock, low = minN(M), x0 = 22, bw = 19, gap = 6.2, base = 160, H = 100;
      let b = CAP(ctx, 20, 36, clip(`Win rate by hour · ${tz.replace(/_/g, " ")}`, 44)) + `<line x1="20" y1="${base - H / 2}" x2="320" y2="${base - H / 2}" stroke="${t.edge}" stroke-dasharray="3 3"/>`;
      slots.forEach((s, i) => {
        const x = x0 + i * (bw + gap), h = s.n ? Math.max(3, H * s.w / s.n) : 0, isBest = best && s.h === best.h;
        if (isBest) {
          const d = 6;
          b += rise(ctx, .3, `<polygon points="${pts([[x, base - h], [x + d, base - h - d / 2], [x + bw + d, base - h - d / 2], [x + bw, base - h]])}" fill="${t.gT}"/>`
            + `<polygon points="${pts([[x + bw, base - h], [x + bw + d, base - h - d / 2], [x + bw + d, base - d / 2], [x + bw, base]])}" fill="${t.gR}"/>`
            + `<rect x="${f(x)}" y="${f(base - h)}" width="${bw}" height="${f(h)}" fill="${t.gL}"/>` + T(x + bw / 2 + 3, base - h - 9, 11, `${Math.round(best.rate * 100)}%`, {w: 700, fill: t.g, a: "middle"}));
        } else if (s.n) b += rise(ctx, .03 * i, `<rect x="${f(x)}" y="${f(base - h)}" width="${bw}" height="${f(h)}" rx="2" fill="${worst && s.h === worst.h ? t.r : t.stone}" opacity="${s.n < low ? .35 : 1}"/>`);
        else b += `<rect x="${f(x)}" y="${base - 2}" width="${bw}" height="2" fill="${t.track}"/>`;
        if (i % 2 === 0) b += T(x + bw / 2, base + 14, 9.5, pad(s.h), {fill: t.sub, a: "middle"});
      });
      if (!best) return b + T(350, 92, 14, "Needs 20+ games", {w: 600, fill: t.ink}) + T(350, 112, 11.5, `${plural(M.clock.games, "game")} so far`, {fill: t.sub});
      return b + rise(ctx, .35, CAP(ctx, 350, 60, "Best hours") + T(350, 92, 28, slot(best.h), {w: 800, fill: t.g})
        + T(350, 112, 11.5, `${Math.round(best.rate * 100)}% won · ${plural(best.n, "game")}`, {fill: t.sub})
        + (worst && worst.h !== best.h ? T(350, 150, 11.5, `Toughest ${slot(worst.h)}`, {w: 600, fill: t.ink}) + T(350, 166, 11.5, `${Math.round(worst.rate * 100)}% won`, {fill: t.sub}) : "")
        + T(350, 184, 9.5, `faded: under ${low} games`, {fill: t.sub}));
    }
  },
  trophies: {
    name: "Prize list",
    head: M => { const [r, v, lab] = ranked(M)[0]; return r === "C" ? ["Prize list", "–", "no grades yet"] : [`${cap1(lab)}, grade ${r}`, v, `${M.trophies.filter(x => x[0] !== "C").length} of 5 graded`]; },
    mini: (ctx, cx, cy, s) => plinth(ctx, cx, cy, 14 * s, 14 * s, "wQ"),
    body: ctx => {
      const {M, t} = ctx;
      let b = CAP(ctx, 20, 36, "Prize list");
      M.trophies.forEach(([r, v, lab], i) => {
        const y = 62 + i * 26, hi = GRADE[r] >= 4;
        b += rise(ctx, .05 * i, T(20, y, 13, cap1(lab), {fill: t.ink}) + T(232, y, 14, v, {w: 700, fill: t.ink, a: "end"})
          + `<rect x="246" y="${y - 13}" width="34" height="18" rx="5" fill="${hi ? t.g : r === "C" ? "none" : t.stone}"${r === "C" ? ` stroke="${t.edge}"` : ""}/>`
          + T(263, y, 11, r, {w: 800, fill: hi ? "#fff" : r === "C" ? t.sub : t.ink, a: "middle"}))
          + (i < 4 ? `<line x1="20" y1="${y + 10}" x2="280" y2="${y + 10}" stroke="${t.edge}"/>` : "");
      });
      const podium = ranked(M).slice(0, 3), P = isoP(412, 112, 13);
      const SHORT = {"peak rating": "Peak", "games played": "Games", "puzzle rush": "Rush", "giant killer": "Giant", "win streak": "Streak"};
      let p = `<ellipse cx="414" cy="118" rx="66" ry="10" fill="url(#psh)"/>`;
      for (const [k, H, at] of [[1, 40, -1.7], [0, 56, 0], [2, 28, 1.7]]) {
        const [r, , lab] = podium[k], a = at - .6, bb = -at - .6, [tx, ty] = P(a + .6, bb + .6, H), [lx, ly] = P(a + 1.2, bb + 1.2);
        p += box(P, a, bb, 1.2, H, GRADE[r] >= 4 ? green(t) : stone(t)) + T(tx, ty - 6, 15, r, {w: 800, fill: GRADE[r] >= 4 ? t.g : t.ink, a: "middle"})
          + T(lx - 7, ly + 16, 10, SHORT[lab] || clip(lab, 8), {w: 600, fill: t.sub, a: "middle"});
      }
      return b + rise(ctx, .25, p);
    }
  }
};

// ---- frame ------------------------------------------------------------------------------
function style(ctx) {
  const anim = ctx.o.anim ? `@keyframes rise{from{opacity:0;transform:translateY(7px)}to{opacity:1;transform:none}}@keyframes fade{from{opacity:0}to{opacity:1}}.r{animation:rise .6s cubic-bezier(.16,1,.3,1) both}.f{animation:fade .5s ease-out both}${ctx.css.join("")}` : "";
  return `<style>text{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;font-variant-numeric:tabular-nums}${anim}`
    + `.day:hover>*{filter:brightness(1.3)}@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>`;
}

function wrap(ctx, w, h, title, desc, body) {
  const {o, t} = ctx;
  const defs = `<radialGradient id="psh"><stop offset=".3" stop-color="#000" stop-opacity=".42"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>`
    + [...ctx.used].map(k => `<image id="s${k}" width="${SM.w}" height="${SM.h}" href="${SPRITES[k]}"/>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-labelledby="ct cd"><title id="ct">${esc(title)}</title><desc id="cd">${esc(desc)}</desc>`
    + `${style(ctx)}<defs>${defs}<clipPath id="cp"><rect width="${w}" height="${h}" rx="${o.radius}"/></clipPath></defs>`
    + `<g clip-path="url(#cp)"><rect width="${w}" height="${h}" fill="${t.bg}"/>${body}</g>`
    + `<rect x=".5" y=".5" width="${w - 1}" height="${h - 1}" rx="${Math.max(0, o.radius - .5)}" fill="none" stroke="${t.edge}"/></svg>`;
}

// S card, and the left panel of L: the card's headline number beside a small 3D element.
function summary(ctx, c, x, y, s) {
  const {M, o, t} = ctx, [lab, v, sub] = c.head(M, o);
  return c.mini(ctx, x + 40 * s, y + 70 * s, s) + rise(ctx, .1, CAP(ctx, x + 88 * s, y + 32 * s, clip(lab, 28))
    + T(x + 88 * s, y + 62 * s, 26 * s, clip(v, 12), {w: 800, fill: t.ink}) + T(x + 88 * s, y + 80 * s, 11 * s, clip(sub, 30), {fill: t.sub}));
}

export function renderCard(M, o) {
  const c = CARDS[o.card], ctx = {M, o, t: THEMES[o.theme] || THEMES.dark, b: BOARDS[o.board] || BOARDS.green, used: new Set(), css: []};
  const [lab, v, sub] = c.head(M, o);
  let body;
  if (o.size === "s") body = summary(ctx, c, 0, 0, 1);
  else if (o.size === "m") body = c.body(ctx);
  else {
    const right = o.card === "profile" ? CARDS.activity : c;
    body = summary(ctx, c, 6, 42, 1.35) + `<line x1="338" y1="20" x2="338" y2="195" stroke="${ctx.t.edge}"/><g transform="translate(345 10)">${right.body(ctx)}</g>`;
  }
  const [w, h] = {s: [330, 96], m: [495, 195], l: [840, 215]}[o.size];
  return wrap(ctx, w, h, `${c.name}: ${M.profile.username}`, `${lab} ${v}, ${sub}. Unofficial chess.com stats card.`, body);
}

export function errorCard(message, o = {}) {
  const ctx = {M: null, o: {radius: o.radius ?? 10, anim: false}, t: THEMES[o.theme] || THEMES.dark, b: BOARDS.green, used: new Set(), css: []};
  const body = plinth(ctx, 52, 96, 16, 16, "wK") + CAP(ctx, 100, 50, "Promote") + T(100, 76, 14, clip(message, 52), {w: 600, fill: ctx.t.ink});
  return wrap(ctx, 495, 120, "Promote card notice", message, body);
}
