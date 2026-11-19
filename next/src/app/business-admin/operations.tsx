"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

type Service = {
  id: number;
  name: string;
  description?: string | null;
};

type Customer = {
  id: string;
  name: string;
  phone: string;
  address?: string | null;
  notes?: string | null;
};

type Order = {
  id: string;
  order_no: string;
  order_date: string;
  status: "new" | "in_progress" | "ready" | "delivered" | "cancelled";
  gross_total_uzs: string;
  discount_uzs: string;
  net_total_uzs: string;
  customer_name: string;
  customer_phone: string;
};

type OrderLine = {
  serviceId: string;
  quantity: string;
  unit: string;
  unitPrice: string;
  discount: string;
  directLaborCost: string;
  otherDirectCost: string;
};

const emptyLine = (): OrderLine => ({
  serviceId: "",
  quantity: "1",
  unit: "dona",
  unitPrice: "",
  discount: "0",
  directLaborCost: "0",
  otherDirectCost: "0",
});

const statusNames: Record<Order["status"], string> = {
  new: "Yangi",
  in_progress: "Jarayonda",
  ready: "Tayyor",
  delivered: "Topshirildi",
  cancelled: "Bekor qilindi",
};

function money(value: string) {
  return `${new Intl.NumberFormat("uz-UZ").format(BigInt(value))} so‘m`;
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

export default function BusinessOperations() {
  const [services, setServices] = useState<Service[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [section, setSection] = useState<"orders" | "customers" | "services">("orders");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [lines, setLines] = useState<OrderLine[]>([emptyLine()]);
  const orderSubmission = useRef<{ key: string; body: string } | null>(null);
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setError("");
    try {
      const [serviceResult, customerResult, orderResult] = await Promise.all([
        api<{ data: Service[] }>("/api/business-admin/services"),
        api<{ data: Customer[] }>("/api/business-admin/customers"),
        api<{ data: Order[] }>("/api/business-admin/orders"),
      ]);
      setServices(serviceResult.data);
      setCustomers(customerResult.data);
      setOrders(orderResult.data);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Ma’lumotlarni yuklab bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  async function createCustomer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setSaving(true);
    setError("");
    setNotice("");
    const form = new FormData(formElement);
    try {
      await api("/api/business-admin/customers", {
        method: "POST",
        body: JSON.stringify({
          name: form.get("name"),
          phone: form.get("phone"),
          address: form.get("address"),
          notes: form.get("notes"),
        }),
      });
      formElement.reset();
      setNotice("Mijoz saqlandi.");
      await loadData();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Mijozni saqlab bo‘lmadi.");
    } finally {
      setSaving(false);
    }
  }

  async function updateCustomer(event: FormEvent<HTMLFormElement>, customer: Customer) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api(`/api/business-admin/customers/${customer.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: form.get("name"),
          phone: form.get("phone"),
          address: form.get("address"),
          notes: form.get("notes"),
        }),
      });
      setEditingCustomerId(null);
      setNotice("Mijoz ma’lumotlari yangilandi.");
      await loadData();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Mijozni yangilab bo‘lmadi.");
    } finally {
      setSaving(false);
    }
  }

  async function createOrder(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setSaving(true);
    setError("");
    setNotice("");
    const form = new FormData(formElement);
    const body = JSON.stringify({
      customerId: form.get("customerId"),
      notes: form.get("notes"),
      items: lines.map((line) => ({
        serviceId: line.serviceId,
        quantity: line.quantity,
        unit: line.unit,
        unitPrice: line.unitPrice,
        discount: line.discount,
        directLaborCost: line.directLaborCost,
        otherDirectCost: line.otherDirectCost,
      })),
    });
    let submission = orderSubmission.current;
    if (!submission || submission.body !== body) {
      submission = { body, key: crypto.randomUUID() };
      orderSubmission.current = submission;
    }
    try {
      const result = await api<{ data: { orderNo: string; replayed: boolean } }>(
        "/api/business-admin/orders",
        {
          method: "POST",
          headers: { "Idempotency-Key": submission.key },
          body,
        },
      );
      orderSubmission.current = null;
      formElement.reset();
      setLines([emptyLine()]);
      setNotice(`Buyurtma ${result.data.orderNo} saqlandi.`);
      setSection("orders");
      await loadData();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Buyurtmani saqlab bo‘lmadi.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(order: Order, status: Order["status"]) {
    setError("");
    setNotice("");
    try {
      await api(`/api/business-admin/orders/${order.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      setNotice(`${order.order_no} buyurtmasi: ${statusNames[status].toLowerCase()}.`);
      await loadData();
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Holatni o‘zgartirib bo‘lmadi.");
    }
  }

  function updateLine(index: number, patch: Partial<OrderLine>) {
    setLines((current) => current.map((line, lineIndex) =>
      lineIndex === index ? { ...line, ...patch } : line,
    ));
  }

  const eligibleNextStatuses = (status: Order["status"]): Order["status"][] => {
    if (status === "new") return ["in_progress", "cancelled"];
    if (status === "in_progress") return ["ready", "cancelled"];
    if (status === "ready") return ["delivered", "cancelled"];
    return [];
  };

  return (
    <section className="business-operations">
      <nav className="business-tabs" aria-label="Biznes bo‘limlari">
        {([
          ["orders", "Buyurtmalar"],
          ["customers", "Mijozlar"],
          ["services", "Xizmatlar"],
        ] as const).map(([key, label]) => (
          <button
            className={section === key ? "business-tab is-active" : "business-tab"}
            key={key}
            onClick={() => { setSection(key); setError(""); setNotice(""); }}
            type="button"
          >
            {label}
          </button>
        ))}
      </nav>

      {error && <p className="business-message is-error" role="alert">{error}</p>}
      {notice && <p className="business-message is-success" role="status">{notice}</p>}
      {loading ? (
        <p className="business-empty">Ma’lumotlar yuklanmoqda…</p>
      ) : (
        <>
          {section === "orders" && (
            <div className="business-panel-grid">
              <section className="business-panel">
                <div className="business-panel-heading">
                  <div><span className="eyebrow">YANGI ISH</span><h2>Buyurtma yaratish</h2></div>
                </div>
                {!customers.length ? (
                  <p className="business-empty">Avval “Mijozlar” bo‘limida mijoz qo‘shing.</p>
                ) : !services.length ? (
                  <p className="business-empty">Avval Strapi admin panelining “Xizmatlar” bo‘limida xizmat yaratib, nashr qiling.</p>
                ) : (
                  <form className="business-form" onSubmit={createOrder}>
                    <label>Mijoz
                      <select name="customerId" required defaultValue="">
                        <option value="" disabled>Mijozni tanlang</option>
                        {customers.map((customer) => (
                          <option key={customer.id} value={customer.id}>{customer.name} · {customer.phone}</option>
                        ))}
                      </select>
                    </label>
                    {lines.map((line, index) => (
                      <fieldset className="business-order-line" key={index}>
                        <legend>{index + 1}-xizmat</legend>
                        <label>Xizmat
                          <select
                            required
                            value={line.serviceId}
                            onChange={(event) => updateLine(index, { serviceId: event.target.value })}
                          >
                            <option value="" disabled>Xizmatni tanlang</option>
                            {services.map((service) => (
                              <option key={service.id} value={service.id}>{service.name}</option>
                            ))}
                          </select>
                        </label>
                        <div className="business-field-row">
                          <label>Miqdor
                            <input min="0.001" step="0.001" type="number" required value={line.quantity}
                              onChange={(event) => updateLine(index, { quantity: event.target.value })} />
                          </label>
                          <label>Birlik
                            <input maxLength={32} required value={line.unit}
                              onChange={(event) => updateLine(index, { unit: event.target.value })} />
                          </label>
                        </div>
                        <div className="business-field-row">
                          <label>Narxi (so‘m)
                            <input min="0" max="99999999999999999999" step="1" type="number" required value={line.unitPrice}
                              onChange={(event) => updateLine(index, { unitPrice: event.target.value })} />
                          </label>
                          <label>Chegirma (so‘m)
                            <input min="0" max="99999999999999999999" step="1" type="number" value={line.discount}
                              onChange={(event) => updateLine(index, { discount: event.target.value })} />
                          </label>
                        </div>
                        <div className="business-field-row">
                          <label>Bevosita mehnat xarajati (so‘m)
                            <input min="0" max="99999999999999999999" step="1" type="number" value={line.directLaborCost}
                              onChange={(event) => updateLine(index, { directLaborCost: event.target.value })} />
                          </label>
                          <label>Boshqa bevosita xarajat (so‘m)
                            <input min="0" max="99999999999999999999" step="1" type="number" value={line.otherDirectCost}
                              onChange={(event) => updateLine(index, { otherDirectCost: event.target.value })} />
                          </label>
                        </div>
                        {lines.length > 1 && (
                          <button className="business-text-button" type="button"
                            onClick={() => setLines((current) => current.filter((_, lineIndex) => lineIndex !== index))}>
                            Xizmatni olib tashlash
                          </button>
                        )}
                      </fieldset>
                    ))}
                    {lines.length < 30 && (
                      <button className="business-text-button" type="button" onClick={() => setLines((current) => [...current, emptyLine()])}>
                        + Yana xizmat qo‘shish
                      </button>
                    )}
                    <label>Izoh (ixtiyoriy)
                      <textarea name="notes" maxLength={5000} rows={3} />
                    </label>
                    <button className="button" disabled={saving} type="submit">
                      {saving ? "Saqlanmoqda…" : "Buyurtmani saqlash"}
                    </button>
                  </form>
                )}
              </section>

              <section className="business-panel business-order-list">
                <div className="business-panel-heading">
                  <div><span className="eyebrow">SO‘NGGI ISHLAR</span><h2>Buyurtmalar</h2></div>
                  <span className="business-count">{orders.length}</span>
                </div>
                {!orders.length ? <p className="business-empty">Hozircha buyurtmalar yo‘q.</p> : (
                  <div className="business-table-wrap">
                    <table className="business-table">
                      <thead><tr><th>Buyurtma</th><th>Mijoz</th><th>Jami</th><th>Holati</th></tr></thead>
                      <tbody>
                        {orders.map((order) => (
                          <tr key={order.id}>
                            <td><strong>{order.order_no}</strong><small>{new Intl.DateTimeFormat("uz-UZ", { dateStyle: "medium" }).format(new Date(order.order_date))}</small></td>
                            <td>{order.customer_name}<small>{order.customer_phone}</small></td>
                            <td>{money(order.net_total_uzs)}</td>
                            <td>
                              <span className={`business-status status-${order.status}`}>{statusNames[order.status]}</span>
                              {eligibleNextStatuses(order.status).length > 0 && (
                                <select aria-label={`${order.order_no} holatini o‘zgartirish`}
                                  className="business-status-select" defaultValue=""
                                  onChange={(event) => {
                                    if (event.target.value) void changeStatus(order, event.target.value as Order["status"]);
                                    event.target.value = "";
                                  }}>
                                  <option value="" disabled>O‘zgartirish</option>
                                  {eligibleNextStatuses(order.status).map((nextStatus) => (
                                    <option key={nextStatus} value={nextStatus}>{statusNames[nextStatus]}</option>
                                  ))}
                                </select>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            </div>
          )}

          {section === "customers" && (
            <div className="business-panel-grid">
              <section className="business-panel">
                <div className="business-panel-heading"><div><span className="eyebrow">MIJOZLAR BAZASI</span><h2>Mijoz qo‘shish</h2></div></div>
                <form className="business-form" onSubmit={createCustomer}>
                  <label>Ism-familiya<input name="name" maxLength={160} required /></label>
                  <label>Telefon raqami<input name="phone" type="tel" maxLength={40} required /></label>
                  <label>Manzil (ixtiyoriy)<input name="address" maxLength={1000} /></label>
                  <label>Izoh (ixtiyoriy)<textarea name="notes" maxLength={5000} rows={3} /></label>
                  <button className="button" disabled={saving} type="submit">{saving ? "Saqlanmoqda…" : "Mijozni saqlash"}</button>
                </form>
              </section>
              <section className="business-panel">
                <div className="business-panel-heading"><div><span className="eyebrow">RO‘YXAT</span><h2>Mijozlar</h2></div><span className="business-count">{customers.length}</span></div>
                {!customers.length ? <p className="business-empty">Hozircha mijoz qo‘shilmagan.</p> : (
                  <ul className="business-people-list">
                    {customers.map((customer) => (
                      <li key={customer.id}>
                        {editingCustomerId === customer.id ? (
                          <form className="business-form" onSubmit={(event) => void updateCustomer(event, customer)}>
                            <label>Ism-familiya<input name="name" defaultValue={customer.name} maxLength={160} required /></label>
                            <label>Telefon raqami<input name="phone" type="tel" defaultValue={customer.phone} maxLength={40} required /></label>
                            <label>Manzil<input name="address" defaultValue={customer.address ?? ""} maxLength={1000} /></label>
                            <label>Izoh<textarea name="notes" defaultValue={customer.notes ?? ""} maxLength={5000} rows={2} /></label>
                            <div className="business-field-row">
                              <button className="button button-small" disabled={saving} type="submit">{saving ? "Saqlanmoqda…" : "Saqlash"}</button>
                              <button className="button button-outline button-small" type="button" onClick={() => setEditingCustomerId(null)}>Bekor qilish</button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <strong>{customer.name}</strong>
                            <a href={`tel:${customer.phone}`}>{customer.phone}</a>
                            {customer.address && <small>{customer.address}</small>}
                            <button className="business-text-button" type="button" onClick={() => setEditingCustomerId(customer.id)}>Tahrirlash</button>
                          </>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>
          )}

          {section === "services" && (
            <section className="business-panel">
              <div className="business-panel-heading"><div><span className="eyebrow">SAYT XIZMATLARI</span><h2>Buyurtma xizmatlari</h2></div><span className="business-count">{services.length}</span></div>
              <p className="business-empty">Buyurtmada faqat Strapi admin panelida yaratilgan va nashr qilingan xizmatlar ishlatiladi. Yangi xizmat qo‘shish yoki xizmat nomini o‘zgartirish sayt narxnomasiga ham ta’sir qiladi.</p>
              <a className="business-text-button business-service-admin-link"
                href={`${process.env.NEXT_PUBLIC_STRAPI_URL ?? "http://localhost:1337"}/admin/content-manager/collection-types/api::service.service`}
                rel="noreferrer" target="_blank">
                Strapi adminida xizmatlarni boshqarish ↗
              </a>
              {!services.length ? <p className="business-empty">Nashr qilingan xizmat topilmadi. Strapi admin panelida xizmat yarating.</p> : (
                <ul className="business-service-list">
                  {services.map((service) => <li key={service.id}><strong>{service.name}</strong>{service.description && <span>{service.description}</span>}</li>)}
                </ul>
              )}
            </section>
          )}
        </>
      )}
    </section>
  );
}
