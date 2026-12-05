// Allow-list parsing for card options. Same keys for the hosted URL and the Action.
import {USERNAME_RE} from "./chesscom.js";
import {CARDS} from "./cards.js";
import {THEMES, BOARDS} from "./themes.js";
import {MODES} from "./derive.js";

const SIZES = ["s", "m", "l"];
const MODE_KEYS = MODES.map(([k]) => k);

export function validTz(tz) {
  if (!/^[A-Za-z0-9_/+-]{1,64}$/.test(tz)) return false;
  try { new Intl.DateTimeFormat("en", {timeZone: tz}); return true; } catch { return false; }
}

export function parseOptions(params) {
  const get = k => String(params.get(k) ?? "").slice(0, 64);
  const username = get("username");
  if (!USERNAME_RE.test(username)) return {error: "Invalid chess.com username"};
  const radius = Number.parseInt(get("radius"), 10);
  return {
    username,
    card: Object.hasOwn(CARDS, get("card")) ? get("card") : "profile",
    size: SIZES.includes(get("size")) ? get("size") : "m",
    theme: Object.hasOwn(THEMES, get("theme")) ? get("theme") : "dark",
    board: Object.hasOwn(BOARDS, get("board")) ? get("board") : "green",
    hide: get("hide").split(",").filter(k => MODE_KEYS.includes(k)),
    avatar: get("avatar") !== "false",
    anim: get("animations") !== "false",
    radius: Number.isInteger(radius) ? Math.min(20, Math.max(0, radius)) : 10,
    tz: validTz(get("tz")) ? get("tz") : "UTC"
  };
}
