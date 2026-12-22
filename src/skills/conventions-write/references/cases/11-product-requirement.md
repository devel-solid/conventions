# Product requirement disguised as a convention

The booking specification already owns the deadline and confirmation flow. Repeating them creates a second source of feature requirements. Keep the cross-feature label agreement and apply it to the committing button. “Continue” hides the consequence. The wording rule alone cannot require a confirmation screen.

## Before `action-labels.md`

```markdown inadequate/action-labels.md
---
trigger:
  - Read when naming or reviewing a button that commits an action.
  - Read when matching a confirmation button's label to the action and object being confirmed.
---

# Action labels

Use action-oriented labels so customers understand what a button does. Prefer a verb and the object being changed, and keep the wording consistent when the action is confirmed.

## Booking cancellation

Customers can cancel a booking until 24 hours before its start. After that deadline, the cancellation action is unavailable. Cancellation opens a confirmation screen containing the booking details and a `Continue` button. Selecting that button cancels the booking and returns the customer to their booking list.

Use the same terminology on the booking details screen and the confirmation screen. Labels should remain concise enough to scan without reading the surrounding explanation. This makes the cancellation flow predictable and gives future action screens a consistent pattern to follow.
```

## After `action-labels.md`

```markdown corrected/action-labels.md
---
trigger:
  - Read when naming or reviewing a button that commits an action.
  - Read when matching a confirmation button's label to the action and object being confirmed.
---

# Action labels

Name the action committed by a button with a verb and its object. The label describes what happens when that button is selected, rather than the feature the user is visiting.

- `Create booking` fits a button that submits a new booking. `Booking` names the subject without identifying the action.
- `Cancel booking` fits a button that confirms cancellation. `Continue` leaves the consequence to surrounding text.

If a feature has a confirmation screen, its committing button names the same action and object as the action being confirmed. This agreement determines the wording; the feature specification determines whether confirmation is required and when the action is available.
```
