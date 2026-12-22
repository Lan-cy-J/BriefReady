# Simulator · Member 3

The workspace passes the existing SimulatorProps. onSelect(id) changes the preview. onClose() dismisses it. Only the separate Approve workflow button calls onApprove(). The shared store handles revision history, dependencies and checklist updates. Mock inputs stay within the preview and are cleared on reset, alternative change, context change or dismissal.

## Configuration for Member 1

Use the shared Simulation schema. Supply id, requirementId, questionId, simulationType, title, description, projectContext and alternatives. Each alternative needs a project-unique id, title, description, ordered screens, scopeImpact, proposedDecision and proposedStateChanges.activateQuestionIds. Align activation IDs with the dependency conditions on the corresponding questions and requirements. Put user-facing question text in scopeImpact.newQuestions.

Each screen uses a unique id within the path, componentType, title, props and one availableActions label. Empty props work. The action advances one step by default. Optional props.nextId can target a later screen in the same path. The final action restarts, so label it Restart. Back follows the actual steps taken. Unknown props, blank values, values above 200 characters and ambiguous targets disable the path. No code, URLs or HTML are executed.

| Screens                                                              | Optional string prop |
| -------------------------------------------------------------------- | -------------------- |
| product_listing, product_details, shopping_cart                      | item                 |
| calendar, time_slot_picker, booking_form                             | session              |
| contact_form                                                         | prompt               |
| approval_pending                                                     | reviewer             |
| message_preview                                                      | message              |
| admin_dashboard, content_editor                                      | page                 |
| checkout_form, payment_screen, confirmation, login_form, signup_form | none beyond nextId   |

## Proposed fixture examples

Use the existing bakery and fitness fixtures for payment and booking. For the other families, the following are example screen arrays for one alternative each. Supply the surrounding alternative and scope data with real project references. The shared fixture factory currently restricts flow types to payment and booking. Member 1 can widen that parameter to Simulation["simulationType"] when adding examples.

### authentication · New account

```json
[
  {
    "id": "join",
    "componentType": "signup_form",
    "title": "Choose a demo account",
    "props": {},
    "availableActions": ["Create demo account"]
  },
  {
    "id": "joined",
    "componentType": "confirmation",
    "title": "Account created",
    "props": {},
    "availableActions": ["Restart"]
  }
]
```

Compare with login_form → confirmation for existing members. Use preset profiles only.

### enquiry · Review before sending

```json
[
  {
    "id": "ask",
    "componentType": "contact_form",
    "title": "Ask about a service",
    "props": { "prompt": "What would you like to know?" },
    "availableActions": ["Review enquiry"]
  },
  {
    "id": "review",
    "componentType": "message_preview",
    "title": "Review message",
    "props": { "message": "Draft to the studio" },
    "availableActions": ["Simulate sending"]
  },
  {
    "id": "sent",
    "componentType": "confirmation",
    "title": "Enquiry received",
    "props": {},
    "availableActions": ["Restart"]
  }
]
```

Compare with contact_form → confirmation for direct submission.

### content_management · Editorial review

```json
[
  {
    "id": "pages",
    "componentType": "admin_dashboard",
    "title": "Manage pages",
    "props": { "page": "About us" },
    "availableActions": ["Edit draft"]
  },
  {
    "id": "edit",
    "componentType": "content_editor",
    "title": "Edit page",
    "props": {},
    "availableActions": ["Request review"]
  },
  {
    "id": "wait",
    "componentType": "approval_pending",
    "title": "Draft in review",
    "props": { "reviewer": "editor" },
    "availableActions": ["Restart"]
  }
]
```

Compare with admin_dashboard → content_editor → confirmation for direct publishing.
