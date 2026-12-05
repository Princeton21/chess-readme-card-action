// GitHub Action entry. Inputs arrive as INPUT_<NAME> environment variables.
import {isAbsolute} from "node:path";
import {generateCards} from "./src/generate.js";

const input = name => (process.env[`INPUT_${name.toUpperCase()}`] || "").trim();
const escapeCmd = s => String(s).replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");

try {
  const out = input("out") || "chess-cards";
  if (isAbsolute(out) || out.split(/[\\/]/).includes("..")) throw new RangeError("out must be a folder inside the workspace");
  const files = await generateCards({username: input("username"), specs: input("cards").split("\n"), outDir: out, tz: input("tz") || "UTC", userAgent: input("user_agent") || undefined});
  console.log(`Wrote ${files.length} card(s) to ${out}: ${files.join(", ")}`);
} catch (err) {
  console.log(`::error::${escapeCmd(err.message)}`);
  process.exitCode = 1;
}
