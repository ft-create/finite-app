# Finite admission email

An access request receives **Approval pending**, not a welcome. An explicit saved approval by the owner receives a separate **Access approved — welcome** notice. Auth account creation never grants access or sends welcome mail.

Pending: Your request to use Finite has been received and is waiting for the owner’s approval. You do not have access yet. We will send a separate email if your request is approved.

Approved: the owner has approved your access to Finite. Welcome! Sign in with the same Google account to open the app.

Firebase request/approval triggers send independently of an open browser. Persistent accessEmailEvents receipts and 20-hour bounded retries suppress duplicates; ambiguous older attempts require review.

Check verified identity and current state before delivery. Rejected/revoked accounts receive no welcome. Never include private app records or accept caller-supplied recipients. Provider acceptance is not proof of inbox delivery. No campaigns or historical bulk mailing are enabled.

Templates, triggers, status and deployment evidence: [shared communications register](https://app.notion.com/p/a149080debad4b8eb0ab7f3ee87458f2). Rule: App Development Recipe 41.
