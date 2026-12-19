# Interpreting index checks

Mechanical validity does not establish one responsibility, useful examples, or semantic preservation. For a structural audit, discover conventions-optimize by identity; ordinary drafting belongs to conventions-write. Do not make generation depend on an automatic semantic score or rewrite authored files while building the index.

For example, a valid `Testing` convention can contain both fixture independence and clock control. Validation can return success because its YAML, title, filename, and links are valid. Report that structural success accurately; it does not certify that the two decisions belong together.

After an approved split into `Fixture independence` and `Fixed test clocks`, inspect the proposed or generated index: the old `Testing` entry must disappear and two entries with their distinct triggers must appear. If the preview still includes `Testing`, inspect the actual authored files before applying it. Changing only headings inside the old file cannot produce two discovery entries. Synchronization writes the index; it never creates the replacement conventions for the agent.

If `sync --check` returns 1, report index drift and the pending changes. A request to check does not authorize applying them. When the user has already approved the split and index synchronization, run sync once and confirm the result without another approval round.

With valid conventions and handwritten root instructions, `validate` succeeds while every `sync` mode rejects the unowned index with DOCUMENT_CONFLICT. Preserve those root instructions and report synchronization separately; do not require claiming index ownership merely to write a convention. A SOURCE_FILENAME diagnostic from invalid convention input still fails validation. The authoring agent applies an explicitly authorized minimal repair and repeats strict validation; this script never repairs authored input.

Bundled support links must resolve from each referring file, including links in blockquotes, reference links, and HTML. A present example index with a missing linked corrected file is incomplete support and blocks resource installation. Relative own-support links must keep working when the whole skill moves.

Active `file:` links in skill Markdown are rejected even if they appear to name the skill's own support: machine-local URLs do not travel with the bundle. Use relative support links. Parse the URL's fragment/query delimiters before decoding its path: `references/notes%23release.md#example` names the bundled file `notes#release.md` and fragment `example`, whereas `references/notes#release.md` names a different file and fragment. A trailing slash requires a directory; `references/note.md/` is invalid when `note.md` is a file, while `references/` is valid when that bundled directory exists. These strings are illustrative targets, not links to install.

For workflow path checking, Unix shell, console, JavaScript, TypeScript and Python code fences are executable examples; command-shaped inline code and paragraph lines are also checked. Put an intentionally invalid command in a `text` fence, or a literal document in a `markdown` fence. This inadequate command is teaching data:

```text
node .agents/skills/other/scripts/check.mjs
```

Putting that command in a `sh` fence would instead declare an executable workflow and fail the fixed foreign-path check. The applicable workflow discovers conventions-build and uses the resolved entrypoint:

```sh
node <discovered-build-entrypoint> validate --repo-root <root> --json
```

A blockquote alone is ordinary Markdown and does not make its links literal.
