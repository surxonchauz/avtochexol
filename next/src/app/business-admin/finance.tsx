"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

type Account = { id: string; name: string; account_type: string; balance_uzs: string | number };
type Category = { id: string; name: string; expense_class: string };
type BalanceRow = {
  id: string;
  name?: string;
  phone?: string;
  customer_name?: string;
  order_no?: string;
  purchase_no?: string;
  description?: string;
  supplier_name?: string;
  category_name?: string;
  incurred_at?: string;
  receivable_uzs?: string | number;
  payable_uzs?: string | number;
  received_uzs?: string | number;
  amount_uzs?: string | number;
  balance_uzs: string | number;
  due_date?: string | null;
};
type Payment = {
  id: string;
  payment_type: string;
  amount_uzs: string | number;
  paid_at: string;
  reference: string | null;
  customer_name: string | null;
  supplier_name: string | null;
  expense_description: string | null;
  account_name: string;
};
type ReportSection = Record<string, string>;
type FinanceReport = {
  period: {
    from: string;
    to: string;
    previousFrom: string;
    previousTo: string;
    days: number;
    timezone: string;
  };
  basis: {
    profitAndLoss: string;
    cashFlow: string;
    inventory: string;
  };
  current: {
    sales: ReportSection;
    profitAndLoss: ReportSection;
    expenses: ReportSection;
    cashFlow: ReportSection;
    snapshots: ReportSection;
  };
  previous: {
    sales: ReportSection;
    profitAndLoss: ReportSection;
    expenses: ReportSection;
    cashFlow: ReportSection;
    snapshots: ReportSection;
  };
  changes: Record<string, {
    current: string;
    previous: string;
    change: string;
    changePercent: string | null;
  }>;
};
type PeriodClosing = {
  id: string;
  period_start: string;
  period_end: string;
  status: "closed" | "reopened";
  closed_at: string;
  reopened_at: string | null;
  reason: string | null;
  closed_by_firstname: string;
  closed_by_lastname: string;
};
type Overview = {
  accounts: Account[];
  customers: BalanceRow[];
  suppliers: BalanceRow[];
  orders: BalanceRow[];
  purchases: BalanceRow[];
  expenses: BalanceRow[];
  categories: Category[];
  payments: Payment[];
};

const paymentLabels: Record<string, string> = {
  customer_receipt: "Mijozdan to‘lov",
  supplier_payment: "Yetkazib beruvchiga to‘lov",
  refund: "Mijozga qaytarish",
  expense_payment: "Xarajat to‘lovi",
};

function money(value: string | number) {
  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    throw new Error("Serverdan kelgan pul miqdori xavfsiz butun son emas.");
  }
  const raw = String(value);
  if (!/^\d+$/.test(raw)) throw new Error("Serverdan kelgan pul miqdori noto‘g‘ri.");
  return `${new Intl.NumberFormat("uz-UZ").format(BigInt(raw))} so‘m`;
}

function dateLabel(value: string) {
  const [year, month, day] = value.slice(0, 10).split("-");
  return `${day}.${month}.${year}`;
}

function monthDates(monthOffset: number) {
  const parts = new Intl.DateTimeFormat("en", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Tashkent",
  }).formatToParts(new Date());
  const year = Number(parts.find((part) => part.type === "year")?.value);
  const month = Number(parts.find((part) => part.type === "month")?.value);
  const first = new Date(Date.UTC(year, month - 1 + monthOffset, 1));
  const last = new Date(Date.UTC(year, month + monthOffset, 0));
  const iso = (date: Date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
  return { from: iso(first), to: iso(last) };
}

function csvCell(value: string) {
  return `"${value.replaceAll('"', '""')}"`;
}

