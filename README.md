# Bliss Tours & Travels – Daybook

A single-page web app for the agency's daily register, built from the
*Bliss Tours & Travels requirement* sheet. Open `index.html` in any browser
(or put it online with GitHub Pages: **Settings → Pages**, Source **Deploy
from a branch**, Branch **main**, folder **/ (root)**, **Save**; the app is then at
`https://jijesh817.github.io/Bliss-Travels/`).
To share the entries, connect it to a Google Sheet (below).

## What it records

Every column of the requirement sheet, in the same order:

| Section | Fields |
|---|---|
| Booking | Date · Service · PNR · Pax name · No. pax · Sector · Date of travel · Ticket number · Airline |
| Amounts | Net to pay · supplier for Net to pay · Net from customer · **Margin** |
| Receipt from customer | Date of receipt · Mode of receipt · Reference |
| Payment made | Payment amount · To whom the payment was made · Mode of payment · Details of payment |

Drop-down menus, as asked in the sheet's notes:

- **Service**: Airline ticket, Rail, Others (Others asks for a name, e.g. *Visa service*).
- **Net to pay supplier**: Supplier 1, Supplier 2, Supplier 3, Others.
- **Mode of receipt / Mode of payment**: Cash, GP (Google Pay), Account transfer.
- **To whom the payment was made**: Supplier 1–3, expenses (Electricity,
  Internet), Others.
- **Margin** = Net from customer − Net to pay, worked out automatically
  (shown red when negative).

Supplier names, expense heads and services can be changed in **Settings**
(one per line).

An entry can be a booking, a payment (e.g. the electricity bill), or both.

## Reports

- Totals: bookings and pax, net from customers, net to pay, margin and margin %,
  amounts awaiting receipt, payments made and the balance due to suppliers.
- **Supplier & cash balances** tab: each supplier's net to pay vs. paid,
  expenses by head, money in/out by Cash / GP / Account transfer, and the list
  of bookings whose customer payment has not been received yet.
- Filters by date range, service, or “only with a payment”, and a search box
  (PNR, name, ticket, sector, supplier…). Totals follow the filters.

## Sharing entries through a Google Sheet

Connect the app to a Google Sheet so everyone sees and edits the same entries.
Each person signs in with their own PIN, and the sheet records who saved each
entry. Do this once, on a computer:

1. **Create the sheet.** In Google Drive, make a new Google Sheet, e.g.
   *Bliss Daybook*. Leave its sharing **Restricted**: the app reaches it through
   the script below, so nobody else needs access to the sheet itself.
2. **Add the script.** In the sheet: **Extensions → Apps Script**. Delete what's
   in the editor, paste the whole of `apps-script/Code.gs`, and click **Save**.
3. **Set the PINs.** Click **Project Settings** (the gear) → **Script Properties**
   → **Add script property**:
   - Property `STAFF_PINS`
   - Value: one `Name:PIN` per person, separated by commas, e.g.
     `Jijesh:482913, Anu:775120`

   The name goes in the sheet's **Entered by** column. To remove someone, delete
   their `Name:PIN`. Changes take effect straight away.
4. **Publish the script.** **Deploy → New deployment**, choose the type
   **Web app** (gear next to *Select type*). Set **Execute as: Me** and
   **Who has access: Anyone**, then **Deploy**. Google asks you to authorise:
   choose your account, then **Advanced → Go to … (unsafe) → Allow** (it's your
   own script). Copy the **Web app URL**: it ends in `/exec`.
5. **Connect the app.** In the app, open **Settings → Google Sheet**, paste the
   link and **Connect**, then sign in with your PIN. To save everyone this step,
   paste the link into `SHEET_URL` near the top of the script in `index.html`
   instead.

*Who has access: Anyone* only lets the app reach the script. The script sends
entries only to someone who gives a correct PIN. After 10 wrong PINs in 10
minutes it refuses every sign-in for 10 minutes.

How it works:

- The script creates two tabs. **Entries** has one row per entry, with the
  same columns as the requirement sheet plus *Entered by* and *Updated at*.
  **Lists** holds the suppliers, expense heads and services from **Settings**.
- Each entry has a hidden **ID** column (column A). Don't change or delete it.
- **Margin** is a formula in the sheet: Net from customer − Net to pay.
- The app gets new entries when it opens, when you come back to it, every
  minute, and when you tap **Refresh**.
- You can also type or correct rows straight in the sheet; the app picks them
  up on its next refresh. Type dates as dd-mm-yyyy. A supplier, service or payee
  that isn't in the lists shows in the app as **Others** with that name.
- If two people edit the same entry at once, the second save is refused with a
  message, so no one's changes are silently overwritten.
- If someone had already saved entries in the device-only version, the app
  offers **Upload to sheet** after they sign in.
- If you change `Code.gs` later, use **Deploy → Manage deployments → Edit
  (pencil) → Version: New version → Deploy** so the link stays the same.

## Saving, export and backup

- Without a Google Sheet, entries are saved only in the browser on the device in use.
  Once connected, the sheet is the shared copy (each device also keeps a copy to
  show while it loads).
- **Export CSV** downloads the shown entries with the sheet's column headings
  (opens in Excel). **Copy CSV** copies them to paste straight into Excel or
  Google Sheets.
- **Backup** downloads a `.json` file of all entries and lists; **Restore**
  loads one, e.g. to move to another computer. Take a backup regularly:
  clearing the browser's data removes the entries.
- In device-only mode the app opens with a few sample entries; **Clear sample
  entries** removes them. They are never sent to the Google Sheet.

## Files

- `index.html` – the app
- `apps-script/Code.gs` – the Google Sheet script that stores the shared entries
- `icons/` – the Bliss logo (cut out of the Diwali poster), the browser tab icon and the phone home-screen icon
