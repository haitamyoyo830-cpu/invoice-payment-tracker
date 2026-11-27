// Invoice Payment Tracker rules: amounts, dates, balances, statuses, and CSV.
// No page code here, so the same file runs in the browser and in Node tests.
// Money is stored in whole cents so totals never pick up rounding errors.
const InvoiceCore = (() => {
  "use strict";

  const CURRENCIES = ["USD", "EUR", "GBP", "MAD"];
  const MAX_CENTS = 100000000000; // 1 billion

  // ---------- Dates (local calendar days as YYYY-MM-DD) ----------

  const pad = (n) => String(n).padStart(2, "0");
  const toISO = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const isISODate = (text) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text || "")) return false;
    const [y, m, d] = text.split("-").map(Number);
    const date = new Date(y, m - 1, d);
    return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
  };
  function addDays(iso, days) {
    const [y, m, d] = iso.split("-").map(Number);
    return toISO(new Date(y, m - 1, d + days));
  }
  function daysBetween(fromISO, toISOText) {
    const [y1, m1, d1] = fromISO.split("-").map(Number);
    const [y2, m2, d2] = toISOText.split("-").map(Number);
    return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
  }

  // ---------- Amounts ----------

  // Reads "1200", "1,200.50", "1 200,50", or "$1,200". Returns cents, or NaN.
  function parseAmount(text) {
    let value = String(text ?? "").trim().replace(/[\s  ]/g, "").replace(/^[$€£]|(?:USD|EUR|GBP|MAD|DH)$/gi, "");
    if (value === "") return NaN;
    if (value.includes(".") && value.includes(",")) {
      value = value.lastIndexOf(",") > value.lastIndexOf(".") ? value.replace(/\./g, "").replace(",", ".") : value.replace(/,/g, "");
    } else if (/^\d{1,3}(,\d{3})+$/.test(value)) {
      value = value.replace(/,/g, "");
    } else {
      value = value.replace(",", ".");
    }
    if (!/^\d+(\.\d{1,2})?$/.test(value)) return NaN;
    const [whole, fraction = ""] = value.split(".");
    return Number(whole) * 100 + Number(fraction.padEnd(2, "0"));
  }

  const centsToPlain = (cents) => (cents / 100).toFixed(2);

  function formatMoney(cents, currency) {
    return new Intl.NumberFormat("en-US", { style: "currency", currency }).format(cents / 100);
  }

  // ---------- Balances and status ----------

  const paidCents = (invoice) => invoice.payments.reduce((sum, p) => sum + p.amountCents, 0);
  const balanceCents = (invoice) => invoice.amountCents - paidCents(invoice);

  // "paid", "overdue", "partial", or "open"
  function statusOf(invoice, today) {
    const balance = balanceCents(invoice);
    if (balance <= 0) return "paid";
    if (invoice.dueDate < today) return "overdue";
    if (paidCents(invoice) > 0) return "partial";
    return "open";
  }

  const STATUS_LABELS = { paid: "Paid", overdue: "Overdue", partial: "Partly paid", open: "Open" };

  function summary(invoices, today) {
    let outstandingCents = 0;
    let overdueCents = 0;
    let overdueCount = 0;
    let collectedCents = 0;
    let openCount = 0;
    for (const invoice of invoices) {
      const balance = Math.max(0, balanceCents(invoice));
      collectedCents += paidCents(invoice);
      if (balance > 0) {
        outstandingCents += balance;
        openCount += 1;
        if (invoice.dueDate < today) {
          overdueCents += balance;
          overdueCount += 1;
        }
      }
    }
    return { outstandingCents, overdueCents, overdueCount, collectedCents, openCount };
  }

  // Overdue first (oldest due date first), then open by due date, then paid (newest first).
  function sortInvoices(invoices, today) {
    const rank = { overdue: 0, partial: 1, open: 1, paid: 2 };
    return [...invoices].sort((a, b) => {
      const ra = rank[statusOf(a, today)];
      const rb = rank[statusOf(b, today)];
      if (ra !== rb) return ra - rb;
      if (ra === 2) return b.dueDate.localeCompare(a.dueDate);
      return a.dueDate.localeCompare(b.dueDate) || a.number.localeCompare(b.number);
    });
  }

  // ---------- Validation ----------

  const newId = () => Math.random().toString(16).slice(2, 10) + Date.now().toString(16).slice(-6);
  const clean = (value, max) => String(value ?? "").trim().slice(0, max);

  // input: { number, client, issueDate, dueDate, amount (text), notes }
  function validateInvoice(input, existing = []) {
    const errors = {};
    const number = clean(input.number, 40);
    const client = clean(input.client, 120);
    const amountCents = parseAmount(input.amount);
    if (!number) errors.number = "Enter an invoice number.";
    else if (existing.some((inv) => inv.number.toLowerCase() === number.toLowerCase() && inv.id !== input.id)) errors.number = "Another invoice already uses this number.";
    if (!client) errors.client = "Enter the client's name.";
    if (!isISODate(input.issueDate)) errors.issueDate = "Choose the issue date.";
    if (!isISODate(input.dueDate)) errors.dueDate = "Choose the due date.";
    else if (isISODate(input.issueDate) && input.dueDate < input.issueDate) errors.dueDate = "The due date can't be before the issue date.";
    if (!Number.isFinite(amountCents) || amountCents <= 0) errors.amount = "Enter the invoice total, for example 1200 or 1,200.50.";
    else if (amountCents > MAX_CENTS) errors.amount = "That amount is too large.";
    return {
      errors,
      invoice: { id: input.id || newId(), number, client, issueDate: input.issueDate, dueDate: input.dueDate, amountCents, notes: clean(input.notes, 2000), payments: input.payments || [] }
    };
  }

  // input: { date, amount (text), note }
  function validatePayment(invoice, input) {
    const errors = {};
    const amountCents = parseAmount(input.amount);
    if (!isISODate(input.date)) errors.date = "Choose the payment date.";
    if (!Number.isFinite(amountCents) || amountCents <= 0) errors.amount = "Enter the amount received, for example 500.";
    else if (amountCents > balanceCents(invoice)) errors.amount = `That's more than the ${centsToPlain(balanceCents(invoice))} still owed.`;
    return { errors, payment: { id: newId(), date: input.date, amountCents, note: clean(input.note, 200) } };
  }

  // ---------- Storage format ----------

  function serialize(state) {
    return JSON.stringify({ version: 1, currency: state.currency, invoices: state.invoices });
  }

  // Throws if the saved text isn't a valid file from this tool.
  function parseStored(text) {
    const data = JSON.parse(text);
    if (!data || data.version !== 1 || !Array.isArray(data.invoices)) throw new Error("Unrecognized data");
    const currency = CURRENCIES.includes(data.currency) ? data.currency : "USD";
    const invoices = data.invoices.map((inv) => {
      const ok = inv && typeof inv.id === "string" && typeof inv.number === "string" && typeof inv.client === "string"
        && isISODate(inv.issueDate) && isISODate(inv.dueDate) && Number.isInteger(inv.amountCents) && Array.isArray(inv.payments);
      if (!ok) throw new Error("Unrecognized invoice");
      return {
        id: inv.id, number: inv.number, client: inv.client, issueDate: inv.issueDate, dueDate: inv.dueDate,
        amountCents: inv.amountCents, notes: typeof inv.notes === "string" ? inv.notes : "",
        payments: inv.payments.filter((p) => p && isISODate(p.date) && Number.isInteger(p.amountCents)).map((p) => ({
          id: typeof p.id === "string" ? p.id : newId(), date: p.date, amountCents: p.amountCents, note: typeof p.note === "string" ? p.note : ""
        }))
      };
    });
    return { currency, invoices };
  }

  // ---------- CSV ----------

  // Cells starting with = + - @ get a leading ' so spreadsheets don't run them as formulas.
  const protect = (value) => (/^[=+\-@\t\r]/.test(value) ? `'${value}` : value);
  const csvCell = (value) => {
    const text = protect(String(value));
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };

  function toCsv(invoices, today, currency) {
    const header = ["invoice_number", "client", "issue_date", "due_date", "currency", "amount", "paid", "balance", "status", "days_overdue", "payments", "notes"];
    const rows = sortInvoices(invoices, today).map((inv) => {
      const status = statusOf(inv, today);
      const late = status === "overdue" ? daysBetween(inv.dueDate, today) : "";
      const payments = inv.payments.map((p) => `${p.date} ${centsToPlain(p.amountCents)}`).join("; ");
      return [inv.number, inv.client, inv.issueDate, inv.dueDate, currency, centsToPlain(inv.amountCents), centsToPlain(paidCents(inv)),
        centsToPlain(Math.max(0, balanceCents(inv))), STATUS_LABELS[status], late, payments, inv.notes];
    });
    return "﻿" + [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
  }

  // ---------- Next invoice number ----------

  function nextNumber(invoices) {
    let best = null;
    for (const inv of invoices) {
      const match = inv.number.match(/^(.*?)(\d+)$/);
      if (match && (!best || Number(match[2]) > best.n)) best = { prefix: match[1], n: Number(match[2]), width: match[2].length };
    }
    if (!best) return "INV-001";
    return `${best.prefix}${String(best.n + 1).padStart(best.width, "0")}`;
  }

  return {
    CURRENCIES, STATUS_LABELS, toISO, isISODate, addDays, daysBetween, parseAmount, centsToPlain, formatMoney,
    paidCents, balanceCents, statusOf, summary, sortInvoices, validateInvoice, validatePayment,
    serialize, parseStored, toCsv, nextNumber
  };
})();

if (typeof module !== "undefined") module.exports = InvoiceCore;
