# Mixed decisions

A nested mutation leak and a time-dependent failure need different fixes. The team requires fresh fixture state and a per-test clock for elapsed time. The draft invents a combined reset. Separate files let each task discover just its own agreement. Two headings would still load both.

## Before `test-fixtures-and-clocks.md`

```markdown inadequate/test-fixtures-and-clocks.md
---
trigger:
  - Read when creating or changing reusable test fixtures.
  - Read when arranging elapsed-time tests or changing shared clock setup.
---

# Test fixtures and clocks

Keep tests deterministic through a shared fixture setup. Each factory call must return fresh mutable state, and tests that depend on elapsed time must use a fixed clock. Reset the setup between tests so changes to nested objects and changes to the current time cannot affect later tests.

Use fixture factories consistently, including when arranging time-dependent units. Put the clock and fixture reset together in the common test setup so callers do not have to remember separate controls. This keeps fixtures reproducible and makes elapsed-time assertions stable.
```

## After `fixed-test-clocks.md`

````markdown corrected/fixed-test-clocks.md
---
trigger:
  - Read when testing behavior that depends on elapsed time.
  - Read when choosing how a test supplies a clock without changing global time.
---

# Fixed test clocks

Supply a fixed clock to the unit under test when its result depends on elapsed time. Supply it per test instead of replacing global time.

A lease test can construct its unit with a clock returning a known number of milliseconds:

```javascript
const lease = new ParcelLease({ now: () => 5000 });
```

All time reads through that dependency return `5000` in this test. A label-formatting test independent of time needs no clock. Freezing global time affects unrelated units instead of expressing this test's dependency.
````

## After `fixture-independence.md`

````markdown corrected/fixture-independence.md
---
trigger:
  - Read when creating or changing reusable test fixture factories.
  - Read when diagnosing shared mutable state between fixture results.
---

# Fixture independence

Every fixture factory call returns fresh mutable objects, including nested collections. A shallow copy of an object containing a shared array does not meet this agreement.

For a parcel fixture whose default `checkpoints` array is empty, this test must pass:

```javascript
const first = makeParcel();
const second = makeParcel();
first.checkpoints.push('sorting-room');
expect(second.checkpoints).toEqual([]);
```

The second parcel remains unchanged even before a cleanup hook runs. Clearing a shared array after the test conceals the coupling; independence belongs to each factory result.
````
