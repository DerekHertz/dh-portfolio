---
name: verify-draft
description: Check edits made with the Contact phone keyboard. Use when changing editDraft, key handling, text limits, or selection and caret behavior.
---

# Verify contact drafts

Run `npm run verify:formal` from the repository root with Node 22.23.5.

Use [the checker](../../../verification/draft.mjs) for the exact alphabet, limits and selection cases. The proof covers single edits with ordered, in-range DOM offsets. It excludes arbitrary longer strings, full grapheme clusters, browser selection events and clipboard delivery. Check that [Contact](../../../src/scenes/Contact.tsx) applies the returned caret and preserves emoji around the selection.

## Investigate a failure

1. Read the first failing draft, offsets, key, and limit. Compare the actual and expected results.
2. Replay the edit against the independent code-point model. Save and report any mismatch.
3. If a requirement changed, update the rule and the independent check together. Keep the original case in scope.
4. In a scratch copy, change `> limit` to `>= limit` in the editor. Run the command and confirm an exact fit fails.
5. Restore the editor and rerun the command. Confirm the intended behavior in Contact.

## Sync record

Last verified at `3b066578c48c7278f4bdf86c8c22f454a82ef65c`.
The verified Git blobs are `c98eb9678054f7b24b06e4a5a780174971af69ff` for the editor and `0e9797291214a1778d84109111483e823ce4a271` for the checker.
Use `git hash-object src/scenes/editDraft.ts verification/draft.mjs` to compare them.
Advance the sync commit only after reviewing the editor and checker together and rerunning the checks at that commit.
