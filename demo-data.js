// Fictional demo invoices. Every business is made up and emails use example.com.
// Dates are relative to today, so the demo always shows overdue and upcoming invoices.
window.makeDemoInvoices = (today, addDays) => {
  const day = (n) => addDays(today, n);
  return [
    {
      id: "demo-1", number: "INV-031", client: "Demo: Juniper Street Bakery", issueDate: day(-45), dueDate: day(-15),
      amountCents: 301774, notes: "DEMO DATA. Website build, final 50%.",
      payments: [{ id: "demo-p1", date: day(-20), amountCents: 150000, note: "Bank transfer" }]
    },
    {
      id: "demo-2", number: "INV-032", client: "Demo: Harbor Light Yoga", issueDate: day(-40), dueDate: day(-10),
      amountCents: 84000, notes: "DEMO DATA. Booking page setup.", payments: []
    },
    {
      id: "demo-3", number: "INV-033", client: "Demo: Okoro Garden Design", issueDate: day(-20), dueDate: day(10),
      amountCents: 125000, notes: "DEMO DATA. Portfolio site, deposit.",
      payments: [{ id: "demo-p2", date: day(-5), amountCents: 50000, note: "Card" }]
    },
    {
      id: "demo-4", number: "INV-034", client: "Demo: Blue Kettle Tea Co", issueDate: day(-7), dueDate: day(23),
      amountCents: 62500, notes: "DEMO DATA. Monthly maintenance.", payments: []
    },
    {
      id: "demo-5", number: "INV-030", client: "Demo: Reed Accounting", issueDate: day(-60), dueDate: day(-30),
      amountCents: 95000, notes: "DEMO DATA. Paid in full.",
      payments: [{ id: "demo-p3", date: day(-32), amountCents: 95000, note: "Bank transfer" }]
    }
  ];
};
