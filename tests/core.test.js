const test = require("node:test");
const assert = require("node:assert");
const C = require("../core.js");

const inv = (over = {}) => ({ id: "a", number: "INV-1", client: "Demo: Client", issueDate: "2026-01-01", dueDate: "2026-01-31", amountCents: 100000, notes: "", payments: [], ...over });

test("parses amounts into cents", () => {
  assert.strictEqual(C.parseAmount("1200"), 120000);
  assert.strictEqual(C.parseAmount("1,200.50"), 120050);
  assert.strictEqual(C.parseAmount("1 200,50"), 120050);
  assert.strictEqual(C.parseAmount("$99.9"), 9990);
  assert.ok(Number.isNaN(C.parseAmount("12.345")));
  assert.ok(Number.isNaN(C.parseAmount("abc")));
});

test("works out status from balance and due date", () => {
  assert.strictEqual(C.statusOf(inv(), "2026-01-15"), "open");
  assert.strictEqual(C.statusOf(inv(), "2026-02-01"), "overdue");
  assert.strictEqual(C.statusOf(inv({ payments: [{ id: "p", date: "2026-01-10", amountCents: 40000 }] }), "2026-01-15"), "partial");
  assert.strictEqual(C.statusOf(inv({ payments: [{ id: "p", date: "2026-01-10", amountCents: 100000 }] }), "2026-03-01"), "paid");
});

test("sums outstanding and overdue balances", () => {
  const list = [
    inv({ id: "1", payments: [{ id: "p", date: "2026-01-05", amountCents: 25000 }] }),
    inv({ id: "2", number: "INV-2", dueDate: "2026-03-01", amountCents: 50000 }),
    inv({ id: "3", number: "INV-3", payments: [{ id: "q", date: "2026-01-05", amountCents: 100000 }] })
  ];
  const s = C.summary(list, "2026-02-10");
  assert.deepStrictEqual(s, { outstandingCents: 125000, overdueCents: 75000, overdueCount: 1, collectedCents: 125000, openCount: 2 });
});

test("rejects a payment larger than the balance", () => {
  const { errors } = C.validatePayment(inv({ payments: [{ id: "p", date: "2026-01-05", amountCents: 90000 }] }), { date: "2026-01-20", amount: "200" });
  assert.ok(errors.amount);
});

test("validates invoices and duplicate numbers", () => {
  const { errors } = C.validateInvoice({ number: "INV-1", client: "", issueDate: "2026-02-01", dueDate: "2026-01-01", amount: "0" }, [inv()]);
  assert.deepStrictEqual(Object.keys(errors).sort(), ["amount", "client", "dueDate", "number"]);
});

test("exports CSV with balances and formula protection", () => {
  const csv = C.toCsv([inv({ client: "=HYPERLINK(1)", payments: [{ id: "p", date: "2026-01-05", amountCents: 25000 }] })], "2026-02-10", "USD");
  const lines = csv.replace(/^﻿/, "").trim().split("\r\n");
  assert.strictEqual(lines[0], "invoice_number,client,issue_date,due_date,currency,amount,paid,balance,status,days_overdue,payments,notes");
  assert.strictEqual(lines[1], "INV-1,'=HYPERLINK(1),2026-01-01,2026-01-31,USD,1000.00,250.00,750.00,Overdue,10,2026-01-05 250.00,");
});

test("round-trips saved data and rejects junk", () => {
  const state = { currency: "EUR", invoices: [inv()] };
  assert.deepStrictEqual(C.parseStored(C.serialize(state)), state);
  assert.throws(() => C.parseStored('{"version":2}'));
});

test("suggests the next invoice number", () => {
  assert.strictEqual(C.nextNumber([]), "INV-001");
  assert.strictEqual(C.nextNumber([inv({ number: "INV-009" }), inv({ number: "INV-012" })]), "INV-013");
});
