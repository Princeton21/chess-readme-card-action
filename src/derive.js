// Turns raw chess.com data into the small, JSON-safe model the cards draw from.
const TCN = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!?{~}(^)[_]@#$,./&-*++=";
const DRAWS = new Set(["agreed", "repetition", "stalemate", "insufficient", "50move", "timevsinsufficient"]);
const WIN_BY = {checkmated: "Checkmate", resigned: "Resignation", timeout: "On time", abandoned: "Abandoned"};
export const MODES = [["rapid", "Rapid"], ["blitz", "Blitz"], ["bullet", "Bullet"], ["daily", "Daily"]];
export const PIECES = [["Q", "Queen"], ["R", "Rook"], ["N", "Knight"], ["B", "Bishop"], ["P", "Pawn"], ["K", "King"]];

// Last move of a chess.com TCN string as 0..63 square indexes (a1 = 0, h8 = 63).
export function lastMove(tcn) {
  if (typeof tcn !== "string" || tcn.length < 2) return null;
  const from = TCN.indexOf(tcn.at(-2));
  let to = TCN.indexOf(tcn.at(-1));
  if (from < 0 || from > 63 || to < 0) return null;
  if (to > 63) to = from + (from < 16 ? -8 : 8) + ((to - 64) % 3) - 1; // promotion
  return {from, to};
}

export function fenBoard(fen) {
  const rows = String(fen || "").split(" ")[0].split("/");
  if (rows.length !== 8) return [];
  const out = [];
  rows.forEach((row, i) => {
    let file = 0;
    for (const ch of row) {
      if (ch >= "1" && ch <= "8") file += Number(ch);
      else if ("prnbqkPRNBQK".includes(ch) && file < 8) out.push({sq: (7 - i) * 8 + file++, p: ch.toUpperCase(), w: ch < "a"});
    }
  });
  return out;
}

export function sanMoves(pgn) {
  return String(pgn || "").slice(0, 200_000)
    .replace(/^\[[^\]\n]*\]$/gm, " ")
    .replace(/\{[^}]*\}/g, " ")
    .replace(/\d+\.(\.\.)?/g, " ")
    .split(/\s+/)
    .filter(t => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));
}

const matingPiece = pgn => { const m = sanMoves(pgn).findLast(t => t.endsWith("#")); return !m ? null : m.startsWith("O-O") ? "R" : /^[KQRBN]/.test(m) ? m[0] : "P"; };

const tcLabel = tc => {
  if (!tc || tc.includes("/")) return "Daily";
  const [base, inc = "0"] = tc.split("+");
  return Number(base) < 60 ? `${base}s|${inc}` : `${Math.round(Number(base) / 60)}|${inc}`;
};

const rank = (v, [ss, s, a, b]) => v >= ss ? "SS" : v >= s ? "S" : v >= a ? "A" : v >= b ? "B" : "C";

const countryName = url => {
  const code = String(url || "").split("/").pop();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  try { return new Intl.DisplayNames(["en"], {type: "region"}).of(code); } catch { return code; }
};

// Archive months ("YYYY/MM") that can hold games from the 64-day window, with a day of slack for time zones.
export function windowMonths(now = Date.now()) {
  const start = new Date(now - 65 * 86_400_000), end = new Date(now + 86_400_000), out = [];
  for (let y = start.getUTCFullYear(), m = start.getUTCMonth(); y < end.getUTCFullYear() || (y === end.getUTCFullYear() && m <= end.getUTCMonth()); m === 11 ? (y++, m = 0) : m++) {
    out.push(`${y}/${String(m + 1).padStart(2, "0")}`);
  }
  return out;
}

