// Page behavior: saving, the invoice list, dialogs, and export.
// The rules (balances, statuses, CSV) live in core.js.
(() => {
  "use strict";

  const STORAGE_KEY = "invoice-payment-tracker.v1";
  const C = InvoiceCore;
  const $ = (id) => document.getElementById(id);

  let state = { currency: "USD", invoices: [] };
  let filter = "outstanding";
  let editingId = null;
  let payingId = null;
  let undo = null;
  let storageOk = true;

  const today = () => C.toISO(new Date());
  const money = (cents) => C.formatMoney(cents, state.currency);
  const esc = (value) => String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const formatDate = (iso) => {
    const [y, m, d] = iso.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
  };

  // ---------- Storage ----------

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw !== null) state = C.parseStored(raw);
    } catch {
      storageOk = false;
      $("storage-alert").textContent = "Your saved invoices could not be read, or this browser blocks saving. Nothing was changed. Changes you make now won't be kept.";
      $("storage-alert").hidden = false;
    }
  }

  function save() {
    if (!storageOk) return;
    try {
      localStorage.setItem(STORAGE_KEY, C.serialize(state));
    } catch {
      $("storage-alert").textContent = "Not saved: this browser's storage is full or turned off. Export a CSV to keep a copy.";
      $("storage-alert").hidden = false;
    }
  }

  function commit(next, message, undoState) {
    state = next;
    save();
    undo = undoState || null;
    showMessage(message, Boolean(undoState));
    render();
  }

  function showMessage(text, canUndo) {
    $("message").hidden = !text;
    $("message-text").textContent = text || "";
    $("undo-button").hidden = !canUndo;
  }

  // ---------- Rendering ----------

  function render() {
    const now = today();
    const s = C.summary(state.invoices, now);
    $("currency").value = state.currency;
    $("stat-outstanding").textContent = money(s.outstandingCents);
    $("stat-outstanding-note").textContent = `${s.openCount} unpaid ${s.openCount === 1 ? "invoice" : "invoices"}`;
    $("stat-overdue").textContent = money(s.overdueCents);
    $("stat-overdue-note").textContent = s.overdueCount ? `${s.overdueCount} past the due date` : "Nothing overdue";
    $("stat-collected").textContent = money(s.collectedCents);

    for (const chip of $("filters").querySelectorAll(".chip")) {
      chip.setAttribute("aria-pressed", String(chip.dataset.filter === filter));
    }

    const shown = C.sortInvoices(state.invoices, now).filter((inv) => {
      const status = C.statusOf(inv, now);
      if (filter === "outstanding") return status !== "paid";
      if (filter === "overdue") return status === "overdue";
      if (filter === "paid") return status === "paid";
      return true;
    });

    $("invoice-rows").innerHTML = shown.map((inv) => {
      const status = C.statusOf(inv, now);
      const badgeClass = { paid: "badge--good", overdue: "badge--bad", partial: "badge--warn", open: "" }[status];
      const late = status === "overdue" ? ` · ${C.daysBetween(inv.dueDate, now)} days late` : "";
      return `
        <tr class="is-${status}">
          <th scope="row">${esc(inv.number)}</th>
          <td>${esc(inv.client)}${inv.notes ? `<span class="row-note">${esc(inv.notes)}</span>` : ""}</td>
          <td class="nowrap">${formatDate(inv.dueDate)}</td>
          <td class="num">${money(inv.amountCents)}</td>
          <td class="num">${money(C.paidCents(inv))}</td>
          <td class="num"><strong>${money(Math.max(0, C.balanceCents(inv)))}</strong></td>
          <td><span class="badge ${badgeClass}">${C.STATUS_LABELS[status]}</span><span class="late">${late}</span></td>
          <td class="actions">
            <button type="button" class="button button--small" data-action="pay" data-id="${esc(inv.id)}">${status === "paid" ? "Payments" : "Record payment"}<span class="visually-hidden"> for ${esc(inv.number)}</span></button>
            <button type="button" class="button button--small" data-action="edit" data-id="${esc(inv.id)}">Edit<span class="visually-hidden"> ${esc(inv.number)}</span></button>
            <button type="button" class="button button--small button--danger" data-action="delete" data-id="${esc(inv.id)}">Delete<span class="visually-hidden"> ${esc(inv.number)}</span></button>
          </td>
        </tr>`;
    }).join("");

    const empty = $("empty");
    empty.hidden = shown.length > 0;
    if (!state.invoices.length) empty.textContent = "No invoices yet. Click Add invoice, or Load demo to see how it works.";
    else empty.textContent = { outstanding: "Everything is paid. Nice.", overdue: "Nothing is overdue.", paid: "No invoices are fully paid yet.", all: "" }[filter];
  }

  // ---------- Invoice dialog ----------

  function showErrors(form, errors) {
    for (const el of form.querySelectorAll("[data-error]")) {
      el.textContent = errors[el.dataset.error] || "";
      const input = form.elements[el.dataset.error];
      if (input) input.setAttribute("aria-invalid", String(Boolean(errors[el.dataset.error])));
    }
    const first = Object.keys(errors)[0];
    if (first && form.elements[first]) form.elements[first].focus();
  }

  function openInvoice(id) {
    const form = $("invoice-form");
    const inv = state.invoices.find((i) => i.id === id);
    editingId = inv ? inv.id : null;
    $("invoice-dialog-title").textContent = inv ? `Edit ${inv.number}` : "Add invoice";
    form.number.value = inv ? inv.number : C.nextNumber(state.invoices);
    form.client.value = inv ? inv.client : "";
    form.issueDate.value = inv ? inv.issueDate : today();
    form.dueDate.value = inv ? inv.dueDate : C.addDays(today(), 30);
    form.amount.value = inv ? C.centsToPlain(inv.amountCents) : "";
    form.notes.value = inv ? inv.notes : "";
    showErrors(form, {});
    $("invoice-dialog").showModal();
    (inv ? form.amount : form.client).focus();
  }

  $("invoice-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target;
    const existing = state.invoices.find((i) => i.id === editingId);
    const { errors, invoice } = C.validateInvoice({
      id: editingId, number: form.number.value, client: form.client.value, issueDate: form.issueDate.value,
      dueDate: form.dueDate.value, amount: form.amount.value, notes: form.notes.value, payments: existing ? existing.payments : []
    }, state.invoices);
    if (existing && !errors.amount && invoice.amountCents < C.paidCents(existing)) {
      errors.amount = `Payments of ${money(C.paidCents(existing))} are already recorded. The total can't be lower.`;
    }
    if (Object.keys(errors).length) return showErrors(form, errors);
    const invoices = existing ? state.invoices.map((i) => (i.id === invoice.id ? invoice : i)) : [...state.invoices, invoice];
    $("invoice-dialog").close();
    commit({ ...state, invoices }, existing ? `Saved ${invoice.number}.` : `Added ${invoice.number} for ${money(invoice.amountCents)}.`);
  });

  // ---------- Payment dialog ----------

  function renderPayments() {
    const inv = state.invoices.find((i) => i.id === payingId);
    if (!inv) return;
    const balance = Math.max(0, C.balanceCents(inv));
    $("payment-dialog-title").textContent = `Payments for ${inv.number}`;
    $("payment-summary").innerHTML = `${esc(inv.client)} · Total ${money(inv.amountCents)} · Paid ${money(C.paidCents(inv))} · <strong>Balance ${money(balance)}</strong>`;
    $("payment-list").innerHTML = inv.payments.length
      ? inv.payments.map((p) => `<li><span>${formatDate(p.date)}</span><span class="num">${money(p.amountCents)}</span><span class="hint">${esc(p.note)}</span>
          <button type="button" class="link-button" data-remove-payment="${esc(p.id)}">Remove<span class="visually-hidden"> payment of ${money(p.amountCents)}</span></button></li>`).join("")
      : '<li class="hint">No payments recorded yet.</li>';
    const form = $("payment-form");
    const paid = balance === 0;
    for (const name of ["amount", "date", "note"]) form.elements[name].disabled = paid;
    $("payment-save").disabled = paid;
    if (paid) form.amount.value = "";
  }

  function openPayments(id) {
    payingId = id;
    const form = $("payment-form");
    const inv = state.invoices.find((i) => i.id === id);
    form.amount.value = C.centsToPlain(Math.max(0, C.balanceCents(inv)));
    form.date.value = today();
    form.note.value = "";
    showErrors(form, {});
    renderPayments();
    $("payment-dialog").showModal();
    form.amount.select();
  }

  $("payment-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const form = event.target;
    const inv = state.invoices.find((i) => i.id === payingId);
    const { errors, payment } = C.validatePayment(inv, { amount: form.amount.value, date: form.date.value, note: form.note.value });
    if (Object.keys(errors).length) return showErrors(form, errors);
    const updated = { ...inv, payments: [...inv.payments, payment].sort((a, b) => a.date.localeCompare(b.date)) };
    const before = state;
    commit({ ...state, invoices: state.invoices.map((i) => (i.id === inv.id ? updated : i)) },
      `Recorded ${money(payment.amountCents)} on ${inv.number}. Balance: ${money(Math.max(0, C.balanceCents(updated)))}.`, before);
    showErrors(form, {});
    form.amount.value = C.centsToPlain(Math.max(0, C.balanceCents(updated)));
    form.note.value = "";
    renderPayments();
  });

  $("payment-list").addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove-payment]");
    if (!button) return;
    const inv = state.invoices.find((i) => i.id === payingId);
    const updated = { ...inv, payments: inv.payments.filter((p) => p.id !== button.dataset.removePayment) };
    const before = state;
    commit({ ...state, invoices: state.invoices.map((i) => (i.id === inv.id ? updated : i)) }, `Removed a payment from ${inv.number}.`, before);
    renderPayments();
  });

  // ---------- List actions ----------

  $("invoice-rows").addEventListener("click", (event) => {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const id = button.dataset.id;
    if (button.dataset.action === "pay") openPayments(id);
    if (button.dataset.action === "edit") openInvoice(id);
    if (button.dataset.action === "delete") {
      const inv = state.invoices.find((i) => i.id === id);
      const before = state;
      commit({ ...state, invoices: state.invoices.filter((i) => i.id !== id) }, `Deleted ${inv.number}.`, before);
    }
  });

  $("filters").addEventListener("click", (event) => {
    const chip = event.target.closest(".chip");
    if (!chip) return;
    filter = chip.dataset.filter;
    render();
  });

  $("currency").addEventListener("change", (event) => {
    commit({ ...state, currency: event.target.value }, `Showing amounts in ${event.target.value}. Amounts aren't converted.`);
  });

  $("undo-button").addEventListener("click", () => {
    if (!undo) return;
    const previous = undo;
    commit(previous, "Undone.");
    if ($("payment-dialog").open) renderPayments();
  });

  $("add-button").addEventListener("click", () => openInvoice(null));

  $("demo-button").addEventListener("click", () => {
    const before = state;
    const invoices = window.makeDemoInvoices(today(), C.addDays);
    commit({ ...state, invoices }, "Loaded 5 demo invoices. Click Undo to go back to your own.", before);
    filter = "all";
    render();
  });

  $("export-button").addEventListener("click", () => {
    if (!state.invoices.length) return showMessage("There are no invoices to export yet.", false);
    const blob = new Blob([C.toCsv(state.invoices, today(), state.currency)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `invoices-${today()}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showMessage(`Exported ${state.invoices.length} ${state.invoices.length === 1 ? "invoice" : "invoices"} to CSV.`, false);
  });

  for (const button of document.querySelectorAll("[data-close]")) {
    button.addEventListener("click", () => button.closest("dialog").close());
  }

  // Another tab changed the data: reload it.
  window.addEventListener("storage", (event) => {
    if (event.key === STORAGE_KEY) { load(); render(); }
  });

  load();
  render();
})();
