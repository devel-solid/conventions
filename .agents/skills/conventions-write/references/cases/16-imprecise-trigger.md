# Imprecise trigger

An editor's shortcut agreement already describes the intended behavior. Its broad trigger also selects unrelated icon and placeholder edits. Change only the trigger so a menu hint, a command mapping or a focus change can each lead to the same agreement. The sample key combination is illustrative.

## Before `application-shortcuts.md`

```markdown inadequate/application-shortcuts.md
---
trigger:
  - Read when changing the interface or user interactions.
---

# Application shortcuts

An application keyboard shortcut invokes the same command as its visible menu item. Show the key combination beside that menu item so users can discover the shortcut without trying keys.

Keep application shortcuts inactive while focus is inside an editable text field. A key combination used while editing text must not unexpectedly invoke an application command.

For example, suppose the menu item `Show outline` displays `Alt+O`. Outside an editable text field, `Alt+O` invokes the same command as selecting `Show outline`. While an editable text field has focus, the application shortcut does not run. This agreement covers application shortcuts, rather than operating-system shortcuts or normal text entry.
```

## After `application-shortcuts.md`

```markdown corrected/application-shortcuts.md
---
trigger:
  - Read when adding or changing an application keyboard shortcut or its menu-command mapping.
  - Read when displaying or updating shortcut key hints beside menu items.
  - Read when changing whether application shortcuts run while an editable text field has focus.
---

# Application shortcuts

An application keyboard shortcut invokes the same command as its visible menu item. Show the key combination beside that menu item so users can discover the shortcut without trying keys.

Keep application shortcuts inactive while focus is inside an editable text field. A key combination used while editing text must not unexpectedly invoke an application command.

For example, suppose the menu item `Show outline` displays `Alt+O`. Outside an editable text field, `Alt+O` invokes the same command as selecting `Show outline`. While an editable text field has focus, the application shortcut does not run. This agreement covers application shortcuts, rather than operating-system shortcuts or normal text entry.
```
