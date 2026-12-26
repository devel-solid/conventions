# Excessive prose

Who updates a queue item while the proposed owner considers the handoff? The answer is buried in repeated explanations. Lead with the current owner's duties and show exactly when responsibility changes. Keep the status trigger so a status-only edit finds the agreement.

## Before `queue-ownership.md`

```markdown inadequate/queue-ownership.md
---
trigger:
  - Read when assigning or identifying the owner of an active queue item, including when several people contribute.
  - Read when updating a queue item's status or deciding who is responsible for keeping it current.
  - Read when proposing, accepting, or checking a handoff of queue ownership.
---

# Queue ownership

Working from a shared queue requires care because several people may contribute to the same item and everyone needs a reliable understanding of what is happening. Ownership gives the team a clear point of contact and makes collaboration easier. Each active queue item therefore has exactly one named owner. This helps avoid uncertainty about responsibility and ensures that people know whom to ask when the work needs attention.

Keeping the status current is an important part of that responsibility. The named owner is responsible for maintaining the item's current status so that the queue remains useful to colleagues who were not involved in the latest conversation. Other people can help with the work, and their contributions are valuable, but helping does not make them additional owners. One owner remains the point of responsibility even when the work is collaborative.

Handoffs need particular attention because they create a period in which responsibility can become less obvious. When another person is proposed as the next owner, communicate that proposed transfer clearly. The current owner remains responsible until the recipient explicitly accepts ownership; only then does the owner change. This maintains continuity during the transfer and prevents an item from losing its owner while people assume that someone else has taken over. Treat that acceptance as the boundary rather than assuming that mentioning a colleague is enough to complete the handoff.

Applying these agreements consistently helps the team collaborate effectively and keeps the queue understandable as people join, leave, or help with a piece of work.
```

## After `queue-ownership.md`

```markdown corrected/queue-ownership.md
---
trigger:
  - Read when assigning or identifying the owner of an active queue item, including when several people contribute.
  - Read when updating a queue item's status or deciding who is responsible for keeping it current.
  - Read when proposing, accepting, or checking a handoff of queue ownership.
---

# Queue ownership

Each active queue item has exactly one named owner. That owner is responsible for keeping its status current. Others may help without becoming co-owners.

## Keep responsibility through a handoff

Change the owner only after the recipient explicitly accepts ownership. Until acceptance, the existing owner remains responsible for the item and its status.

If Morgan proposes transferring an item to Ellis, Morgan still owns it while awaiting a reply. Ellis becomes the owner upon accepting the transfer. Naming Ellis as a proposed recipient does not complete the handoff.
```
