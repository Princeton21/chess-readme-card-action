// Self-host path (CLI and GitHub Action): fetch once, write one SVG per spec.
// A spec is "<file>.svg?card=..&size=..&theme=..", the hosted URL's query string.
import {mkdir, writeFile} from "node:fs/promises";
import {join} from "node:path";
import {makeClient} from "./chesscom.js";
import {derive, windowMonths} from "./derive.js";
import {renderCard} from "./cards.js";
import {parseOptions, validTz} from "./options.js";

const FILE_RE = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,63}\.svg$/;

export function parseSpec(spec, username) {
  const [file, query = ""] = spec.trim().split("?");
  if (!FILE_RE.test(file) || file.includes("..")) throw new RangeError(`bad file name: ${file}`);
  const params = new URLSearchParams(query);
  params.set("username", username);
  const o = parseOptions(params);
  if (o.error) throw new RangeError(o.error);
  return {file, o};
}

export async function generateCards({username, specs, outDir, tz = "UTC", userAgent, fetchImpl, now = Date.now()}) {
  if (!validTz(tz)) throw new RangeError(`bad time zone: ${tz}`);
  const jobs = specs.filter(s => s.trim()).map(s => parseSpec(s, username)); // validate before any network call
  if (!jobs.length) throw new RangeError("no cards requested");
  const raw = await makeClient({userAgent, fetchImpl}).fetchPlayer(username, {months: windowMonths(now)});
  const model = derive(raw, {username, tz, now});
  await mkdir(outDir, {recursive: true});
  for (const {file, o} of jobs) await writeFile(join(outDir, file), renderCard(model, o));
  return jobs.map(j => j.file);
}