export function derive(raw, {username, tz = "UTC", now = Date.now()}) {
  const me = username.toLowerCase();
  const fmt = opts => new Intl.DateTimeFormat("en-GB", {timeZone: tz, ...opts});
  const dayFmt = new Intl.DateTimeFormat("en-CA", {timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit"});
  const hourFmt = fmt({hour: "numeric", hourCycle: "h23"});
  const wdayFmt = fmt({weekday: "long"});
  const shortDate = fmt({day: "numeric", month: "short"});
  const longDate = fmt({day: "numeric", month: "short", year: "numeric"});
  const {profile = {}, stats = {}} = raw;

  // 64 days, a1 = 63 days ago, h8 = today (in tz). Every game-based stat uses this window.
  const [y, m, d] = dayFmt.format(now).split("-").map(Number);
  const keys = Array.from({length: 64}, (_, i) => new Date(Date.UTC(y, m - 1, d - 63 + i)).toISOString().slice(0, 10));
  const inWindow = new Set(keys);

  const games = (raw.games || [])
    .filter(g => g.rules === "chess" && g.white && g.black && g.end_time && inWindow.has(dayFmt.format(g.end_time * 1000)))
    .map(g => {
      const white = String(g.white.username).toLowerCase() === me;
      const mine = white ? g.white : g.black, opp = white ? g.black : g.white;
      return {end: g.end_time * 1000, white, my: mine.rating, opp: opp.rating, oppName: String(opp.username || "?").slice(0, 32), oppResult: opp.result,
        res: mine.result === "win" ? "W" : DRAWS.has(mine.result) ? "D" : "L", acc: Number(g.accuracies?.[white ? "white" : "black"]), pgn: g.pgn, fen: g.fen, tcn: g.tcn, tc: g.time_control};
    })
    .sort((a, b) => a.end - b.end);
  const wins = games.filter(g => g.res === "W");

  const perDay = {}, perWeekday = {};
  for (const g of games) {
    const k = dayFmt.format(g.end), w = wdayFmt.format(g.end);
    perDay[k] = (perDay[k] || 0) + 1;
    perWeekday[w] = (perWeekday[w] || 0) + 1;
  }
  const days = keys.map(k => perDay[k] || 0);
  let streak = 0, streakAt = 0, run = 0;
  days.forEach((n, i) => { run = n ? run + 1 : 0; if (run > streak) [streak, streakAt] = [run, i - run + 1]; });
  const busiest = Object.entries(perWeekday).sort((a, b) => b[1] - a[1])[0]?.[0] || null;

  const mateCount = Object.fromEntries(PIECES.map(([p]) => [p, 0]));
  for (const g of wins) if (g.oppResult === "checkmated") { const p = matingPiece(g.pgn); if (p) mateCount[p]++; }
  const winBy = {};
  for (const g of wins) { const k = WIN_BY[g.oppResult] || "Other"; winBy[k] = (winBy[k] || 0) + 1; }

  const hours = Array.from({length: 24}, () => ({n: 0, w: 0}));
  for (const g of games) { const h = Number(hourFmt.format(g.end)) % 24; hours[h].n++; if (g.res === "W") hours[h].w++; }
  // twelve fixed two-hour rounds, the columns of the timetable card
  const slots = Array.from({length: 12}, (_, i) => ({h: 2 * i, n: hours[2 * i].n + hours[2 * i + 1].n, w: hours[2 * i].w + hours[2 * i + 1].w}));
  let best = null, worst = null;
  if (games.length >= 20) {
    const minN = Math.max(5, Math.round(games.length * 0.03));
    for (const {h, n, w} of slots) {
      if (n < minN) continue;
      const slot = {h, n, rate: w / n};
      if (!best || slot.rate > best.rate) best = slot;
      if (!worst || slot.rate < worst.rate) worst = slot;
    }
  }

  let sig = null;
  for (const g of wins) if (Number.isFinite(g.opp) && (!sig || g.opp >= sig.opp)) sig = g;
  const sigPiece = sig && PIECES.find(([p]) => p === matingPiece(sig.pgn))?.[1];
  const signature = sig && {
    opp: sig.opp, my: sig.my, oppName: sig.oppName, result: sig.white ? "1–0" : "0–1", gap: sig.opp - sig.my, moves: Math.ceil(sanMoves(sig.pgn).length / 2), tc: tcLabel(sig.tc), date: shortDate.format(sig.end),
    method: sig.oppResult === "checkmated" ? (sigPiece ? `${sigPiece} mate` : "Checkmate") : WIN_BY[sig.oppResult] ? `Won by ${WIN_BY[sig.oppResult].toLowerCase()}` : "Win",
    mate: sig.oppResult === "checkmated", white: sig.white, accuracy: Number.isFinite(sig.acc) ? sig.acc : null, board: fenBoard(sig.fen), move: lastMove(sig.tcn)
  };

  // accuracy only exists for games chess.com has analysed (Game Review); average what is there
  const accs = games.map(g => g.acc).filter(a => Number.isFinite(a) && a >= 0 && a <= 100);
  const accuracy = {n: accs.length, avg: accs.length ? Math.round(10 * accs.reduce((a, b) => a + b, 0) / accs.length) / 10 : null, best: accs.length ? Math.max(...accs) : null};

  let winStreak = 0; run = 0;
  for (const g of games) { run = g.res === "W" ? run + 1 : 0; winStreak = Math.max(winStreak, run); }

  const modes = MODES.flatMap(([k, label]) => {
    const s = stats[`chess_${k}`];
    if (!s?.last?.rating) return [];
    const r = s.record || {};
    return [{k, label, now: s.last.rating, best: s.best?.rating ?? s.last.rating, bestDate: s.best?.date ? longDate.format(s.best.date * 1000) : null, w: r.win || 0, l: r.loss || 0, d: r.draw || 0}];
  });
  const peak = Math.max(0, ...modes.map(x => x.best));
  const played = modes.reduce((a, x) => a + x.w + x.l + x.d, 0);
  const rush = stats.puzzle_rush?.best?.score || 0;
  const giant = Math.max(0, ...wins.filter(g => Number.isFinite(g.opp) && Number.isFinite(g.my)).map(g => g.opp - g.my));

  return {
    profile: {
      username: String(profile.url || "").split("/").pop() || profile.username || username,
      name: profile.name || profile.username || username, title: profile.title || null, league: profile.league || null,
      country: countryName(profile.country), fed: String(profile.country || "").split("/").pop().match(/^[A-Z]{2}$/)?.[0] || null, followers: profile.followers || 0,
      lastOnline: profile.last_online ? shortDate.format(profile.last_online * 1000) : null, avatar: raw.avatar || null
    },
    modes,
    puzzles: {peak: stats.tactics?.highest?.rating || null, rush},
    accuracy,
    activity: {days, total: days.reduce((a, b) => a + b, 0), streak, streakAt, busiest, today: days[63]},
    mates: {counts: mateCount, total: Object.values(mateCount).reduce((a, b) => a + b, 0), winBy, wins: wins.length},
    clock: {hours, slots, best, worst, games: games.length, tz},
    signature,
    trophies: [
      [rank(peak, [2200, 1900, 1600, 1300]), peak.toLocaleString("en"), "peak rating"],
      [rank(played, [5000, 2000, 1000, 300]), played.toLocaleString("en"), "games played"],
      [rank(rush, [40, 30, 20, 10]), String(rush), "puzzle rush"],
      [rank(giant, [400, 300, 200, 100]), giant ? `+${giant}` : "–", "giant killer"],
      [rank(winStreak, [15, 10, 7, 4]), String(winStreak), "win streak"]
    ],
    window: {from: keys[0], to: keys[63], games: games.length},
    updated: new Date(now).toISOString()
  };
}
