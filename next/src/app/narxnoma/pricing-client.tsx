"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { formatPrice, Price, Vehicle } from "@/lib/strapi";

type Props = { vehicles: Vehicle[]; generatedAt: string };

type PriceRow = {
  key: string;
  name: string;
  note?: string;
  order: number;
  prices: Map<string, Price>;
};

function vehicleId(vehicle: Vehicle) {
  return vehicle.documentId ?? String(vehicle.id ?? vehicle.name);
}

function vehicleGroup(vehicle: Vehicle) {
  return vehicle.vehicleType?.name?.trim() || "Boshqa avtomobillar";
}

function priceLabel(price?: Price) {
  if (!price) return "—";
  if (price.priceType === "quote") return "Kelishiladi";
  if (price.priceType === "not-set") return "Aniqlanmoqda";
  const amount = formatPrice(price.amount);
  return price.priceType === "from" && amount !== "Kelishiladi"
    ? `dan ${amount}`
    : amount;
}

function getPriceRows(vehicles: Vehicle[]): PriceRow[] {
  const rows = new Map<string, PriceRow>();
  for (const vehicle of vehicles) {
    for (const price of vehicle.prices ?? []) {
      const name = price.service?.name?.trim() || "Xizmat";
      const key = price.service?.slug || name.toLocaleLowerCase();
      const row = rows.get(key) ?? {
        key,
        name,
        note: price.note,
        order: price.service?.sortOrder ?? Number.MAX_SAFE_INTEGER,
        prices: new Map(),
      };
      if (!row.note && price.note) row.note = price.note;
      row.prices.set(vehicleId(vehicle), price);
      rows.set(key, row);
    }
  }
  return [...rows.values()].sort(
    (first, second) =>
      first.order - second.order || first.name.localeCompare(second.name, "uz"),
  );
}

export default function PricingClient({ vehicles, generatedAt }: Props) {
  const groups = useMemo(() => {
    const grouped = new Map<string, Vehicle[]>();
    for (const vehicle of vehicles) {
      const name = vehicleGroup(vehicle);
      grouped.set(name, [...(grouped.get(name) ?? []), vehicle]);
    }
    return [...grouped.entries()];
  }, [vehicles]);
  const [selectedGroup, setSelectedGroup] = useState("all");

  const visibleGroups = selectedGroup === "all"
    ? groups
    : groups.filter(([name]) => name === selectedGroup);

  return (
    <main className="pricing-document-page">
      <header className="pricing-document-topbar">
        <Link className="article-back" href="/#narx">← Bosh sahifa</Link>
        <div className="pricing-actions">
          <label className="pricing-filter">
            <span>Avtomobil turi</span>
            <select
              value={selectedGroup}
              onChange={(event) => setSelectedGroup(event.target.value)}
              aria-label="Narxnoma uchun avtomobil turini tanlang"
            >
              <option value="all">Barcha avtomobillar</option>
              {groups.map(([name]) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <button className="button" type="button" onClick={() => window.print()}>
            PDF qilib saqlash
          </button>
        </div>
      </header>

      <div className="pricing-document">
        <header className="pricing-document-heading">
          <span className="eyebrow">AVTOCHEXOL.UZ · NARXNOMA</span>
          <h1>Avtomobil xizmatlari narxlari</h1>
          <p>Avtomobilingizni tanlang va kerakli xizmat narxlarini ko‘ring.</p>
          <div className="pricing-document-meta">
            <span>Narxnoma tuzilgan sana: <strong>{generatedAt}</strong></span>
            <span>Aloqa: <strong>+998 95 804-96-69</strong></span>
          </div>
        </header>

        {vehicles.length === 0 ? (
          <p className="empty-state">Narxnoma hozircha yuklanmadi. Keyinroq qayta urinib ko‘ring.</p>
        ) : visibleGroups.length === 0 ? (
          <p className="empty-state">Bu avtomobil turi uchun narxlar topilmadi.</p>
        ) : (
          <div className="pricing-groups">
            {visibleGroups.map(([groupName, groupVehicles]) => {
              const rows = getPriceRows(groupVehicles);
              return (
                <section className="pricing-group" key={groupName}>
                  <h2>{groupName}</h2>
                  {rows.length ? (
                    <div className="pricing-table-wrap">
                      <table className="pricing-matrix">
                        <thead>
                          <tr>
                            <th scope="col">Xizmat</th>
                            {groupVehicles.map((vehicle) => (
                              <th scope="col" key={vehicleId(vehicle)}>{vehicle.name}</th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {rows.map((row) => (
                            <tr key={row.key}>
                              <th scope="row">
                                {row.name}
                                {row.note && <small>{row.note}</small>}
                              </th>
                              {groupVehicles.map((vehicle) => (
                                <td key={vehicleId(vehicle)}>
                                  {priceLabel(row.prices.get(vehicleId(vehicle)))}
                                </td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <p className="empty-state">Bu turdagi avtomobillar uchun narxlar kiritilmagan.</p>
                  )}
                </section>
              );
            })}
          </div>
        )}

        <footer className="pricing-document-footer">
          <p>* Narx avtomobil holati, material turi va ish hajmiga qarab o‘zgarishi mumkin. Yakuniy narx buyurtma vaqtida kelishiladi.</p>
          <strong>AvtoChexol.uz · +998 95 804-96-69</strong>
        </footer>
      </div>
    </main>
  );
}
