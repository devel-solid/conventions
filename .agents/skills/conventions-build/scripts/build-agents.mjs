import { createRequire as createNodeRequire } from 'node:module'; const require = createNodeRequire(import.meta.url);

// <define:__CONVENTIONS_RUNTIME__>
var define_CONVENTIONS_RUNTIME_default = { caller: "conventions-build", entry: "33b50b77de444409165507677b7dcd7b1df4d84a2a0cb092ec31c7b0c64b35ba", build: "33b50b77de444409165507677b7dcd7b1df4d84a2a0cb092ec31c7b0c64b35ba", runtime: "7aae4a84faff421fc7ea21d39f37dea4d7e496090a14e61a924022aac052876f" };

// skills/conventions-build/scripts/build-agents.mjs
import { parseArgs } from "node:util";
import { resolve as resolve2 } from "node:path";
import { pathToFileURL as pathToFileURL2 } from "node:url";

// src/load-runtime.mjs
import * as nodeFs from "node:fs";
import { createHash } from "node:crypto";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

// src/product.mjs
var BUILD_SKILL = "conventions-build";
var RUNTIME = "scripts/lib/index.mjs";
var NOTICES = "scripts/THIRD-PARTY-NOTICES.txt";
var PRODUCT_SUPPORT = {
  "conventions-write": ["references/writing-examples.md"],
  [BUILD_SKILL]: ["scripts/build-agents.mjs", RUNTIME],
  "conventions-optimize": [
    "scripts/review-conventions.mjs",
    "references/refactoring-examples.md"
  ]
};
var PRODUCT_SKILLS = Object.keys(PRODUCT_SUPPORT);
var DISTRIBUTED_SUPPORT = {
  ...PRODUCT_SUPPORT,
  [BUILD_SKILL]: [...PRODUCT_SUPPORT[BUILD_SKILL], NOTICES]
};

// src/load-runtime.mjs
var fold = (value) => value.normalize("NFC").toLowerCase();
var utf8 = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
function digest(bytes) {
  const text = typeof bytes === "string" ? bytes : utf8.decode(bytes);
  return createHash("sha256").update(text.replaceAll("\r\n", "\n")).digest("hex");
}
function safeFile(file, projectRoot, fs) {
  const absolute = resolve(file), chain = [];
  let current = absolute;
  while (true) {
    chain.unshift(current);
    const parent = dirname(current);
    if (parent === current) break;
    current = parent;
  }
  const rootIndex = chain.indexOf(projectRoot);
  if (rootIndex < 0) throw new Error("Skill path outside the project.");
  for (let i = 0; i < chain.length; i++) {
    const path = chain[i], stat = fs.lstatSync(path), leaf = i === chain.length - 1;
    if (stat.isSymbolicLink() || !leaf && !stat.isDirectory() || leaf && !stat.isFile() || stat.isFile() && stat.nlink > 1)
      throw new Error("Unsafe linked, aliased, or nonregular skill path.");
    if (i > rootIndex) {
      const actual = path.slice(chain[i - 1].length).replace(/^[/\\]/u, "");
      if (fs.readdirSync(chain[i - 1]).some((name) => fold(name) === fold(actual) && name !== actual))
        throw new Error("Portable path alias in skill discovery.");
    }
  }
  return absolute;
}
async function verifiedRuntime(directory, expected, { fs = nodeFs, load = (url) => import(url) } = {}) {
  try {
    const projectRoot = resolve(directory, "../..");
    const base = join(directory, BUILD_SKILL);
    const runtime = join(base, RUNTIME);
    for (const [file, hash] of [
      [join(directory, expected.caller, "SKILL.md"), expected.entry],
      [join(base, "SKILL.md"), expected.build],
      [runtime, expected.runtime]
    ]) {
      if (digest(fs.readFileSync(safeFile(file, projectRoot, fs))) !== hash)
        throw new Error("Mismatched resource " + file);
    }
    return await load(pathToFileURL(runtime).href);
  } catch (error) {
    throw new Error(
      "Shared runtime unavailable. Run conventions install to repair this project. " + error.message,
      { cause: error }
    );
  }
}
async function loadRuntime(url) {
  if (false) return null;
  const directory = fileURLToPath(new URL("../../", url));
  try {
    return await verifiedRuntime(directory, define_CONVENTIONS_RUNTIME_default);
  } catch (error) {
    if (!process.argv[1] || pathToFileURL(resolve(process.argv[1])).href !== url)
      throw error;
    const result = {
      schemaVersion: 1,
      command: process.argv[2] ?? "unknown",
      ok: false,
      changes: [],
      diagnostics: [{ code: "RUNTIME_UNAVAILABLE", message: error.message }]
    };
    nodeFs.writeSync(1, JSON.stringify(result) + "\n");
    process.exit(3);
  }
}

// skills/conventions-build/scripts/build-agents.mjs
var { execute } = await loadRuntime(import.meta.url);
async function run(args = process.argv.slice(2), dependencies = {}) {
  let command = "unknown";
  try {
    const { values, positionals, tokens } = parseArgs({
      args,
      allowPositionals: true,
      tokens: true,
      strict: true,
      options: {
        "repo-root": { type: "string" },
        json: { type: "boolean" },
        "dry-run": { type: "boolean" },
        check: { type: "boolean" }
      }
    });
    const seen = tokens.filter((t) => t.kind === "option").map((t) => t.name);
    command = positionals[0] ?? "unknown";
    if (positionals.length !== 1 || !["validate", "sync"].includes(command) || new Set(seen).size !== seen.length || values["dry-run"] && values.check || command === "validate" && (values["dry-run"] || values.check) || values["repo-root"] !== void 0 && !values["repo-root"].trim())
      throw new Error(
        "Use validate or sync [--dry-run | --check], with --repo-root and --json."
      );
    return await execute(
      command,
      {
        repoRoot: resolve2(values["repo-root"] ?? "."),
        dryRun: values["dry-run"],
        check: values.check
      },
      dependencies
    );
  } catch (error) {
    return {
      exitCode: 2,
      result: {
        schemaVersion: 1,
        command,
        ok: false,
        changes: [],
        diagnostics: [{ code: "USAGE", message: error.message }]
      }
    };
  }
}
if (process.argv[1] && pathToFileURL2(resolve2(process.argv[1])).href === import.meta.url) {
  const response = await run();
  process.stdout.write(JSON.stringify(response.result) + "\n");
  process.exitCode = response.exitCode;
}
export {
  run
};
