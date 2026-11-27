# Invoice Payment Tracker

A small browser page for keeping track of the invoices you send and the payments that come in. It shows what's still owed, what's overdue, and by how much. It is for freelancers and small businesses who don't need full accounting software but are tired of checking their bank app against a spreadsheet.

There is nothing to install and no account to create. The project is free and open-source under the [MIT License](LICENSE).

![Invoice Payment Tracker with fictional demo data](docs/screenshot.png)

## Example

You send Demo: Lantern Books an invoice for $1,250, due in 30 days. You add it here. Two weeks later they pay $500. You click **Record payment**, enter 500, and the balance drops to $750. When the due date passes, the invoice turns **Overdue** and shows how many days late it is, and the **Overdue** total at the top goes up. When the rest arrives, record it and the invoice moves to **Paid**.

## What it does

- Add, edit, and delete invoices: number, client, issue date, due date, total, and notes.
- Record full or partial payments with a date and a note. Remove a payment if you made a mistake.
- See each invoice's paid amount, balance, and status: Open, Partly paid, Overdue, or Paid.
- Totals at the top: outstanding, overdue, and collected.
- Filter by Outstanding, Overdue, Paid, or All. Overdue invoices come first.
- Export everything to CSV, including balances, status, days overdue, and each payment.
- Undo the last delete, payment, or demo load.
- USD, EUR, GBP, or MAD. Switching changes the symbol, not the amounts.

## Run it

You need a current desktop or mobile browser. You do not need an internet connection after downloading.

1. On the GitHub page, click **Code**, then **Download ZIP**.
2. Unzip the file and put the folder somewhere permanent, such as Documents.
3. Double-click `index.html`.

If you use Git:

```bash
git clone https://github.com/haitamyoyo830-cpu/invoice-payment-tracker.git
```

Then open `index.html` in the new folder.

To serve it instead, for example on a local network or to use the sample file button:

```bash
python3 -m http.server
```

Then open http://localhost:8000. 

## Try the demo data

Click **Load demo**. It loads five invoices for fictional businesses, with dates relative to today, so you always see overdue, partly paid, open, and paid invoices. Click **Undo** straight after to go back to your own.

## Where your data lives

Invoices are saved in your browser's local storage, on your device, in plain text. The page makes no network requests.

## Limitations

- One person, one browser. There is no sync or sharing.
- It tracks invoices you created elsewhere. It doesn't create or send invoices. Pair it with [Quick Quote Builder](https://github.com/haitamyoyo830-cpu/quick-quote-builder) to make them.
- One currency for the whole list. Amounts are never converted.
- No reminders. Open the page to see what's overdue.
- Data is not encrypted. Anyone who can use your browser profile can read it.
- This is not accounting or tax software.

## Change it

It is plain HTML, CSS, and JavaScript with no build step and no dependencies. Edit a file and reload the page.

- `core.js`: amounts, dates, balances, statuses, validation, and the CSV format
- `app.js`: saving, the invoice list, the dialogs, and export
- `demo-data.js`: the fictional demo invoices
- `styles.css`: colors and layout

The optional tests need [Node.js](https://nodejs.org) 20 or newer. From the project folder:

```bash
node --test
```

## Release notes

### 2026-11-27

- First release: invoices, partial payments, outstanding and overdue totals, filters, CSV export, demo data, and tests.

## License

Free and open-source under the [MIT License](LICENSE). You can use it for your own business, change it, and share it.
