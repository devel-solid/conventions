---
trigger:
  - Read when choosing between a package maintenance task and a command offered to callers.
  - Read when checking which packages provide a recursive task.
reviewedHash: '25b29c7aade9602db7d9d967abb920a15a1a4c4ff766884d9db0f322dd85ebb6'
---

# Workspace tasks

Let each package define its own tasks and map each executable to its implementation. Use pnpm for recursive execution, filters and task dependencies. Require at least one selected workspace member to provide each recursive task. A root wrapper alone cannot provide it. The root coordinates repository commands and consumes tooling as a workspace development dependency.

Keep maintenance tasks in the package that owns the resources. For example, the CLI owns `build.mjs`, `check.mjs` and `inspect.mjs`. Skills and default conventions each own a `check.mjs`. Moving those checks into tooling would couple it to private resource layouts. A task that runs `node --check` directly, as in tooling and utils, needs no script file.
