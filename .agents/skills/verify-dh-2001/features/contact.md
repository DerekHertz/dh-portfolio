# Contact

Enter via Main, Slider phone in catalog Objects and `go("contact")`. Use dummy text and an isolated clipboard. Never read a personal clipboard. Start recording before entry with `const requests = []; page.on("request", r => requests.push([r.method(), r.url()]))`.

## C1. Keyboard and slider

Click `button("H")`, I, Insert heart and Backspace. Read `role("textbox", "Draft a note").inputValue()`. Try Close keyboard, Open phone, Slide screen down, Slide open and Slide screen up. Swipe down and up outside the composer by more than 35 px. Inspect the toggle and text after each change.

Toggle Fn around 1, then Shift and A. Fill the note with `A😸b`, press End and Shift+ArrowLeft, then B and Backspace twice. Inspect the selection and try typing past both limits.

## C2. Handoff

Grant `page.context().grantPermissions(["clipboard-read", "clipboard-write"])` in the isolated profile. Enter Hi and sign M. Click `button("Copy note")`. Read `page.evaluate(() => navigator.clipboard.readText())` and normalize CRLF to LF. Compare with `"Hi\n\nM"` and the decoded body from `new URL(await link("Open email").getAttribute("href"))`. Inspect the LinkedIn href and requests without sending anything.

Repeat with `Hi & #😸? +%\nAgain` and a space-padded name. Leave via the logo and return through Contact. Report clipboard denial separately.
