import { createRequire as createNodeRequire } from 'node:module'; const require = createNodeRequire(import.meta.url);

// <define:__CONVENTIONS_RUNTIME__>
var define_CONVENTIONS_RUNTIME_default = { caller: "conventions-optimize", entry: "9ac0ac8d00a16c54a86713951599bd524520e13cd532205f775eebc8b443500f", build: "33b50b77de444409165507677b7dcd7b1df4d84a2a0cb092ec31c7b0c64b35ba", runtime: "7aae4a84faff421fc7ea21d39f37dea4d7e496090a14e61a924022aac052876f" };

// skills/conventions-optimize/scripts/review-conventions.mjs
import { readFileSync } from "node:fs";
import { createHash as createHash2 } from "node:crypto";
import { resolve as resolve2 } from "node:path";
import { pathToFileURL as pathToFileURL2 } from "node:url";
import { parseArgs } from "node:util";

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

// skills/conventions-optimize/scripts/review-conventions.mjs
var {
  parseDocument,
  CONVENTION_ROOT,
  EngineError,
  assertProjectTarget,
  checkRoot,
  disk,
  inspect,
  applyEffects,
  walk,
  containedPath,
  relativePath,
  uniquePaths,
  decode,
  frontmatter,
  normalizeText,
  validateResources
} = await loadRuntime(import.meta.url);
var REVIEW_POLICY_VERSION = "2";
var HASH = /^[0-9a-f]{64}$/u;
function conventionPath(value) {
  if (typeof value !== "string")
    throw new EngineError("USAGE", "Provide a relative convention path.");
  const path = relativePath(value);
  if (!path.startsWith(`${CONVENTION_ROOT}/`) || !path.endsWith(".md"))
    throw new EngineError(
      "REVIEW_PATH",
      "Select a Markdown convention inside the project convention directory.",
      2,
      path
    );
  return path;
}
function inputText(input, path) {
  return typeof input === "string" ? normalizeText(input.replace(/^\uFEFF/u, "")) : decode(input, path);
}
function reviewInput(input, path, policy = REVIEW_POLICY_VERSION) {
  const [item] = validateResources({
    conventions: [{ path, text: inputText(input, path) }]
  });
  const hash = createHash2("sha256").update(
    JSON.stringify({ policy, path, trigger: item.trigger, body: item.body })
  ).digest("hex");
  return { ...item, hash };
}
function reviewHash(input, path, policy = REVIEW_POLICY_VERSION) {
  return reviewInput(input, conventionPath(path), policy).hash;
}
function resultFor(command) {
  return {
    schemaVersion: 1,
    command,
    ok: true,
    policyVersion: REVIEW_POLICY_VERSION,
    candidates: [],
    skipped: [],
    changes: [],
    diagnostics: []
  };
}
function diagnostic(error, path) {
  return {
    code: error.code ?? "REVIEW_OPERATION",
    message: error.message,
    ...error.path || path ? { path: error.path ?? path } : {}
  };
}
function failed(result, error, path) {
  result.ok = false;
  result.diagnostics.push(diagnostic(error, path));
  return {
    exitCode: error instanceof EngineError ? error.exitCode : 3,
    result
  };
}
function project(io, repoRoot) {
  if (typeof repoRoot !== "string" || !repoRoot.trim())
    throw new EngineError("USAGE", "Provide --repo-root <directory>.");
  const root = checkRoot(io, repoRoot);
  assertProjectTarget(io, root);
  return root;
}
function selectConventions({ repoRoot }, { io = disk } = {}) {
  const result = resultFor("select");
  try {
    let exitCode = 0;
    const root = project(io, repoRoot);
    const paths = walk(io, root, CONVENTION_ROOT).filter((path) => path.endsWith(".md")).sort();
    uniquePaths(paths);
    for (const path of paths) {
      try {
        const parsed = reviewInput(io.read(containedPath(root, path)), path);
        const { hash, reviewedHash } = parsed;
        const reasons = [];
        if (!reviewedHash) reasons.push("missing-reviewed-hash");
        else if (reviewedHash !== hash) reasons.push("review-changed");
        const entry = {
          path,
          title: parsed.title,
          trigger: parsed.trigger,
          hash,
          reasons
        };
        (reasons.length ? result.candidates : result.skipped).push(entry);
      } catch (error) {
        result.ok = false;
        exitCode = Math.max(
          exitCode,
          error instanceof EngineError ? error.exitCode : 3
        );
        result.candidates.push({ path, reasons: ["invalid-input"] });
        result.diagnostics.push(diagnostic(error, path));
      }
    }
    return { exitCode, result };
  } catch (error) {
    return failed(result, error);
  }
}
function reviewDocument(previous, path) {
  let raw;
  try {
    raw = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(
      previous
    );
  } catch {
    throw new EngineError("SOURCE_UTF8", "Invalid UTF-8 convention.", 2, path);
  }
  const match = /^(\uFEFF?---(\r\n|\n|\r))([\s\S]*?)((?:\r\n|\n|\r)---(?:(?:\r\n|\n|\r)|$))/u.exec(
    raw
  );
  if (!match)
    throw new EngineError(
      "SOURCE_TRIGGER",
      "Missing leading YAML frontmatter.",
      2,
      path
    );
  const [, prefix, eol, yaml, closing] = match;
  const document = parseDocument(yaml.replace(/\r(?!\n)/gu, "\n"), {
    keepSourceTokens: true
  });
  return { raw, match, prefix, eol, yaml, closing, document };
}
function finishReviewDocument(parts, edits, hash, path) {
  const { raw, match, prefix, yaml, closing } = parts;
  let updated = yaml;
  for (const edit of edits.sort((a, b) => b.start - a.start))
    updated = updated.slice(0, edit.start) + edit.text + updated.slice(edit.end);
  const next = prefix + updated + closing + raw.slice(match[0].length);
  if (reviewHash(next, path) !== hash)
    throw new EngineError(
      "REVIEW_CONTENT_CHANGED",
      "Updating review metadata changed reviewed content; no file was written.",
      3,
      path
    );
  return next;
}
function lineStart(text, at) {
  return Math.max(text.lastIndexOf("\r", at - 1), text.lastIndexOf("\n", at - 1)) + 1;
}
function mappingIndent(yaml, mapping) {
  const firstKey = mapping.items[0].key.range[0];
  return yaml.slice(lineStart(yaml, firstKey), firstKey).match(/^[ \t]*/u)[0];
}
function recordText(previous, hash, path) {
  const parts = reviewDocument(previous, path);
  const { document, yaml, eol } = parts;
  const mapping = document.contents;
  const pair = mapping.items.find((item) => item.key?.value === "reviewedHash");
  const value = JSON.stringify(hash);
  const field = "reviewedHash: " + value;
  const edits = [];
  if (pair) {
    const [start, end] = pair.value.range;
    const ending = /^BLOCK_/u.test(pair.value.type ?? "") ? /(?:\r\n|\n|\r)$/u.exec(yaml.slice(start, end))?.[0] ?? "" : "";
    edits.push({ start, end, text: value + ending });
  } else if (mapping.flow) {
    const at = mapping.items.at(-1).value.range[1];
    edits.push({ start: at, end: at, text: ", " + field });
  } else {
    const at = mapping.range[1];
    const lead = /(?:\r\n|\n|\r)$/u.test(yaml.slice(0, at)) ? "" : eol;
    edits.push({
      start: at,
      end: at,
      text: lead + mappingIndent(yaml, mapping) + field + (yaml.slice(at) ? eol : "")
    });
  }
  return new TextEncoder().encode(
    finishReviewDocument(parts, edits, hash, path)
  );
}
function sourceTokens(token) {
  const tokens = [];
  const seen = /* @__PURE__ */ new Set();
  function visit(value) {
    if (!value || typeof value !== "object" || seen.has(value)) return;
    seen.add(value);
    if (value.type && typeof value.offset === "number") tokens.push(value);
    for (const child of Object.values(value)) {
      if (Array.isArray(child)) child.forEach(visit);
      else visit(child);
    }
  }
  visit(token);
  return tokens;
}
function invalidateText(previous, hash, path) {
  const parts = reviewDocument(previous, path);
  const { yaml, document, eol } = parts;
  const mapping = document.contents;
  const tokens = sourceTokens(mapping.srcToken);
  const comments = tokens.filter((token) => token.type === "comment");
  const edits = [];
  const indent = mappingIndent(yaml, mapping);
  for (const pair of mapping.items) {
    if (pair.key?.value !== "reviewedHash") continue;
    const item = mapping.flow ? mapping.srcToken.items.find(
      (item2) => item2.key?.offset === pair.key.range[0]
    ) : void 0;
    const explicitKey = item?.start?.find(
      (token) => token.type === "explicit-key-ind"
    );
    const start = mapping.flow ? explicitKey?.offset ?? pair.key.range[0] : lineStart(yaml, pair.key.range[0]);
    const end = pair.value.range[2];
    const keptComments = comments.filter(
      (token) => token.offset >= start && token.offset < end
    );
    const text = keptComments.map((token) => {
      const comment = yaml.slice(
        token.offset,
        token.offset + token.source.length
      );
      const ending = /^[ \t]*(\r\n|\n|\r)/u.exec(
        yaml.slice(token.offset + token.source.length)
      )?.[1] ?? eol;
      return (mapping.flow ? " " : indent) + comment + ending;
    }).join("");
    edits.push({ start, end, text });
  }
  if (mapping.flow) {
    const keptKeys = new Set(
      mapping.items.filter((pair) => pair.key?.value !== "reviewedHash").map((pair) => pair.key.range[0])
    );
    const firstKept = Math.min(...keptKeys);
    for (const item of mapping.srcToken.items)
      for (const token of item.start ?? [])
        if (token.type === "comma" && item.key && (!keptKeys.has(item.key.offset) || item.key.offset === firstKept))
          edits.push({
            start: token.offset,
            end: token.offset + token.source.length,
            text: ""
          });
  }
  const next = finishReviewDocument(parts, edits, hash, path);
  const fields = frontmatter(inputText(next, path), path).fields;
  if (Object.hasOwn(fields, "reviewedHash"))
    throw new EngineError(
      "REVIEW_STATE",
      "Review metadata was not fully removed; no file was written.",
      3,
      path
    );
  return new TextEncoder().encode(next);
}
function usage(message, path) {
  return new EngineError("USAGE", message, 2, path);
}
function changeReview(command, { repoRoot, items, dryRun = false }, { io = disk } = {}) {
  const result = resultFor(command);
  let path;
  try {
    const root = project(io, repoRoot);
    if (!Array.isArray(items) || !items.length)
      throw usage("Provide a nonempty JSON array of review targets.");
    const targets = items.map((item) => {
      if (!item || typeof item !== "object" || Array.isArray(item) || Object.keys(item).length !== 2)
        throw usage(
          "Each target needs only path and expectedHash.",
          item?.path
        );
      const path2 = conventionPath(item.path);
      if (typeof item.expectedHash !== "string" || !HASH.test(item.expectedHash))
        throw usage("Provide the expectedHash from selection.", path2);
      return { path: path2, expectedHash: item.expectedHash };
    });
    uniquePaths(targets.map((t) => t.path));
    const effects = [];
    for (const target of targets.sort(
      (a, b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0
    )) {
      path = target.path;
      if (!inspect(io, root, path, "file"))
        throw new EngineError(
          "SOURCE_MISSING",
          "The reviewed convention no longer exists.",
          2,
          path
        );
      const previous = io.read(containedPath(root, path));
      const { hash, reviewedHash } = reviewInput(previous, path);
      if (hash !== target.expectedHash)
        throw new EngineError(
          "STALE_REVIEW",
          "Content, location or policy changed. Review the current input before updating its receipt.",
          2,
          path
        );
      if (command === "record" ? reviewedHash === hash : reviewedHash === void 0)
        continue;
      const content = (command === "record" ? recordText : invalidateText)(
        previous,
        hash,
        path
      );
      effects.push({ path, previous, content, action: "update" });
    }
    if (dryRun) {
      result.changes = effects.map(({ path: path2, action }) => ({
        path: path2,
        action,
        status: "pending"
      }));
      return { exitCode: 0, result };
    }
    const { exitCode, ...applied } = applyEffects(io, root, effects);
    return { exitCode, result: { ...result, ...applied } };
  } catch (error) {
    return failed(result, error, path);
  }
}
function recordReview(options, dependencies) {
  return changeReview("record", options, dependencies);
}
function invalidateReview(options, dependencies) {
  return changeReview("invalidate", options, dependencies);
}
function run(args = process.argv.slice(2), dependencies = {}) {
  let command = "unknown";
  try {
    const { values, tokens, positionals } = parseArgs({
      args,
      allowPositionals: true,
      tokens: true,
      strict: true,
      options: {
        "repo-root": { type: "string" },
        json: { type: "boolean" },
        "dry-run": { type: "boolean" }
      }
    });
    const flags = tokens.filter((t) => t.kind === "option").map((t) => t.name);
    command = positionals[0] ?? "unknown";
    if (positionals.length !== 1 || !["select", "record", "invalidate"].includes(command) || new Set(flags).size !== flags.length || command === "select" && values["dry-run"] || values["repo-root"] !== void 0 && !values["repo-root"].trim())
      throw usage(
        "Use select, record or invalidate with --repo-root and --json. Only mutations accept --dry-run."
      );
    const repoRoot = resolve2(values["repo-root"] ?? ".");
    if (command === "select")
      return selectConventions({ repoRoot }, dependencies);
    const input = dependencies.readInput?.() ?? "";
    let items;
    try {
      items = JSON.parse(input);
    } catch {
      throw usage("Expected a JSON array on standard input.");
    }
    const document = parseDocument(input, {
      schema: "json",
      uniqueKeys: true,
      prettyErrors: false
    });
    if (document.errors.some((error) => error.code === "DUPLICATE_KEY"))
      throw usage("Duplicate JSON keys are not allowed in review targets.");
    if (document.errors.length)
      throw usage("Expected a JSON array on standard input.");
    return changeReview(
      command,
      { repoRoot, items, dryRun: values["dry-run"] },
      dependencies
    );
  } catch (error) {
    return failed(
      resultFor(command),
      error instanceof TypeError ? usage(error.message) : error
    );
  }
}
if (process.argv[1] && pathToFileURL2(resolve2(process.argv[1])).href === import.meta.url) {
  const response = run(process.argv.slice(2), {
    readInput: () => readFileSync(0, "utf8")
  });
  process.stdout.write(JSON.stringify(response.result) + "\n");
  process.exitCode = response.exitCode;
}
export {
  REVIEW_POLICY_VERSION,
  invalidateReview,
  recordReview,
  reviewHash,
  run,
  selectConventions
};
