# Résumé

Enter via `go("resume")`, Main and `link("Floppy disk · Résumé")` on Home and the catalog desk. Also choose Floppy disk in the catalog and scope the Résumé link to Objects.

## R1. Drive

Click the disk, Next résumé section and each button in Résumé sections. Watch the LED and insertion in both motion modes. Compare the handwritten label with the selected section and inspect project links.

## R2. Public PDF

Scope LinkedIn and `button(/See full résumé/)` to the Résumé region. Open the viewer, inspect the page, check Download PDF and Open in new tab, then dismiss with Escape. Fetch the download href locally. Compare status 200, `application/pdf` and the response bytes with the published file.

Use only the public files. Run `node scripts/sync-resume.mjs --check` and `npm test -- src/test/resume.test.ts`.
