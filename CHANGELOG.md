# Changelog

Versions follow [SemVer](https://semver.org). During `0.x` everything is a pre-release: not on the Play Store, not audited, and the APKs are signed with a debug key.

## [0.6.0] — pre-release

- **Fix: "Start over" no longer loops back to the same question.** If the server is older and cannot delete the old vault, the app now says so (update the server, or restore the old vault) instead of asking again. The Start over button only appears when the server supports it.
- **Fix: the web never stays black at start-up.** If the browser's saved session can't be read (e.g. saved by an older version) or start-up fails, the web shows Reload and Unlink this browser; Unlink now really clears the browser's storage. The server sends HTML with `Cache-Control: no-cache`, so a new deploy reaches the browser on the next load, and hashed `/_astro/` files are cached for good.
- **Fix: a web session whose vault is gone no longer shows a blank page.** When the server no longer accepts the browser (its vault was deleted, e.g. by Start over on the phone, or the session was revoked), the web forgets the session and opens the QR screen with a short explanation. A page that fails to draw shows Reload and Unlink instead of an empty screen.
- **Fix: "Delete all data" no longer signs you out.** It deletes every wallet, transaction, recurring entry, budget and your own categories on the phone and, through sync, on the server and the web; default categories come back as shipped. You stay in the same vault. Before, it erased the phone's keys and server connection, so the phone left its vault.
- **An email that already has a vault**: when you verify an email that belongs to another vault on the server (e.g. after resetting your phone), the app offers **Continue old vault** (recovery code + recovery key) or **Start over** (the old vault and its data are deleted; the email, admin rights and hosted access move to the new vault). New: `replace: true` on `POST /v1/devices` and `POST /v1/vault/email/verify`, and `email_in_use` answers carry `canReplace: true`.
- **Fix: a wrong recovery key no longer burns the recovery code.** Recovery is now two steps: `POST /v1/recovery/verify {token}` shows the encrypted backup without using the code (up to 5 checks), and `POST /v1/recovery/complete {token, label}` uses it once the recovery key has opened the vault. The phone says whether the code, the recovery key or a missing backup is the problem.
- **Web dashboard: smaller summary cards.** The Total balance and Bareng cards are about a third shorter and no longer stretch to match each other. Under the balance: net for the month, number of wallets, and the biggest spending category. The Bareng list is more compact.

## [0.5.0] — pre-release

- **Categories have three tabs: Income, Expense and Transfer** (phone and web). Each kind keeps its own list, so the same name can exist in two kinds without mixing them up.
- **Default and your own categories are equal.** The hide switch is gone. Every category, default or yours, can be renamed, given an icon and a colour (20 icons, 8 colours), and deleted for good. A sub-category takes its parent's colour and icon.
- **Deleting a category that is in use asks for a replacement** of the same kind: its transactions, recurring entries and budget move there, and its sub-categories are deleted with it. Deleting a sub-category keeps its transactions in the parent. An unused category just asks to confirm.
- **Fuller default Income and Transfer lists.** Income: Salary, Business & freelance, Investment, Social events, Family, Refunds, Education, Loans, Other. Transfer: Between accounts, Top up, Savings, Investment, Credit card, Installments, Loans, Other, each with sub-categories. Expense is unchanged. Old defaults that are no longer in the list are removed when nothing uses them; one that is still used stays as an ordinary category you can delete. Chat AI understands salary, dividend, refund and cashback.
- **Arrange your wallets.** Phone: Wallets → the arrange button, then drag each wallet up or down by its handle and tap Done. Web: Wallets → Arrange, then drag and drop (arrow keys work on the handle too). The order syncs between devices. Credit cards can go anywhere; a new wallet goes just above the first card and a new card at the bottom.
- **Home follows your order**: the phone shows the first two wallets other than credit cards, the web dashboard the first three, instead of the ones with the highest balance.
- **Sub-wallets for investment wallets** (phone and web). Split an investment wallet by asset, e.g. Binance into BTC, ETH and XRP. Each sub-wallet holds an amount in the parent's currency; the parent shows the sum of its sub-wallets plus what is not allocated. Entries and transfers can use a sub-wallet, including transfers between sub-wallets. **Update value** records the change as a "value adjustment": a gain as income (Investment › Value increase), a loss as an expense (new default: Investment › Value decrease). Deleting a sub-wallet moves its entries and starting value to the parent, so the parent's balance stays the same. Reports list sub-wallets under their parent; CSV writes them as `Parent / Sub`.
- **Transfers need a category**, like income and expenses (phone and web). Save stays off until one is picked; with no transfer category at all, add one first in Settings → Categories. A transfer from Chat AI goes under your first transfer category. Older transfers without one keep it until you edit them.
- **Fix: transfers between currencies.** Editing a saved transfer on the phone added a second transfer priced at today's API rate instead of changing the first, so an "amount received" was lost. It now edits the same transfer and opens with the amount received and fee as saved. In the receiving wallet's list a transfer now shows what it received, in that wallet's currency, and the phone and web lists add "received …" under a transfer between currencies.

## [0.4.0] — pre-release

- **Delete your vault from the server yourself** (Google Play requires account deletion in the app and on the web). Phone: Settings → Security & encryption → Delete vault from server, with an Export first button, a confirmation, and fingerprint/face/PIN. Web: the same button in Security, confirmed by typing DELETE (HAPUS in Indonesian). It removes the vault's records, devices and web sessions, recovery email, recovery key backup and group memberships at once. Data on the phone stays, and the phone carries on without a server. The server admin vault can't delete itself this way.
- **Shared wallets you own are handed over, not deleted**: ownership passes to the longest-standing active admin, else member, else viewer, and the group must rotate its key. A shared wallet with nobody else active is deleted. Any group the vault leaves also requires a key rotation (this now applies when the server admin deletes a vault, too).
- New endpoint `DELETE /v1/vault` (phone or web session). It also works for a vault that isn't activated or has expired on a paid server.
- **When the server no longer knows the vault** (deleted from the web, or by the server admin), the phone switches to no-server mode and says so, instead of staying half-connected.

## [0.3.0] — pre-release

- **Account recovery by code.** The recovery email now carries a short code (`XXXX-XXXX-XXXX-XXXX-XXXX`) to copy, plus a button. The button opens a page that shows the code with Copy, and on Android "Open in the app" fills in Restore account. The app's code field takes the code in any case, with or without dashes, or the whole link. Before, the email had only a link that opened nothing, and you had to copy the part after `#token=` yourself.
- **New email design** for every email the server sends (registration code, recovery email check, recovery, contact): Ollie in a green header, a card with a large code box and button, and a plain-text version. Ollie is an inline attachment, so it shows on self-hosted servers too.
- **Saved secrets stay visible as filled fields.** The app password (email) and API key (AI) on the phone, and the API key on the web, show the saved value masked with an eye button to reveal it; editing replaces it. Before, the phone showed both in clear text and the web showed an empty box.
- **Avatar initials** scale with the circle and are bold, so they fill the large profile avatar.
- "Made in Jakarta" is gone from About.
- **Paid servers: grace period, reminders, retention.** After the paid-until date, sync keeps working for `GRACE_DAYS` (default 3) and the app and web say until when. Vaults with a recovery email get a reminder 7 days and 1 day before the date. A vault that stopped paying is deleted from the server `RETENTION_DAYS` (default 180) after the date, with emails 30 and 7 days before; the app shows the date. `deactivate` still ends access at once.
- **The phone notices a payment by itself** while it waits for activation: every 15 seconds for 10 minutes after the payment page was opened, then every minute. The web refreshes the access dates after a payment.
- **Hosted access in Security** (phone and web): on a paid server, the paid-until date, the vault ID with Copy, and a Renew button are always there, so you can renew before access ends. Before, the vault ID showed only once access had stopped.
- **Fields stay above the keyboard again.** The page no longer shrank when the keyboard opened, so fields at the bottom (opening balance in Add wallet, and others) stayed hidden behind it. The app now measures how far the keyboard covers the screen and makes room for it, then scrolls the focused field into view once the keyboard has finished rising.
- Home's total balance card shows only the total and Income/Expense: the Cash · Investments · Credit cards line is gone (phone and web), and so is the wallet count line on the web. The wallet page and the Add/Edit wallet forms no longer say the currency or type can't be changed.

## [0.2.1] — pre-release

- **The amount keypad works like a calculator with two lines.** A smaller, right-aligned line above the amount shows the calculation as you type it (`25.000 + 12.000 × 2 +`); the big line shows the result. Long calculations scroll to the newest key. An operator still waiting for its next number is ignored, so the amount shown is the amount saved (before, `25000+` turned red and couldn't be saved).
- **The keypad's `k` key is gone**; use 000 for thousands. Chat AI still understands `45k`.
- **The Quick entry field is gone** from Add transaction; for typing a transaction as text, use Chat AI. The amount is larger (48 sp) and steps down only when a long amount wouldn't fit on one line.

## [0.2.0] — pre-release

- **Profile photo.** One photo per person (256 px, cropped square), picked from the system photo picker on the phone or a file on the web. It shows on your profile and as your face in every shared wallet you're in. Tap the photo to zoom; the camera badge changes it.
- **Shared wallets look like their own thing.** Each one has an icon and a color (owner or admin can change them, on phone and web). Cards show a colored tile and up to four member faces, then "+N".
- **Join requests** show the person's avatar, name and city, with Approve and Reject on the phone (Approve on the web).
- **Shared wallets always show their amount** (contributions minus withdrawals): on the phone's Home and Transactions → Together, and on the web's Shared list. The web dashboard's Shared card now lists each shared wallet with its amount and the total in your main currency, instead of a short note.
- **Currencies page:** each currency shows its name (e.g. "US Dollar"), and default currencies you don't use can be removed (adding them again brings them back).
- **Delete buttons** have a tinted background so they read as buttons.
- **Web fixes:** the lock icon on Security no longer fills the whole card; switches have a centered thumb; the Chat AI send icon is readable on its green button; web session times follow the app language; the "Synced" pill on the dashboard no longer stretches.
- **Web demo build.** `npm run build:demo` (in `web/`) builds the web app with made-up sample data, view only, with no server, no IndexedDB and no network calls. Actions that would change data show a "demo mode" toast. It is meant to be embedded on a landing page (`WEB_BASE` sets the base path, default `/wallet/demo/`). A normal build contains none of the demo code or data.

## [0.1.1] — pre-release

- **One device key, one vault.** A device that registers again with a key the server already knows gets `409 already_registered` instead of a second, empty vault. The app no longer re-registers while it is connected, and double taps during onboarding can't create two vaults.
- **Verified recovery email is shown** in Security. The address is stored on the phone only; the server knows just that an email is set.
- **Currencies have their own page.** Settings → Currencies lists the currencies in use and can add more from the Frankfurter rate list. The defaults (IDR, USD, SGD, MYR, EUR) are unchanged.
- **Wallet colors are solid tiles** with a white icon, so they read the same in light and dark mode.
- **Security no longer names the encryption algorithms** in the app or the login page.
- **Categories collapse.** Each category is a card that opens to show its sub-categories.
- **Layout fixes.** The keyboard no longer hides the opening balance on Add wallet or the note on Transfer. Selected chips use the primary color. Amounts and "Otomatis · API" hints align to the right edge.
- **Web empty states** use the Ollie mascot, and the web controls are smaller, closer to shadcn/ui sizes, with restyled date inputs and switches.
- **Docker:** `/data` is owned by the `node` user, so a fresh volume is writable. Before this, a new container crash-looped with `unable to open database file`.

## [0.1.0] — pre-release

- **Categories and sub-categories.** Each category can have optional sub-categories (`Belanja → Fashion`). A category is required when recording; a sub-category is optional. Sub-categories inherit the parent's color and have no icon of their own.
- **New default categories** (expense, income, and transfer groups). The 0.0.5 defaults are hidden, not deleted, so old transactions keep their category.
- **Transactions show the sub-category** when one is set, otherwise the category. Reports and the phone and web lists use the same rule.
- **Transfer is a normal entry type** in the Add transaction form, next to Expense and Income: pick the destination wallet, rate or received amount, fee, and category. The separate transfer screen is gone.
- **Date field** spans the full width, matching the wallet and note fields.
- **Settings → Categories** can add a sub-category under any category. The web lets you change a top-level category's color and icon.
- **CSV** gains a `subcategory` column. Files with the old nine columns still import. Categories match by kind and name.
- **Web mirror** has parity: category tree, chooser, CSV import with deduplication, and the transfer edit path that keeps the transfer's category.
- English labels for the default categories.

## [0.0.5] — pre-release

- **Opening balance is never income.** It is shown as its own line: in the report (opening balance → income → expenses → closing balance, plus an opening column per wallet) and on the wallet detail screen. Tests lock this rule in.
- **Credit cards are debt, not assets.** The card form asks for the current bill (stored as debt), an optional limit (information only, shows the remaining limit) and an optional due date. Cards never appear among the top wallets on Home and are listed after cash and investments.
- **Credit-card bill reminder** 3 days before and on the due date, only while the card has debt.
- **Transfers:** convert by rate or by the amount received (the rate is derived when you only know both amounts); optional fee taken from what the recipient gets, on any transfer; transfer categories (create your own, pick one on the Transfer screen). Same on the web.
- **Report:** transactions grouped by category with count and subtotal (PDF on the phone and the web).
- **Receipt photo** (renamed from "receipt scan"): products are listed as items (ticked); tax, service, fees and rounding (add), discounts (subtract), and payment/change (usually not counted) are listed apart as optional lines. Tax and discounts are pre-ticked only when items + them equal the printed total; the total itself is never a line, only a check. Each amount is checked against the receipt text. "Split per item" takes discounts off the largest lines so no entry is negative.
- **Email transactions:** the saved app password shows as filled (masked, with show/hide) and can be edited in place; providers Gmail/Outlook/Yahoo/iCloud lock the server and port, **Custom** unlocks them; watched senders are empty by default (with an example) and nothing is read until at least one sender is listed.
- Amounts in transaction and wallet rows are right-aligned; the free space sits between the text and the amount. Cash wallets no longer repeat the currency code under their name.
- Docs: README and CHANGELOG in English by default; Indonesian README in `README.id.md`.

## [0.0.4] — pre-release

- **Every currency has 4 decimals** (USD/SGD/MYR/EUR too, not only rupiah). Non-IDR amounts show at least 2 digits (`$5.00`, `$1,060.7925`). **Not compatible with 0.0.3 data** for non-IDR wallets: clear the phone and server data before installing.
- **Total balance = net worth**: cash + investments − credit-card debt, with a Cash · Investments · Credit cards breakdown underneath (phone and web).
- **Large amounts shorten automatically** (`Rp4,1k`, `$6.7m`, `Rp7,2b`) only when the full amount doesn't fit.
- **Financial report as PDF** for a date range (default: the last 30 days): summary, by category, by wallet, transaction list. Phone: Data & backup → Financial report. Web: Reports → Export PDF.
- **Automatic transactions from bank & e-wallet emails** (IMAP + app password, read on the phone every ~15 minutes). They become drafts you confirm; email never goes through the server.
- AI chat: small talk and general money advice are fine (staying around recording, consultation and history analysis); it remembers the conversation and knows 6 months of history and each wallet's balance. **Transfers between wallets from chat** fixed ("tf 50k dari BCA ke OVO", "kirim 100rb ke GoPay", "top up GoPay 200k"), using the rate across currencies.
- **Receipt scan no longer hangs**: OCR failures are handled, every AI engine has a time limit (Gemini Nano could wait forever while its model wasn't ready), the photo is downscaled and rotated per EXIF, and there are visible steps and a Cancel button.
- UI: the Transactions nav icon is solid; brighter wallet colour palette (new yellow); the 2 wallets on Home are the highest balances; wallet detail uses one FAB (Add transaction + Transfer); delete wallet moved to the bottom of Edit wallet; content is no longer cut off above the navigation bar.

## [0.0.3] — pre-release

- **Rupiah can have decimals** (up to 4 digits, for crypto/forex). **Not compatible with 0.0.1/0.0.2 data**: the IDR storage unit changed, so old data must be cleared (phone and server) before installing. `Rp14.125.000` looks the same for whole amounts.
- Wallets can be edited (name, icon, colour, opening balance); type and currency are locked.
- The "Biasa" wallet type is renamed **Tunai/Cash**.
- Keypad: a decimal key for rupiah too (the `k` key stays).

## [0.0.2] — pre-release

- **Much smaller APKs**: R8 (minify + resource shrinking) is on for release. ML Kit ships ~15 MB of native code per CPU, so releases are split into one APK per CPU (19–27 MB, previously one 83 MB APK). Every CPU is supported:
  - `arm64-v8a`: 64-bit phones (almost every phone since ~2017), 25 MB.
  - `armeabi-v7a`: old 32-bit phones, 19 MB.
  - `x86_64` and `x86`: emulators and Intel/ChromeOS devices, 27 MB.
- Files: GitHub Release `v0.0.2` assets (`arthatis-wallet-v0.0.2-<cpu>.apk` + `SHA256SUMS`).
- Amount inputs use the currency's thousands separator while typing (IDR `1.234.567`, USD/SGD/MYR `1,234.56`, EUR `1.234,56`); the transaction keypad has a decimal key for currencies with decimals (previously decimals couldn't be entered).
- New currencies: MYR (RM) and EUR.
- Wallets: the Bank/Cash/E-wallet kinds are replaced by an icon and colour choice; types Regular, Investment, Credit card (investments and card debt shown apart from the cash total). Old data still reads.
- Add/edit screens for recurring transactions in the app and on the web.
- The Gemini Nano status in AI settings is checked with a real trial run, not only the download status, and shows its details.

## [0.0.1] — pre-release

The first installable Arthatis Wallet v2.

- **Android app**: account-free onboarding, multiple wallets and currencies (IDR/USD/SGD) with transfers and editable rates, keypad entry, recurring transactions, budgets, categories, receipt scan (on-device OCR), AI chat (Gemini Nano → server AI → your own API key → local parser), `.arthatis`/CSV/SQLite export/import, shared wallets (Bareng), web-session linking by QR, Indonesian/English, light/dark theme.
- **Server**: E2EE sync (XChaCha20-Poly1305, X25519 + ML-KEM-768), account-free vaults, optional recovery email (SMTP), shared wallets, admin API, vault activation for hosting.
- **Web mirror**: QR login, full CRUD, reports, AI chat, shared wallets, Admin page.
- Not yet: iOS, billing, Android invite deep links. The cryptography has not been audited by a third party.
- Files: GitHub Release `v0.0.1` assets.
