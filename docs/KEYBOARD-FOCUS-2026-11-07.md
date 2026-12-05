# Keep editing uninterrupted

Task: enter a number or note without the keyboard closing because a background update replaced the input.

Bug record: https://www.notion.so/41185ec185dd81ad878bfc10c36f018a

Preserve the actual focused DOM node through cloud echoes, timers and same-page refreshes. Restoring focus after replacing a node does not prove iPhone keyboard continuity. Wait for editing to finish before replacing an editor; moving between fields is still editing. Explicit navigation and access revocation must remain immediate. Never switch fields on a typing timeout or automatically reload a document for a new release.

Regression coverage uses fictional fixtures and checks node identity, focus, unsaved values, and explicit navigation separately. Physical iPhone keyboard acceptance is still required; desktop mobile emulation does not show the iOS keyboard.
