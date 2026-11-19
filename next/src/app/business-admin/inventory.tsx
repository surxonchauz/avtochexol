"use client";

import { FormEvent, useCallback, useEffect, useRef, useState } from "react";

type DecimalValue = string | number;

type Material = {
  id: string;
  sku: string | null;
  name: string;
  unit: string;
  quantity_on_hand: DecimalValue;
  weighted_average_unit_cost_uzs: DecimalValue;
  minimum_quantity: DecimalValue;
  category_id: string | null;
  category_name: string | null;
};

type Category = { id: string; name: string };
type Supplier = { id: string; name: string; phone: string | null };
type Purchase = {
  id: string;
  purchase_no: string;
  purchase_date: string;
  total_uzs: string;
  supplier_name: string;
};
type Order = {
  id: string;
  order_no: string;
  status: string;
  customer_name: string;
};
type OrderLine = { id: string; service_name_snapshot: string; quantity: string; unit: string };
type ConsumedMaterial = {
  id: string;
  order_item_id: string;
  material_name: string;
  quantity: DecimalValue;
  unit: string;
  total_cost_uzs: string;
};
type OrderMaterialDetails = {
  order: Order;
  items: OrderLine[];
  consumed: ConsumedMaterial[];
};
type PurchaseLine = { materialId: string; quantity: string; unitCost: string };

const blankPurchaseLine = (): PurchaseLine => ({ materialId: "", quantity: "", unitCost: "" });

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

function decimalText(value: DecimalValue, fractionDigits: number) {
  if (typeof value === "number") {
    if (
      !Number.isFinite(value) ||
      Math.abs(value) > Number.MAX_SAFE_INTEGER ||
      (fractionDigits === 0 && !Number.isSafeInteger(value)) ||
      Number(value.toFixed(fractionDigits)) !== value
    ) {
      throw new Error("Serverdan kelgan son noto‘g‘ri yoki xavfsiz chegaradan katta.");
    }
    return value.toFixed(fractionDigits);
  }
  if (!/^\d+(?:\.\d+)?$/.test(value)) {
    throw new Error("Serverdan kelgan son formati noto‘g‘ri.");
  }
  const [whole, fraction = ""] = value.split(".");
  if (fraction.length > fractionDigits) {
    throw new Error("Serverdan kelgan sonning kasr xonalari kutilganidan ko‘p.");
  }
  return fractionDigits ? `${whole}.${fraction.padEnd(fractionDigits, "0")}` : whole;
}

function money(value: DecimalValue) {
  const whole = decimalText(value, 0);
  return `${new Intl.NumberFormat("uz-UZ").format(BigInt(whole))} so‘m`;
}

function quantity(value: DecimalValue) {
  const [whole, fraction = ""] = decimalText(value, 3).split(".");
  const formattedWhole = new Intl.NumberFormat("uz-UZ").format(BigInt(whole));
  const visibleFraction = fraction.padEnd(3, "0").replace(/0+$/, "");
  const separator = new Intl.NumberFormat("uz-UZ")
    .formatToParts(1.1)
    .find((part) => part.type === "decimal")?.value ?? ",";
  return visibleFraction ? `${formattedWhole}${separator}${visibleFraction}` : formattedWhole;
}

function quantityMilli(value: DecimalValue) {
  const [whole, fraction = ""] = decimalText(value, 3).split(".");
  return BigInt(whole) * BigInt(1000) + BigInt(fraction.padEnd(3, "0"));
}

function roundedUnitCost(value: DecimalValue) {
  const [whole, fraction = ""] = decimalText(value, 8).split(".");
  return (BigInt(whole) + (Number(fraction[0] ?? "0") >= 5 ? BigInt(1) : BigInt(0))).toString();
}