function reportCsv(report: FinanceReport) {
  const rows: Array<[string, string, string, string, string]> = [
    ["Bo‘lim", "Ko‘rsatkich", "Joriy davr", "Oldingi davr", "Farq"],
    ["Sotuv", "Yalpi sotuv", report.current.sales.gross, report.previous.sales.gross, report.changes.grossSales.change],
    ["Sotuv", "Chegirmalar", report.current.sales.discounts, report.previous.sales.discounts, report.changes.discounts.change],
    ["Sotuv", "Sof sotuv", report.current.sales.net, report.previous.sales.net, report.changes.netSales.change],
    ["Foyda va zarar", "Material sarfi", report.current.profitAndLoss.materialConsumption, report.previous.profitAndLoss.materialConsumption, report.changes.materialConsumption.change],
    ["Foyda va zarar", "Bevosita xarajatlar", report.changes.directCosts.current, report.changes.directCosts.previous, report.changes.directCosts.change],
    ["Foyda va zarar", "Yalpi foyda", report.current.profitAndLoss.grossProfit, report.previous.profitAndLoss.grossProfit, report.changes.grossProfit.change],
    ["Foyda va zarar", "Operatsion xarajatlar", report.current.profitAndLoss.operatingExpenses, report.previous.profitAndLoss.operatingExpenses, report.changes.operatingExpenses.change],
    ["Foyda va zarar", "Sof foyda", report.current.profitAndLoss.netProfit, report.previous.profitAndLoss.netProfit, report.changes.netProfit.change],
    ["Pul oqimi", "Mijozlardan tushum", report.current.cashFlow.customerReceipts, report.previous.cashFlow.customerReceipts, report.changes.customerReceipts.change],
    ["Pul oqimi", "Yetkazib beruvchiga to‘lov", report.current.cashFlow.supplierPayments, report.previous.cashFlow.supplierPayments, report.changes.supplierPayments.change],
    ["Pul oqimi", "Xarajatlar to‘lovi", report.current.cashFlow.expensePayments, report.previous.cashFlow.expensePayments, report.changes.expensePayments.change],
    ["Pul oqimi", "Sof pul oqimi", report.current.cashFlow.net, report.previous.cashFlow.net, report.changes.netCashFlow.change],
    ["Xarajatlar", "Hisoblangan xarajat", report.current.expenses.incurred, report.previous.expenses.incurred, report.changes.expensesIncurred.change],
    ["Xarajatlar", "To‘langan xarajat", report.current.expenses.paid, report.previous.expenses.paid, report.changes.expensePayments.change],
  ];
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(";")).join("\r\n")}`;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body ? { "Content-Type": "application/json" } : {}),
      ...init?.headers,
    },
    cache: "no-store",
  });
  const payload: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const message = typeof payload === "object" && payload !== null &&
      "error" in payload && typeof payload.error === "string"
      ? payload.error
      : "So‘rovni bajarib bo‘lmadi.";
    throw new Error(message);
  }
  return payload as T;
}

export default function BusinessFinance() {
  const [section, setSection] = useState<"accounts" | "payments" | "expenses" | "balances" | "reports">("accounts");
  const [data, setData] = useState<Overview>({
    accounts: [], customers: [], suppliers: [], orders: [], purchases: [], expenses: [], categories: [], payments: [],
  });
  const [paymentType, setPaymentType] = useState("customer_receipt");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const pending = useRef<Record<string, { key: string; body: string }>>({});
  const [periods, setPeriods] = useState<PeriodClosing[]>([]);
  const [report, setReport] = useState<FinanceReport | null>(null);
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo, setReportTo] = useState("");

  const loadData = useCallback(async () => {
    setError("");
    try {
      const [result, periodResult] = await Promise.all([
        api<{ data: Overview }>("/api/business-admin/finance"),
        api<{ data: PeriodClosing[] }>("/api/business-admin/finance/periods"),
      ]);
      setData(result.data);
      setPeriods(periodResult.data);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Moliyaviy ma’lumotlarni yuklab bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  async function submit(
    event: FormEvent<HTMLFormElement>,
    url: string,
    successMessage: string,
    bodyFromForm: (form: FormData) => Record<string, unknown>,
    idempotent = false,
  ) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const body = JSON.stringify(bodyFromForm(new FormData(formElement)));
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const headers: Record<string, string> = {};
      if (idempotent) {
        const existing = pending.current[url];
        if (existing?.body !== body) pending.current[url] = { key: crypto.randomUUID(), body };
        headers["Idempotency-Key"] = pending.current[url].key;
      }
      await api(url, { method: "POST", headers, body });
      if (idempotent) delete pending.current[url];
      formElement.reset();
      setNotice(successMessage);
      await loadData();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Ma’lumotni saqlab bo‘lmadi.");
    } finally {
      setSaving(false);
    }
  }

  const entityOptions = paymentType === "customer_receipt" || paymentType === "refund"
    ? data.orders.filter((order) => paymentType !== "refund" || BigInt(String(order.received_uzs ?? "0")) > BigInt(0))
    : paymentType === "supplier_payment"
      ? data.purchases
      : data.expenses;

  async function loadReport(from = reportFrom, to = reportTo) {
    if (!from || !to) {
      setError("Hisobot uchun boshlanish va tugash sanasini tanlang.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const query = new URLSearchParams({ from, to });
      const result = await api<{ data: FinanceReport }>(`/api/business-admin/finance/reports?${query}`);
      setReport(result.data);
    } catch (reportError) {
      setError(reportError instanceof Error ? reportError.message : "Hisobotni yuklab bo‘lmadi.");
    } finally {
      setSaving(false);
    }
  }

  function chooseReportRange(range: "day" | "week" | "month" | "year") {
    const { from: monthStart } = monthDates(0);
    const todayParts = new Intl.DateTimeFormat("en", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: "Asia/Tashkent",
    }).formatToParts(new Date());
    const year = Number(todayParts.find((part) => part.type === "year")?.value);
    const month = Number(todayParts.find((part) => part.type === "month")?.value);
    const day = Number(todayParts.find((part) => part.type === "day")?.value);
    const today = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const date = new Date(Date.UTC(year, month - 1, day));
    if (range === "week") {
      const weekday = date.getUTCDay() || 7;
      date.setUTCDate(date.getUTCDate() - weekday + 1);
    } else if (range === "month") {
      date.setUTCDate(1);
    } else if (range === "year") {
      date.setUTCMonth(0, 1);
    }
    const from = range === "month" ? monthStart
      : `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}-${String(date.getUTCDate()).padStart(2, "0")}`;
    setReportFrom(from);
    setReportTo(today);
    void loadReport(from, today);
  }

  function exportReport() {
    if (!report) return;
    const blob = new Blob([reportCsv(report)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `moliyaviy-hisobot-${report.period.from}-${report.period.to}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function reopenPeriod(period: PeriodClosing) {
    const reason = window.prompt("Davrni qayta ochish sababini kiriting:");
    if (!reason?.trim()) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api(`/api/business-admin/finance/periods/${period.id}/reopen`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      setNotice(`${period.period_start.slice(0, 7)} davri qayta ochildi.`);
      await loadData();
    } catch (reopenError) {
      setError(reopenError instanceof Error ? reopenError.message : "Hisobot davrini qayta ochib bo‘lmadi.");
    } finally {
      setSaving(false);
    }
  }

  const reportRows = report ? [
    ["Yalpi sotuv", "grossSales"],
    ["Chegirmalar", "discounts"],
    ["Sof sotuv", "netSales"],
    ["Material sarfi", "materialConsumption"],
    ["Bevosita xarajatlar", "directCosts"],
    ["Yalpi foyda", "grossProfit"],
    ["Operatsion xarajatlar", "operatingExpenses"],
    ["Boshqa xarajatlar", "otherExpenses"],
    ["Sof foyda", "netProfit"],
    ["Mijozlardan tushum", "customerReceipts"],
    ["Mijozga qaytarilgan pul", "refunds"],
    ["Yetkazib beruvchiga to‘lov", "supplierPayments"],
    ["Xarajatlar uchun to‘lov", "expensePayments"],
    ["Sof pul oqimi", "netCashFlow"],
    ["Hisoblangan xarajatlar", "expensesIncurred"],
  ] as const : [];

  return (
    <section className="business-inventory">
      <nav className="business-tabs" aria-label="Moliya bo‘limlari">
        {([
          ["accounts", "Hisoblar"],
          ["payments", "To‘lovlar"],
          ["expenses", "Xarajatlar"],
          ["balances", "Qarzlar"],
          ["reports", "Hisobotlar"],
        ] as const).map(([key, label]) => (
          <button className={section === key ? "business-tab is-active" : "business-tab"}
            key={key} type="button" onClick={() => { setSection(key); setError(""); setNotice(""); }}>
            {label}
          </button>
        ))}
      </nav>
      {error && <p className="business-message is-error" role="alert">{error}</p>}
      {notice && <p className="business-message is-success" role="status">{notice}</p>}
      {loading ? <p className="business-empty">Moliyaviy ma’lumotlar yuklanmoqda…</p> : (
        <>
          {section === "accounts" && (
            <div className="business-panel-grid">
              <div className="business-inventory-forms">
                <section className="business-panel">
                  <div className="business-panel-heading"><div><span className="eyebrow">KASSA VA BANK</span><h2>Hisob ochish</h2></div></div>
                  <form className="business-form" onSubmit={(event) => void submit(
                    event, "/api/business-admin/finance/accounts", "Hisob yaratildi.",
                    (form) => ({
                      name: form.get("name"),
                      accountType: form.get("accountType"),
                      openingBalance: form.get("openingBalance") || "0",
                      occurredAt: form.get("occurredAt"),
                      notes: form.get("notes"),
                    }),
                  )}>
                    <label>Hisob nomi<input name="name" maxLength={120} required placeholder="Masalan: Asosiy kassa" /></label>
                    <label>Hisob turi<select name="accountType" defaultValue="cash"><option value="cash">Naqd pul</option><option value="bank">Bank</option><option value="card">Karta</option><option value="other">Boshqa</option></select></label>
                    <label>Boshlang‘ich qoldiq (so‘m)<input name="openingBalance" type="number" min="0" step="1" defaultValue="0" required /></label>
                    <label>Qoldiq sanasi (ixtiyoriy)<input name="occurredAt" type="datetime-local" /></label>
                    <label>Izoh<textarea name="notes" rows={2} maxLength={1000} /></label>
                    <p className="business-help">Boshlang‘ich qoldiqni faqat haqiqiy kassa yoki bank qoldig‘i bilan kiriting. Hisob qoldig‘i barcha yozuvlardan avtomatik hisoblanadi.</p>
                    <button className="button" disabled={saving} type="submit">{saving ? "Saqlanmoqda…" : "Hisobni saqlash"}</button>
                  </form>
                </section>
                <section className="business-panel">
                  <div className="business-panel-heading"><div><span className="eyebrow">ICHKI O‘TKAZMA</span><h2>Hisoblar orasida pul o‘tkazish</h2></div></div>
                  {data.accounts.length < 2 ? <p className="business-empty">O‘tkazma uchun avval kamida ikkita hisob yarating.</p> : (
                    <form className="business-form" onSubmit={(event) => void submit(
                      event, "/api/business-admin/finance/transfers", "Hisoblar orasida pul o‘tkazildi.", (form) => ({
                        fromAccountId: form.get("fromAccountId"),
                        toAccountId: form.get("toAccountId"),
                        amount: form.get("amount"),
                        occurredAt: form.get("occurredAt"),
                        notes: form.get("notes"),
                      }), true,
                    )}>
                      <label>Qaysi hisobdan<select name="fromAccountId" required defaultValue=""><option value="" disabled>Tanlang</option>{data.accounts.map((account) => <option key={account.id} value={account.id}>{account.name} · {money(account.balance_uzs)}</option>)}</select></label>
                      <label>Qaysi hisobga<select name="toAccountId" required defaultValue=""><option value="" disabled>Tanlang</option>{data.accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
                      <label>Summa (so‘m)<input name="amount" type="number" min="1" step="1" required /></label>
                      <label>Sana (ixtiyoriy)<input name="occurredAt" type="datetime-local" /></label>
                      <label>Izoh<textarea name="notes" rows={2} maxLength={2000} /></label>
                      <p className="business-help">O‘tkazma pulning jami miqdorini o‘zgartirmaydi; ikkala hisobda qarama-qarshi yozuvlar yaratiladi.</p>
                      <button className="button button-outline" disabled={saving} type="submit">Pul o‘tkazish</button>
                    </form>
                  )}
                </section>
              </div>
              <section className="business-panel">
                <div className="business-panel-heading"><div><span className="eyebrow">JORIY QOLDIQLAR</span><h2>Hisoblar</h2></div><span className="business-count">{data.accounts.length}</span></div>
                {!data.accounts.length ? <p className="business-empty">Hali hisob ochilmagan.</p> : (
                  <div className="business-table-wrap"><table className="business-table">
                    <thead><tr><th>Hisob</th><th>Turi</th><th>Qoldiq</th></tr></thead>
                    <tbody>{data.accounts.map((account) => <tr key={account.id}><td><strong>{account.name}</strong></td><td>{({ cash: "Naqd pul", bank: "Bank", card: "Karta", other: "Boshqa" } as Record<string, string>)[account.account_type] ?? account.account_type}</td><td><strong>{money(account.balance_uzs)}</strong></td></tr>)}</tbody>
                  </table></div>
                )}
              </section>
            </div>
          )}

          {section === "payments" && (
            <div className="business-panel-grid">
              <section className="business-panel">
                <div className="business-panel-heading"><div><span className="eyebrow">KASSA KIRIMI/CHIQIMI</span><h2>To‘lovni qayd etish</h2></div></div>
                {!data.accounts.length ? <p className="business-empty">Avval “Hisoblar” bo‘limida kassa yoki bank hisobini yarating.</p> : (
                  <form className="business-form" onSubmit={(event) => void submit(
                    event, "/api/business-admin/finance/payments", "To‘lov moliyaviy hisobga yozildi.", (form) => ({
                      paymentType: paymentType,
                      accountId: form.get("accountId"),
                      amount: form.get("amount"),
                      paidAt: form.get("paidAt"),
                      reference: form.get("reference"),
                      notes: form.get("notes"),
                      ...(paymentType === "customer_receipt" || paymentType === "refund" ? { orderId: form.get("entityId") } : {}),
                      ...(paymentType === "supplier_payment" ? { purchaseId: form.get("entityId") } : {}),
                      ...(paymentType === "expense_payment" ? { expenseId: form.get("entityId") } : {}),
                    }), true,
                  )}>
                    <label>To‘lov turi<select value={paymentType} onChange={(event) => setPaymentType(event.target.value)}><option value="customer_receipt">Mijozdan pul olish</option><option value="supplier_payment">Yetkazib beruvchiga to‘lash</option><option value="expense_payment">Xarajatni to‘lash</option><option value="refund">Mijozga pul qaytarish</option></select></label>
                    <label>{paymentType === "customer_receipt" || paymentType === "refund" ? "Buyurtma" : paymentType === "supplier_payment" ? "Xarid" : "Xarajat"}
                      <select key={paymentType} name="entityId" required defaultValue=""><option value="" disabled>Tanlang</option>
                        {entityOptions.map((item) => <option key={item.id} value={item.id}>
                          {item.order_no
                            ? `${item.order_no} · ${item.customer_name} · ${paymentType === "refund" ? money(item.received_uzs ?? "0") : money(item.balance_uzs)}`
                            : `${item.purchase_no ?? item.description} · ${money(item.balance_uzs)}`}
                        </option>)}
                      </select>
                    </label>
                    <label>Pul tushadigan/chiqadigan hisob<select name="accountId" required defaultValue=""><option value="" disabled>Tanlang</option>{data.accounts.map((account) => <option key={account.id} value={account.id}>{account.name}</option>)}</select></label>
                    <label>Summa (so‘m)<input name="amount" type="number" min="1" step="1" required /></label>
                    <label>Sana (ixtiyoriy)<input name="paidAt" type="datetime-local" /></label>
                    <label>Chek yoki izoh raqami<input name="reference" maxLength={200} /></label>
                    <label>Izoh<textarea name="notes" rows={2} maxLength={2000} /></label>
                    <p className="business-help">To‘lov summasi bog‘langan qarzdan oshib ketmaydi. Takroriy yuborish bitta to‘lov sifatida qayd etiladi.</p>
                    <button className="button" disabled={saving || !entityOptions.length} type="submit">{saving ? "Saqlanmoqda…" : "To‘lovni saqlash"}</button>
                  </form>
                )}
              </section>
              <section className="business-panel">
                <div className="business-panel-heading"><div><span className="eyebrow">TO‘LOV TARIXI</span><h2>Oxirgi to‘lovlar</h2></div><span className="business-count">{data.payments.length}</span></div>
                {!data.payments.length ? <p className="business-empty">Hali to‘lov qayd etilmagan.</p> : (
                  <div className="business-table-wrap"><table className="business-table">
                    <thead><tr><th>Sana / turi</th><th>Kimga yoki nima uchun</th><th>Hisob</th><th>Summa</th></tr></thead>
                    <tbody>{data.payments.map((payment) => <tr key={payment.id}>
                      <td><strong>{paymentLabels[payment.payment_type] ?? payment.payment_type}</strong><small>{new Intl.DateTimeFormat("uz-UZ", { dateStyle: "medium" }).format(new Date(payment.paid_at))}</small></td>
                      <td>{payment.customer_name ?? payment.supplier_name ?? payment.expense_description ?? "—"}{payment.reference && <small>{payment.reference}</small>}</td>
                      <td>{payment.account_name}</td><td>{money(payment.amount_uzs)}</td>
                    </tr>)}</tbody>
                  </table></div>
                )}
              </section>
            </div>
          )}

          {section === "expenses" && (
            <div className="business-panel-grid">
              <div className="business-inventory-forms">
                <section className="business-panel">
                  <div className="business-panel-heading"><div><span className="eyebrow">XARAJAT TURI</span><h2>Kategoriya qo‘shish</h2></div></div>
                  <form className="business-form business-inline-form" onSubmit={(event) => void submit(
                    event, "/api/business-admin/finance/expense-categories", "Xarajat kategoriyasi qo‘shildi.", (form) => ({
                      name: form.get("name"), expenseClass: form.get("expenseClass"),
                    }),
                  )}>
                    <label>Nomi<input name="name" maxLength={120} required placeholder="Masalan: Ijara" /></label>
                    <label>Hisob turi<select name="expenseClass"><option value="operating">Doimiy/operatsion</option><option value="direct">Buyurtmaga bevosita</option><option value="other">Boshqa</option></select></label>
                    <button className="button button-small" disabled={saving} type="submit">Qo‘shish</button>
                  </form>
                </section>
                <section className="business-panel">
                  <div className="business-panel-heading"><div><span className="eyebrow">XARAJATLAR</span><h2>Xarajat kiritish</h2></div></div>
                  {!data.categories.length ? <p className="business-empty">Avval xarajat kategoriyasini yarating.</p> : (
                    <form className="business-form" onSubmit={(event) => void submit(
                      event, "/api/business-admin/finance/expenses", "Xarajat qayd etildi. To‘lov alohida kiritiladi.", (form) => ({
                        categoryId: form.get("categoryId"),
                        description: form.get("description"),
                        amount: form.get("amount"),
                        incurredAt: form.get("incurredAt"),
                        dueDate: form.get("dueDate"),
                        notes: form.get("notes"),
                      }), true,
                    )}>
                      <label>Kategoriya<select name="categoryId" required defaultValue=""><option value="" disabled>Tanlang</option>{data.categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
                      <label>Nomi<input name="description" maxLength={240} required /></label>
                      <label>Summa (so‘m)<input name="amount" type="number" min="1" step="1" required /></label>
                      <label>Xarajat sanasi (ixtiyoriy)<input name="incurredAt" type="datetime-local" /></label>
                      <label>To‘lov muddati<input name="dueDate" type="date" /></label>
                      <label>Izoh<textarea name="notes" rows={2} maxLength={3000} /></label>
                      <p className="business-help">Xarajat kiritilganda hisobdan pul yechilmaydi. Haqiqiy to‘lovni “To‘lovlar” bo‘limida alohida qayd eting.</p>
                      <button className="button" disabled={saving} type="submit">Xarajatni saqlash</button>
                    </form>
                  )}
                </section>
              </div>
              <section className="business-panel">
                <div className="business-panel-heading"><div><span className="eyebrow">TO‘LANMAGAN XARAJATLAR</span><h2>Reja va majburiyatlar</h2></div><span className="business-count">{data.expenses.length}</span></div>
                {!data.expenses.length ? <p className="business-empty">To‘lanmagan xarajat yo‘q.</p> : (
                  <div className="business-table-wrap"><table className="business-table">
                    <thead><tr><th>Xarajat</th><th>Sana</th><th>Qolgan summa</th></tr></thead>
                    <tbody>{data.expenses.map((expense) => <tr key={expense.id}>
                      <td><strong>{expense.description}</strong><small>{expense.category_name}</small></td>
                      <td>{new Intl.DateTimeFormat("uz-UZ", { dateStyle: "medium" }).format(new Date(expense.incurred_at ?? ""))}{expense.due_date && <small>Muddati: {expense.due_date}</small>}</td>
                      <td>{money(expense.balance_uzs)}</td>
                    </tr>)}</tbody>
                  </table></div>
                )}
              </section>
            </div>
          )}

          {section === "balances" && (
            <div className="business-panel-grid">
              <section className="business-panel">
                <div className="business-panel-heading"><div><span className="eyebrow">MIJOZLARDAN OLINADI</span><h2>Debitor qarzlar</h2></div><span className="business-count">{data.customers.length}</span></div>
                {!data.customers.length ? <p className="business-empty">Mijozlardan olinadigan qarz yo‘q.</p> : (
                  <div className="business-table-wrap"><table className="business-table"><thead><tr><th>Mijoz</th><th>Telefon</th><th>Qarz</th></tr></thead><tbody>{data.customers.map((row) => <tr key={row.id}><td>{row.name}</td><td>{row.phone}</td><td><strong>{money(row.receivable_uzs ?? row.balance_uzs)}</strong></td></tr>)}</tbody></table></div>
                )}
              </section>
              <section className="business-panel">
                <div className="business-panel-heading"><div><span className="eyebrow">YETKAZIB BERUVCHILARGA TO‘LANADI</span><h2>Kreditor qarzlar</h2></div><span className="business-count">{data.suppliers.length}</span></div>
                {!data.suppliers.length ? <p className="business-empty">Yetkazib beruvchilarga qarz yo‘q.</p> : (
                  <div className="business-table-wrap"><table className="business-table"><thead><tr><th>Yetkazib beruvchi</th><th>Telefon</th><th>Qarz</th></tr></thead><tbody>{data.suppliers.map((row) => <tr key={row.id}><td>{row.name}</td><td>{row.phone || "—"}</td><td><strong>{money(row.payable_uzs ?? row.balance_uzs)}</strong></td></tr>)}</tbody></table></div>
                )}
              </section>
            </div>
          )}

          {section === "reports" && (
            <>
              <section className="business-panel">
                <div className="business-panel-heading">
                  <div><span className="eyebrow">MOLIYAVIY TAHLIL</span><h2>Hisobot davri</h2></div>
                  {report && <div className="business-actions">
                    <button className="button button-outline button-small" type="button" onClick={exportReport}>CSV yuklab olish</button>
                    <button className="button button-outline button-small" type="button" onClick={() => window.print()}>PDF / Chop etish</button>
                  </div>}
                </div>
                <div className="business-report-presets" aria-label="Tayyor hisobot davrlari">
                  <button className="button button-outline button-small" type="button" disabled={saving} onClick={() => chooseReportRange("day")}>Bugun</button>
                  <button className="button button-outline button-small" type="button" disabled={saving} onClick={() => chooseReportRange("week")}>Bu hafta</button>
                  <button className="button button-outline button-small" type="button" disabled={saving} onClick={() => chooseReportRange("month")}>Bu oy</button>
                  <button className="button button-outline button-small" type="button" disabled={saving} onClick={() => chooseReportRange("year")}>Bu yil</button>
                </div>
                <form className="business-form business-report-range" onSubmit={(event) => {
                  event.preventDefault();
                  void loadReport();
                }}>
                  <label>Boshlanish sanasi<input type="date" value={reportFrom} onChange={(event) => setReportFrom(event.target.value)} required /></label>
                  <label>Tugash sanasi<input type="date" value={reportTo} onChange={(event) => setReportTo(event.target.value)} required /></label>
                  <button className="button" disabled={saving}>{saving ? "Yuklanmoqda…" : "Hisobotni ko‘rish"}</button>
                </form>
                {!report ? <p className="business-empty">Davrni tanlab, hisobotni yuklang.</p> : (
                  <>
                    <p className="business-help">
                      Davr: {dateLabel(report.period.from)} – {dateLabel(report.period.to)}.
                      Taqqoslash: {dateLabel(report.period.previousFrom)} – {dateLabel(report.period.previousTo)}.
                      Hisoblash vaqti: {report.period.timezone}.
                    </p>
                    <div className="business-table-wrap">
                      <table className="business-table">
                        <thead><tr><th>Ko‘rsatkich</th><th>Joriy davr</th><th>Oldingi davr</th><th>Farq</th><th>O‘zgarish</th></tr></thead>
                        <tbody>{reportRows.map(([label, key]) => {
                          const metric = report.changes[key];
                          return <tr key={key}>
                            <td><strong>{label}</strong></td>
                            <td>{money(metric.current)}</td>
                            <td>{money(metric.previous)}</td>
                            <td>{money(metric.change)}</td>
                            <td>{metric.changePercent === null ? "—" : `${metric.changePercent}%`}</td>
                          </tr>;
                        })}</tbody>
                      </table>
                    </div>
                    <div className="business-report-snapshots">
                      <article><span>Hisoblar qoldig‘i (hozir)</span><strong>{money(report.current.snapshots.cashAndAccounts ?? "0")}</strong></article>
                      <article><span>Mijozlardan qarz (hozir)</span><strong>{money(report.current.snapshots.receivables ?? "0")}</strong></article>
                      <article><span>Yetkazib beruvchilarga qarz (hozir)</span><strong>{money(report.current.snapshots.payables ?? "0")}</strong></article>
                      <article><span>Ombordagi material qiymati (hozir)</span><strong>{money(report.current.snapshots.inventoryValuation ?? "0")}</strong></article>
                    </div>
                    <p className="business-help">
                      Foyda-zarar: {report.basis.profitAndLoss} Pul oqimi: {report.basis.cashFlow}
                      {" "}Qoldiq va qarz ko‘rsatkichlari joriy snapshot: {report.basis.inventory}
                    </p>
                  </>
                )}
              </section>

              <div className="business-panel-grid business-period-grid">
                <section className="business-panel">
                  <div className="business-panel-heading"><div><span className="eyebrow">OY YAKUNI</span><h2>Hisobot davrini yopish</h2></div></div>
                  <form className="business-form" onSubmit={(event) => void submit(
                    event,
                    "/api/business-admin/finance/periods/close",
                    "Oy yakunlandi. Hisobot nusxasi audit jurnalida saqlandi.",
                    (form) => ({ month: form.get("month"), reason: form.get("reason") }),
                  )}>
                    <label>Yopiladigan oy<input name="month" type="month" required /></label>
                    <label>Yopish izohi<textarea name="reason" rows={3} maxLength={1000} required placeholder="Masalan: 2026-yil sentabr hisoblari tekshirildi." /></label>
                    <p className="business-help">Faqat tugagan oyni yoping. Yopish paytidagi hisobot nusxasi audit jurnalida saqlanadi; shu davrga keyin moliyaviy yoki ombor yozuvi kiritilmaydi.</p>
                    <button className="button" disabled={saving} type="submit">{saving ? "Saqlanmoqda…" : "Oyni yopish"}</button>
                  </form>
                </section>
                <section className="business-panel">
                  <div className="business-panel-heading"><div><span className="eyebrow">YOPILGAN DAVRLAR</span><h2>Oylar tarixi</h2></div><span className="business-count">{periods.length}</span></div>
                  {!periods.length ? <p className="business-empty">Hali oy yakunlanmagan.</p> : (
                    <div className="business-table-wrap"><table className="business-table">
                      <thead><tr><th>Davr</th><th>Holat</th><th>Izoh</th><th>Amal</th></tr></thead>
                      <tbody>{periods.map((period) => <tr key={period.id}>
                        <td><strong>{period.period_start.slice(0, 7)}</strong><small>{dateLabel(period.period_start)} – {dateLabel(period.period_end)}</small></td>
                        <td>{period.status === "closed" ? "Yopilgan" : "Qayta ochilgan"}</td>
                        <td>{period.reason || "—"}<small>{[period.closed_by_firstname, period.closed_by_lastname].filter(Boolean).join(" ")}</small></td>
                        <td>{period.status === "closed" && <button className="business-text-button" type="button" disabled={saving} onClick={() => void reopenPeriod(period)}>Qayta ochish</button>}</td>
                      </tr>)}</tbody>
                    </table></div>
                  )}
                </section>
              </div>
            </>
          )}
        </>
      )}
    </section>
  );
}
