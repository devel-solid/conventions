# Unhelpful table

The documentation distinguishes transcripts from commands intended for copying. The table lists every part yet leaves readers to assemble the lines themselves. Two intact blocks show the spacing, the unmarked output and exactly what to copy.

## Before `terminal-examples.md`

```markdown inadequate/terminal-examples.md
---
trigger:
  - Read when documenting terminal interactions that show entered commands and their output.
  - Read when providing a command block intended only for copying and execution.
---

# Terminal examples

Use `$ ` before entered commands in terminal transcripts. Put commands and their output on separate lines, leaving output unprefixed. Use the following parts to assemble a transcript:

| Part           | Content                     | Treatment                         |
| -------------- | --------------------------- | --------------------------------- |
| Command marker | `$ `                        | Before each entered command       |
| Command        | `orbit inspect sample.conf` | After the command marker          |
| Output         | `configuration valid`       | Following the command, unprefixed |

For a copy-only command block, omit the command marker and the output. Keep the command itself unchanged so the example can be copied into a terminal.
```

## After `terminal-examples.md`

````markdown corrected/terminal-examples.md
---
trigger:
  - Read when documenting terminal interactions that show entered commands and their output.
  - Read when providing a command block intended only for copying and execution.
---

# Terminal examples

In a terminal transcript, prefix each entered command with `$ ` on the same line. Put its output on following lines without a command marker:

```console
$ orbit inspect sample.conf
configuration valid
```

The first line represents input; `configuration valid` is output, not a second command. Readers copying the command omit `$ `.

When a block is intended only for copying a command, omit both the marker and the output:

```sh
orbit inspect sample.conf
```

Choose the block according to whether the documentation needs to show the interaction or only supply an executable command.
````
