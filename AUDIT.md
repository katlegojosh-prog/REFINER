# Screen-by-screen audit

Traced in a real browser (Chromium, 9 Dec 2026) against the local demo adapter,
plus a code read of the Firebase path. No code changed for this step.

Verdicts: **works** / **does nothing** / **wrong** / **no feedback** /
**unreachable** (no way to get to it).

## Sign-in screen

| Control | Should do | Does now | Verdict |
| --- | --- | --- | --- |
| Email + password + Sign in | Sign in to Firebase | The form is only drawn when Firebase env vars are set. This build has none, so the form is absent | unreachable in this build (Firebase left alone by instruction) |
| Create an account for this store | Switch the form to sign-up | Toggles a flag, but there is no form to show without Firebase config | unreachable |
| Open local demo | Open the app on localStorage | Works; seeds one store, 8 lines, 2 team members | works |
| Intro text | Explain the demo | Says it writes "generation-3 documents"; the app writes generation 4 | wrong |

## Store setup (first run, no stores)

| Control | Should do | Does now | Verdict |
| --- | --- | --- | --- |
| Store name + Create store | Make the store, become owner | Works (code path read; not reachable in the demo because a store is always seeded) | works |
| Error line | Say what failed | Shows the raw message from the failed call | wrong |

## Top bar and navigation

| Control | Should do | Does now | Verdict |
| --- | --- | --- | --- |
| Tab buttons (Dashboard, Stock, Add, Report, Team) | Switch screen | Work; active tab is marked; Add and Team are hidden for roles that may not use them | works |
| Store switch dropdown | Pick another store | Only drawn when the user has 2 or more stores, and nothing in the app can create a second store | unreachable |
| Role tag, mode tag | Show role and data mode | Display only | works |
| Sign out | End the session | Works; returns to the sign-in screen. Local demo data stays in the browser | works |

## Dashboard

| Control | Should do | Does now | Verdict |
| --- | --- | --- | --- |
| Four stat cards | Show counts and money | Show expired, due in 2 days, lines and units, low stock | works |
| Needs attention list | Show what to work today | Lists up to 8 lines | works as a read-out, but rows do nothing: no way to open the line |
| Empty attention message | Say what to do | With an empty shelf it says "Nothing expires within a week. Good shelf." | wrong |
| Value at cost | Show money on the shelf | Works | works |

## Stock

| Control | Should do | Does now | Verdict |
| --- | --- | --- | --- |
| Search box | Filter by name, barcode, size | Works | works |
| Filter dropdown (all, expired, ≤2, ≤7, low) | Filter the table | Works; "2 of 8 lines shown" | works |
| Sort dropdown (expiry, qty, name) | Re-sort | Works | works |
| Edit button per row | Open the line for change | Opens Add with the line filled in and the heading "Edit line" | works |
| Delete button per row | Remove the line | Native confirm, then delete and a green notice | works |
| Expiry column | Show the date | The whole column (header and cells) is hidden below 820px wide, so a phone shows the status but not the date. The rule is deliberate; corrected here after the first pass read the hidden header as a casing fault | works, by design (narrow screens lose the date) |
| Empty table | Say what to do next | Always says "No lines match this view.", even when the shelf is empty | wrong |

## Add / Edit

| Control | Should do | Does now | Verdict |
| --- | --- | --- | --- |
| Barcode, name, size, qty, prices, date, note | Take the line | Work; number and date fields are constrained | works |
| Add to stock (new line) | Save and show it worked | Validates name and date, saves, green notice "Added X.", goes to Stock | works |
| Save changes (edit) | Save the change | Works; notice "Updated X." | works |
| Scan button | Open the camera scanner | Opens the panel; Start camera either scans or explains why not ("cannot decode natively", "no camera", "permission refused") | works |
| Close (scanner) | Hide the scanner | Works; camera is released | works |
| Duplicate warning + "Merge N into that line" | Add the quantity to the saved line | The warning is right, but the merge refuses to run unless a valid expiry date is typed, and a barcode scan gives no date | wrong |
| Duplicate warning dates | Read like the rest of the app | Shows raw `2026-12-10` | wrong (cosmetic) |
| Clear / Cancel edit | Leave the form | Resets, but stays on Add with no word about what happened | no feedback |

## Report

| Control | Should do | Does now | Verdict |
| --- | --- | --- | --- |
| Report text | Build the manager report | Works, with the store name and currency | works |
| Copy for WhatsApp | Put the text on the clipboard | Works; "Copied to the clipboard." Error path says to select and copy | works |
| Export CSV | Download the CSV | Works; file named after the store, `sediba-express-2026-12-09.csv` | works |
| Empty shelf | Say there is nothing to report | Still builds a report of zeros, with no hint to add stock | no feedback |
| Print | — | No print control exists | missing |

## Team

| Control | Should do | Does now | Verdict |
| --- | --- | --- | --- |
| Owner card | Show the owner | Display only | works |
| Add to team | Add a member, with a clear error when not possible | Rejects a blank id, yourself, or a duplicate; works on success | works, but the field is labelled "Firebase user id" with no help on finding it |
| Role dropdown per member | Change the role | Works; green notice "x is now manager." The error text from the previous try stays on screen | wrong |
| Remove | Remove a member | Confirm, then remove and a notice. The old error text also stays | wrong |
| Empty team message | Say what to do | "No managers or staff yet. Only you can see this store." | works |

## Error paths

| Where | What happens | Verdict |
| --- | --- | --- |
| Top of every screen | Shows `error.message` as-is, e.g. "Missing or insufficient permissions." No dismiss, no retry, does not clear when you move on | wrong |
| Team panel | Shows the raw `caught.message` | wrong |
| Sign-in | Falls back to the raw Firebase message for unknown codes | wrong |
| Green notice | Stays on screen after you switch tabs (e.g. "Deleted X." on the Report tab) | no feedback (stale) |

## Not present at all

- Print of the report.
- Any way to change the store name or currency.
- Any way to make a second store, so the store switch can never appear.
- A quick quantity change on the Stock row (you must open Edit).
- Invite by email; the owner must paste an account id.
- A settings screen.