export default function BusinessInventory() {
  const [section, setSection] = useState<"materials" | "purchases" | "consumption" | "suppliers">("materials");
  const [materials, setMaterials] = useState<Material[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [purchases, setPurchases] = useState<Purchase[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderDetails, setOrderDetails] = useState<OrderMaterialDetails | null>(null);
  const [orderId, setOrderId] = useState("");
  const [consumeLines, setConsumeLines] = useState([{ orderItemId: "", materialId: "", quantity: "" }]);
  const [purchaseLines, setPurchaseLines] = useState<PurchaseLine[]>([blankPurchaseLine()]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const pendingIdempotency = useRef<Record<string, { key: string; body: string }>>({});

  const loadData = useCallback(async () => {
    setError("");
    try {
      const [materialResult, categoryResult, supplierResult, purchaseResult, orderResult] = await Promise.all([
        api<{ data: Material[] }>("/api/business-admin/materials"),
        api<{ data: Category[] }>("/api/business-admin/material-categories"),
        api<{ data: Supplier[] }>("/api/business-admin/suppliers"),
        api<{ data: Purchase[] }>("/api/business-admin/purchases"),
        api<{ data: Order[] }>("/api/business-admin/orders"),
      ]);
      setMaterials(materialResult.data);
      setCategories(categoryResult.data);
      setSuppliers(supplierResult.data);
      setPurchases(purchaseResult.data);
      setOrders(orderResult.data.filter((order) => !["cancelled", "delivered"].includes(order.status)));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Ombor ma’lumotlarini yuklab bo‘lmadi.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void Promise.resolve().then(loadData);
  }, [loadData]);

  useEffect(() => {
    if (!orderId) return;
    let active = true;
    void api<{ data: OrderMaterialDetails }>(`/api/business-admin/orders/${orderId}/materials`)
      .then((result) => { if (active) setOrderDetails(result.data); })
      .catch((loadError: unknown) => {
        if (active) setError(loadError instanceof Error ? loadError.message : "Buyurtma tafsilotlarini yuklab bo‘lmadi.");
      });
    return () => { active = false; };
  }, [orderId]);

  async function submit(
    event: FormEvent<HTMLFormElement>,
    url: string,
    successText: string,
    makeBody: (form: FormData) => unknown,
    useIdempotency = false,
  ) {
    event.preventDefault();
    const formElement = event.currentTarget;
    setSaving(true);
    setError("");
    setNotice("");
    const requestBody = JSON.stringify(makeBody(new FormData(formElement)));
    let idempotencyKey: string | undefined;
    if (useIdempotency) {
      const current = pendingIdempotency.current[url];
      if (current?.body !== requestBody) {
        pendingIdempotency.current[url] = { key: crypto.randomUUID(), body: requestBody };
      }
      idempotencyKey = pendingIdempotency.current[url].key;
    }
    try {
      await api(url, {
        method: "POST",
        headers: idempotencyKey ? { "Idempotency-Key": idempotencyKey } : undefined,
        body: requestBody,
      });
      if (useIdempotency) delete pendingIdempotency.current[url];
      formElement.reset();
      setNotice(successText);
      await loadData();
      return true;
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Ma’lumotni saqlab bo‘lmadi.");
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function createMaterial(event: FormEvent<HTMLFormElement>) {
    await submit(event, "/api/business-admin/materials", "Material qo‘shildi.", (form) => ({
      name: form.get("name"),
      sku: form.get("sku"),
      categoryId: form.get("categoryId"),
      unit: form.get("unit"),
      minimumQuantity: form.get("minimumQuantity") || "0",
      notes: form.get("notes"),
    }));
  }

  async function createCategory(event: FormEvent<HTMLFormElement>) {
    await submit(event, "/api/business-admin/material-categories", "Kategoriya qo‘shildi.", (form) => ({
      name: form.get("name"),
    }));
  }

  async function createSupplier(event: FormEvent<HTMLFormElement>) {
    await submit(event, "/api/business-admin/suppliers", "Yetkazib beruvchi qo‘shildi.", (form) => ({
      name: form.get("name"),
      phone: form.get("phone"),
      contactDetails: form.get("contactDetails"),
      notes: form.get("notes"),
    }));
  }

  async function receivePurchase(event: FormEvent<HTMLFormElement>) {
    const succeeded = await submit(event, "/api/business-admin/purchases", "Xarid omborga kirim qilindi.", (form) => ({
      supplierId: form.get("supplierId"),
      purchaseDate: form.get("purchaseDate"),
      dueDate: form.get("dueDate"),
      landedCost: form.get("landedCost") || "0",
      notes: form.get("notes"),
      items: purchaseLines,
    }), true);
    if (succeeded) setPurchaseLines([blankPurchaseLine()]);
  }

  async function adjustStock(event: FormEvent<HTMLFormElement>) {
    await submit(event, "/api/business-admin/inventory/adjustments", "Ombor qoldig‘i tuzatildi.", (form) => ({
      materialId: form.get("materialId"),
      direction: form.get("direction"),
      quantity: form.get("quantity"),
      unitCost: form.get("unitCost"),
      occurredAt: form.get("occurredAt"),
      reason: form.get("reason"),
    }), true);
    await loadData();
  }

  async function consumeMaterials(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!orderId) return;
    setSaving(true);
    setError("");
    setNotice("");
    try {
      await api(`/api/business-admin/orders/${orderId}/materials`, {
        method: "POST",
        headers: { "Idempotency-Key": getPendingKey("consume-order-materials", JSON.stringify({ orderId, items: consumeLines })) },
        body: JSON.stringify({ items: consumeLines }),
      });
      delete pendingIdempotency.current["consume-order-materials"];
      setConsumeLines([{ orderItemId: "", materialId: "", quantity: "" }]);
      setNotice("Materiallar buyurtmaga sarf sifatida yozildi.");
      const refreshed = await api<{ data: OrderMaterialDetails }>(`/api/business-admin/orders/${orderId}/materials`);
      setOrderDetails(refreshed.data);
      await loadData();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Material sarfini saqlab bo‘lmadi.");
    } finally {
      setSaving(false);
    }
  }

  function getPendingKey(scope: string, body: string) {
    const current = pendingIdempotency.current[scope];
    if (current?.body === body) return current.key;
    const key = crypto.randomUUID();
    pendingIdempotency.current[scope] = { key, body };
    return key;
  }

  async function submitPurchase(event: FormEvent<HTMLFormElement>) {
    await receivePurchase(event);
  }

  async function submitConsumption(event: FormEvent<HTMLFormElement>) {
    await consumeMaterials(event);
  }

  async function deleteDemo(url: string, label: string) {
    if (!window.confirm(`${label} demo yozuvini o‘chirmoqchimisiz? Faqat tarixiy harakati bo‘lmagan yozuv o‘chiriladi.`)) return;
    setError("");
    setNotice("");
    try {
      await api(url, { method: "DELETE" });
      setNotice(`${label} demo yozuvi o‘chirildi.`);
      await loadData();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Demo yozuvini o‘chirib bo‘lmadi.");
    }
  }

  return (
    <section className="business-inventory">
      <nav className="business-tabs" aria-label="Ombor bo‘limlari">
        {([
          ["materials", "Materiallar"],
          ["purchases", "Xaridlar"],
          ["consumption", "Buyurtmaga sarf"],
          ["suppliers", "Yetkazib beruvchilar"],
        ] as const).map(([key, label]) => (
          <button className={section === key ? "business-tab is-active" : "business-tab"}
            key={key} type="button" onClick={() => { setSection(key); setError(""); setNotice(""); }}>
            {label}
          </button>
        ))}
      </nav>
      {error && <p className="business-message is-error" role="alert">{error}</p>}
      {notice && <p className="business-message is-success" role="status">{notice}</p>}
      {loading ? <p className="business-empty">Ombor ma’lumotlari yuklanmoqda…</p> : (
        <>
          {section === "materials" && (
            <div className="business-panel-grid">
              <div className="business-inventory-forms">
                <section className="business-panel">
                  <div className="business-panel-heading"><div><span className="eyebrow">OMBOR RO‘YXATI</span><h2>Material qo‘shish</h2></div></div>
                  <form className="business-form" onSubmit={createMaterial}>
                    <label>Nomi<input name="name" maxLength={160} required /></label>
                    <label>Material kodi (ixtiyoriy)<input name="sku" maxLength={64} /></label>
                    <label>Kategoriya
                      <select name="categoryId" defaultValue="">
                        <option value="">Kategoriyasiz</option>
                        {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                      </select>
                    </label>
                    <label>O‘lchov birligi<input name="unit" placeholder="metr, dona, kg…" maxLength={32} required /></label>
                    <label>Kam qoldiq chegarasi<input name="minimumQuantity" type="number" min="0" step="0.001" defaultValue="0" required /></label>
                    <label>Izoh<textarea name="notes" rows={2} maxLength={2000} /></label>
                    <p className="business-help">Yangi material 0 qoldiq bilan ochiladi. Haqiqiy qoldiqni “Xaridlar” yoki “Qoldiqni tuzatish” bo‘limida kiriting.</p>
                    <button className="button" disabled={saving} type="submit">{saving ? "Saqlanmoqda…" : "Materialni saqlash"}</button>
                  </form>
                </section>
                <section className="business-panel">
                  <div className="business-panel-heading"><div><span className="eyebrow">GURUH</span><h2>Kategoriya qo‘shish</h2></div></div>
                  <form className="business-form business-inline-form" onSubmit={createCategory}>
                    <label>Kategoriya nomi<input name="name" maxLength={120} required /></label>
                    <button className="button button-small" disabled={saving} type="submit">Qo‘shish</button>
                  </form>
                  <p className="business-help">Demo kategoriyani ishlatib ko‘rishingiz mumkin. Demo materiallar hozircha omborga kirim qilinmagan.</p>
                  {categories.filter((category) => category.name.startsWith("Demo — ")).map((category) => (
                    <div className="business-demo-row" key={category.id}>
                      <span>{category.name}</span>
                      <button className="business-text-button" type="button" onClick={() => void deleteDemo(`/api/business-admin/material-categories/${category.id}`, "Kategoriya")}>O‘chirish</button>
                    </div>
                  ))}
                </section>
                <section className="business-panel">
                  <div className="business-panel-heading"><div><span className="eyebrow">HISOB TUZATISH</span><h2>Qoldiqni tuzatish</h2></div></div>
                  <form className="business-form" onSubmit={adjustStock}>
                    <label>Material
                      <select name="materialId" required defaultValue=""><option value="" disabled>Tanlang</option>
                        {materials.map((material) => <option key={material.id} value={material.id}>{material.name}</option>)}
                      </select>
                    </label>
                    <label>Amal
                      <select name="direction" defaultValue="in"><option value="in">Kirim (boshlang‘ich qoldiq)</option><option value="out">Chiqim (hisobdan chiqarish)</option></select>
                    </label>
                    <div className="business-field-row">
                      <label>Miqdor<input name="quantity" type="number" min="0.001" step="0.001" required /></label>
                      <label>Kirim tannarxi (so‘m/birlik)<input name="unitCost" type="number" min="0" step="1" defaultValue="0" /></label>
                    </div>
                    <label>Sana<input name="occurredAt" type="datetime-local" /></label>
                    <label>Sababi<input name="reason" maxLength={500} required /></label>
                    <button className="button button-outline" disabled={saving} type="submit">Qoldiqni tuzatish</button>
                  </form>
                </section>
              </div>
              <section className="business-panel business-order-list">
                <div className="business-panel-heading"><div><span className="eyebrow">JORIY QOLDIQ</span><h2>Materiallar</h2></div><span className="business-count">{materials.length}</span></div>
                {!materials.length ? <p className="business-empty">Materiallar hali kiritilmagan.</p> : (
                  <div className="business-table-wrap"><table className="business-table">
                    <thead><tr><th>Material</th><th>Qoldiq</th><th>O‘rtacha tannarx</th></tr></thead>
                    <tbody>{materials.map((material) => (
                      <tr key={material.id}>
                        <td><strong>{material.name}</strong><small>{material.sku || material.category_name || "Kategoriya yo‘q"}</small>
                          {material.name.startsWith("Demo — ") && <button className="business-text-button" type="button" onClick={() => void deleteDemo(`/api/business-admin/materials/${material.id}`, "Material")}>Demo materialni o‘chirish</button>}
                        </td>
                        <td><strong>{quantity(material.quantity_on_hand)} {material.unit}</strong>
                          {quantityMilli(material.minimum_quantity) > BigInt(0) && quantityMilli(material.quantity_on_hand) <= quantityMilli(material.minimum_quantity) && <small className="business-low-stock">Kam qoldiq</small>}
                        </td>
                        <td>{money(roundedUnitCost(material.weighted_average_unit_cost_uzs))}<small>1 {material.unit} uchun</small></td>
                      </tr>
                    ))}</tbody>
                  </table></div>
                )}
              </section>
            </div>
          )}

          {section === "purchases" && (
            <div className="business-panel-grid">
              <section className="business-panel">
                <div className="business-panel-heading"><div><span className="eyebrow">MATERIAL KIRIMI</span><h2>Xaridni omborga kiritish</h2></div></div>
                {!suppliers.length || !materials.length ? (
                  <p className="business-empty">Avval “Yetkazib beruvchilar” bo‘limida yetkazib beruvchi va “Materiallar” bo‘limida material yarating.</p>
                ) : (
                  <form className="business-form" onSubmit={submitPurchase}>
                    <label>Yetkazib beruvchi<select name="supplierId" required defaultValue=""><option value="" disabled>Tanlang</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label>
                    <div className="business-field-row">
                      <label>Xarid sanasi<input name="purchaseDate" type="datetime-local" /></label>
                      <label>To‘lov muddati<input name="dueDate" type="date" /></label>
                    </div>
                    {purchaseLines.map((line, index) => (
                      <fieldset className="business-order-line" key={index}><legend>{index + 1}-material</legend>
                        <label>Material<select required value={line.materialId} onChange={(event) => setPurchaseLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, materialId: event.target.value } : item))}>
                          <option value="" disabled>Tanlang</option>{materials.map((material) => <option key={material.id} value={material.id}>{material.name} ({material.unit})</option>)}
                        </select></label>
                        <div className="business-field-row">
                          <label>Miqdor<input type="number" min="0.001" step="0.001" required value={line.quantity} onChange={(event) => setPurchaseLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: event.target.value } : item))} /></label>
                          <label>Birlik narxi (so‘m)<input type="number" min="0" step="1" required value={line.unitCost} onChange={(event) => setPurchaseLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, unitCost: event.target.value } : item))} /></label>
                        </div>
                        {purchaseLines.length > 1 && <button className="business-text-button" type="button" onClick={() => setPurchaseLines((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Qatorni olib tashlash</button>}
                      </fieldset>
                    ))}
                    {purchaseLines.length < 50 && <button className="business-text-button" type="button" onClick={() => setPurchaseLines((current) => [...current, blankPurchaseLine()])}>+ Yana material qo‘shish</button>}
                    <label>Yetkazish xarajati (so‘m)<input name="landedCost" type="number" min="0" step="1" defaultValue="0" /></label>
                    <label>Izoh<textarea name="notes" rows={2} maxLength={3000} /></label>
                    <p className="business-help">Xarid tasdiqlangach material qoldig‘i va o‘rtacha tannarx avtomatik yangilanadi. Bu amal pul to‘langanini qayd etmaydi.</p>
                    <button className="button" disabled={saving} type="submit">{saving ? "Saqlanmoqda…" : "Xaridni omborga kirim qilish"}</button>
                  </form>
                )}
              </section>
              <section className="business-panel">
                <div className="business-panel-heading"><div><span className="eyebrow">TARIX</span><h2>Omborga kirimlar</h2></div><span className="business-count">{purchases.length}</span></div>
                {!purchases.length ? <p className="business-empty">Hozircha xarid kiritilmagan.</p> : (
                  <div className="business-table-wrap"><table className="business-table"><thead><tr><th>Raqam</th><th>Yetkazib beruvchi</th><th>Jami</th></tr></thead>
                    <tbody>{purchases.map((purchase) => <tr key={purchase.id}><td><strong>{purchase.purchase_no}</strong><small>{new Intl.DateTimeFormat("uz-UZ", { dateStyle: "medium" }).format(new Date(purchase.purchase_date))}</small></td><td>{purchase.supplier_name}</td><td>{money(purchase.total_uzs)}</td></tr>)}</tbody>
                  </table></div>
                )}
              </section>
            </div>
          )}

          {section === "consumption" && (
            <div className="business-panel-grid">
              <section className="business-panel">
                <div className="business-panel-heading"><div><span className="eyebrow">TANNARX HISOBI</span><h2>Buyurtmaga material sarfi</h2></div></div>
                {!orders.length || !materials.length ? <p className="business-empty">Material sarflash uchun ochiq buyurtma va omborda materiali bo‘lishi kerak.</p> : (
                  <form className="business-form" onSubmit={submitConsumption}>
                    <label>Buyurtma<select required value={orderId} onChange={(event) => { setOrderId(event.target.value); setOrderDetails(null); setConsumeLines([{ orderItemId: "", materialId: "", quantity: "" }]); }}>
                      <option value="">Tanlang</option>{orders.map((order) => <option key={order.id} value={order.id}>{order.order_no} · {order.customer_name}</option>)}
                    </select></label>
                    {consumeLines.map((line, index) => (
                      <fieldset className="business-order-line" key={index}><legend>{index + 1}-sarf</legend>
                        <label>Buyurtmadagi xizmat<select required value={line.orderItemId} onChange={(event) => setConsumeLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, orderItemId: event.target.value } : item))}>
                          <option value="">Tanlang</option>{orderDetails?.items.map((item) => <option key={item.id} value={item.id}>{item.service_name_snapshot} · {item.quantity} {item.unit}</option>)}
                        </select></label>
                        <label>Material<select required value={line.materialId} onChange={(event) => setConsumeLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, materialId: event.target.value } : item))}>
                          <option value="">Tanlang</option>{materials.map((material) => <option key={material.id} value={material.id}>{material.name} · qoldiq {quantity(material.quantity_on_hand)} {material.unit}</option>)}
                        </select></label>
                        <label>Sarflangan miqdor<input required type="number" min="0.001" step="0.001" value={line.quantity} onChange={(event) => setConsumeLines((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, quantity: event.target.value } : item))} /></label>
                        {consumeLines.length > 1 && <button className="business-text-button" type="button" onClick={() => setConsumeLines((current) => current.filter((_, itemIndex) => itemIndex !== index))}>Qatorni olib tashlash</button>}
                      </fieldset>
                    ))}
                    {consumeLines.length < 50 && <button className="business-text-button" type="button" onClick={() => setConsumeLines((current) => [...current, { orderItemId: "", materialId: "", quantity: "" }])}>+ Yana material sarfi qo‘shish</button>}
                    <p className="business-help">Sarflangan material ombor qoldig‘idan ayriladi va o‘sha paytdagi o‘rtacha tannarx buyurtmaga yoziladi.</p>
                    <button className="button" disabled={saving || !orderDetails} type="submit">{saving ? "Saqlanmoqda…" : "Material sarfini yozish"}</button>
                  </form>
                )}
              </section>
              <section className="business-panel">
                <div className="business-panel-heading"><div><span className="eyebrow">BUYURTMA TARIXI</span><h2>Sarflangan materiallar</h2></div></div>
                {!orderId || !orderDetails?.consumed.length ? <p className="business-empty">Material sarfi tafsilotlarini ko‘rish uchun buyurtmani tanlang.</p> : (
                  <div className="business-table-wrap"><table className="business-table"><thead><tr><th>Material</th><th>Miqdor</th><th>Tannarx</th></tr></thead><tbody>
                    {orderDetails.consumed.map((item) => <tr key={item.id}><td>{item.material_name}</td><td>{quantity(item.quantity)} {item.unit}</td><td>{money(item.total_cost_uzs)}</td></tr>)}
                  </tbody></table></div>
                )}
              </section>
            </div>
          )}

          {section === "suppliers" && (
            <div className="business-panel-grid">
              <section className="business-panel">
                <div className="business-panel-heading"><div><span className="eyebrow">HAMKORLAR</span><h2>Yetkazib beruvchi qo‘shish</h2></div></div>
                <form className="business-form" onSubmit={createSupplier}>
                  <label>Nomi<input name="name" maxLength={160} required /></label>
                  <label>Telefon<input name="phone" type="tel" maxLength={40} /></label>
                  <label>Aloqa ma’lumoti<input name="contactDetails" maxLength={1000} /></label>
                  <label>Izoh<textarea name="notes" rows={2} maxLength={2000} /></label>
                  <button className="button" disabled={saving} type="submit">{saving ? "Saqlanmoqda…" : "Yetkazib beruvchini saqlash"}</button>
                </form>
              </section>
              <section className="business-panel">
                <div className="business-panel-heading"><div><span className="eyebrow">RO‘YXAT</span><h2>Yetkazib beruvchilar</h2></div><span className="business-count">{suppliers.length}</span></div>
                {!suppliers.length ? <p className="business-empty">Hozircha yetkazib beruvchi qo‘shilmagan.</p> : <ul className="business-service-list">{suppliers.map((supplier) => <li key={supplier.id}><strong>{supplier.name}</strong>{supplier.phone && <span>{supplier.phone}</span>}</li>)}</ul>}
              </section>
            </div>
          )}
        </>
      )}
    </section>
  );
}
