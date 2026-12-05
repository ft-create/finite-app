# Approval-only access

Tracking: https://app.notion.com/p/3e285ec185dd81258e3fd38fed982d85

Finite requires verified Google sign-in and the owner's explicit approval. Only the exact verified owner@example.com identity administers approval, rejection, revocation and restoration. The Admin screen lists access requests and immutable decisions, never private health or reflection records. It cannot revoke the owner.

The waiting screen appears before the component runtime mounts. Approval must come from the server, not a cached document. A live revocation stops subscriptions and locks the UI. Offline use remains locked until approval can be checked again. A stalled check presents a retry after twenty seconds. Each signed-in account restores only its UID namespace; guest/legacy data is preserved separately and never silently attached to the next account. Switching accounts reloads the runtime before opening another person's records. Debounced writes are cancelled on identity changes.

Rules enforce these boundaries even if the UI is bypassed. Requests are self-created, immutable and pending; only the owner can write matching approval and audit records atomically. Approval does not give the owner access to another user's private records. Existing records survive revocation. The welcome trigger and delivery worker reject unapproved recipients.

Both index.html and Finite.dc.html carry the same gate. The public privacy page and design brief remain available. This change supersedes older claims that the private app can be used without an account or entirely offline.

Tests include actual admission UI interactions, client identity/revocation races, email eligibility, the existing 58 rules checks with approved fixtures, and approval security checks. The old component suite uses an explicit local-server fixture for admission so it can continue testing calculations and record behavior without a live Google account. That fixture is only in test code and never ships; dedicated admission tests exercise the actual production gate.

Publish after CI passes; deploy hosting/rules and the two existing email functions. Record commit and deployment evidence on the existing task. Physical-device tests are separate from desktop and emulator evidence.
