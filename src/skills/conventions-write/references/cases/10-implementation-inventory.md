# Implementation inventory

Suppose the library adds an embedded dictionary. Listing existing classes leaves open whether the selector may read it directly. The agreed dependency direction and lookup contract govern future adapters too. Showing both outcomes prevents a failed read from masquerading as a missing key.

## Before `dictionary-access.md`

```markdown inadequate/dictionary-access.md
---
trigger:
  - Read when adding, changing, or replacing a dictionary source.
  - Read when wiring dictionary access into phrase selection.
---

# Dictionary access

The dictionary layer contains `FileDictionarySource` for files and `HttpDictionarySource` for remote dictionaries. `PhraseSelector` uses a dictionary source to find phrases, and the application entrypoint constructs the source before passing it to the selector.

File loading lives in the file source; HTTP requests live in the HTTP source. Keep dictionary changes consistent with this structure and reuse these classes where possible. New sources should follow the existing organization so the selector stays simple and all dictionaries fit the same design.
```

## After `dictionary-access.md`

````markdown corrected/dictionary-access.md
---
trigger:
  - Read when adding, changing, or replacing a dictionary-source adapter.
  - Read when deciding how callers supply dictionary access to phrase-selection logic.
  - Read when changing how dictionary lookups distinguish a missing entry from failed access.
---

# Dictionary access

Phrase-selection logic receives a `DictionarySource` from its caller. It does not construct a source or read files or HTTP responses directly. Keep access details in the source adapter so changing a dictionary's location does not change phrase selection.

All sources expose this contract:

```typescript
interface DictionarySource {
  find(key: string): Promise<string | undefined>;
}
```

Return the phrase when the key exists and `undefined` when it is absent. Reject the promise when access fails; do not turn a file read failure or an unavailable service into an absent key. Selection logic must be able to distinguish “there is no phrase” from “the source could not be read.”

The dependency direction is:

```text
caller chooses source
        |
        v
phrase selection -> DictionarySource <- file or HTTP adapter
```

An embedded dictionary added later also implements this contract and is supplied by the caller. Its local availability does not justify adding a second lookup path inside phrase selection. The source implementation may change; the selector's access boundary remains the same.
````
