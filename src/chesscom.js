// chess.com Published-Data API client. Requests run one at a time: the API allows
// unlimited serial access but may answer parallel requests with 429.
const BASE = "https://api.chess.com/pub/player/";
const AVATAR_HOST = "images.chesscomfiles.com";
const AVATAR_MAX_BYTES = 300_000;
const IMAGE_MAGIC = {"image/jpeg": [0xff, 0xd8], "image/png": [0x89, 0x50], "image/gif": [0x47, 0x49], "image/webp": [0x52, 0x49]};

export const USERNAME_RE = /^[A-Za-z0-9_-]{3,25}$/;
export class NotFound extends Error {}

export function makeClient({userAgent = "Promote/1.0 (+https://github.com/Princeton21/chess-readme-card)", fetchImpl = globalThis.fetch, timeoutMs = 15_000} = {}) {
  async function get(url, init = {}) {
    const res = await fetchImpl(url, {headers: {"User-Agent": userAgent}, signal: AbortSignal.timeout(timeoutMs), ...init});
    if (res.status === 404 || res.status === 410) throw new NotFound(url);
    if (!res.ok) throw new Error(`chess.com answered ${res.status}`);
    return res;
  }

  async function avatar(url) {
    try {
      const u = new URL(url);
      if (u.protocol !== "https:" || u.hostname !== AVATAR_HOST) return null;
      // never follow a redirect off the CDN; Workers reject "error", and a manual 3xx fails get()'s ok check
      const res = await get(u.href, {redirect: "manual"});
      const type = (res.headers.get("content-type") || "").split(";")[0].trim();
      const buf = new Uint8Array(await res.arrayBuffer());
      const magic = IMAGE_MAGIC[type];
      if (!magic || buf.length > AVATAR_MAX_BYTES || buf[0] !== magic[0] || buf[1] !== magic[1]) return null;
      let bin = "";
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return `data:${type};base64,${btoa(bin)}`;
    } catch {
      return null; // the card falls back to an initial
    }
  }

  // months: archive months to load, as "YYYY/MM" (see windowMonths in derive.js)
  async function fetchPlayer(username, {months = [], withAvatar = true} = {}) {
    if (!USERNAME_RE.test(username)) throw new RangeError("invalid username");
    const base = BASE + username.toLowerCase();
    const profile = await (await get(base)).json();
    const stats = await (await get(`${base}/stats`)).json();
    const {archives = []} = await (await get(`${base}/games/archives`)).json();
    const wanted = new Set(months.map(mo => `${base}/games/${mo}`));
    const games = [];
    for (const url of archives) {
      if (!wanted.has(url)) continue;
      const {games: g = []} = await (await get(url)).json();
      games.push(...g);
    }
    return {profile, stats, games, avatar: withAvatar && profile.avatar ? await avatar(profile.avatar) : null};
  }

  return {fetchPlayer};
}
