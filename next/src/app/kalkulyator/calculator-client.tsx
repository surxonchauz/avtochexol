"use client";

import Link from "next/link";
import { useState } from "react";
import { formatPrice, Vehicle } from "@/lib/strapi";

type ServiceLine = {
  id: number;
  name: string;
  listAmount: number | null;
  amount: string;
  selected: boolean;
};

type ExtraLine = {
  id: number;
  name: string;
  amount: string;
};

function vehicleKey(vehicle: Vehicle) {
  return vehicle.documentId ?? String(vehicle.id ?? vehicle.name);
}

function vehicleGroup(vehicle: Vehicle) {
  return vehicle.vehicleType?.name?.trim() || "Boshqa avtomobillar";
}

function initialServices(vehicle?: Vehicle): ServiceLine[] {
  return (vehicle?.prices ?? [])
    .filter((price) => price.service)
    .map((price, index) => {
      const parsed = Number(price.amount);
      const amount =
        price.amount !== null &&
        price.amount !== undefined &&
        price.amount !== "" &&
        Number.isFinite(parsed) &&
        parsed >= 0
          ? parsed
          : null;
      return {
        id: index,
        name: price.service?.name?.trim() || "Xizmat",
        listAmount: amount,
        amount: amount === null ? "0" : String(amount),
        selected: false,
      };
    });
}

function amountValue(value: string) {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? amount : 0;
}

function makeDefaultExtras(): ExtraLine[] {
  return [
    { id: 1, name: "Rulga chexol tikish", amount: "0" },
    { id: 2, name: "Kley bilan yopishtirish", amount: "0" },
    { id: 3, name: "Boshqa xarajat", amount: "0" },
  ];
}

export default function CalculatorClient({
  vehicles,
  generatedAt,
}: {
  vehicles: Vehicle[];
  generatedAt: string;
}) {
  const catalogVehicles = vehicles.filter(
    (vehicle) => !vehicle.name.trim().toLocaleLowerCase("uz-UZ").startsWith("demo —"),
  );
  const groups = Array.from(new Set(catalogVehicles.map(vehicleGroup)));
  const [selectedGroup, setSelectedGroup] = useState(groups[0] ?? "");
  const groupedVehicles = catalogVehicles.filter(
    (vehicle) => vehicleGroup(vehicle) === selectedGroup,
  );
  const [selectedVehicleKey, setSelectedVehicleKey] = useState(
    groupedVehicles[0] ? vehicleKey(groupedVehicles[0]) : "",
  );
  const selectedVehicle =
    groupedVehicles.find((vehicle) => vehicleKey(vehicle) === selectedVehicleKey) ??
    groupedVehicles[0];
  const [serviceLines, setServiceLines] = useState<ServiceLine[]>(() =>
    initialServices(selectedVehicle),
  );
  const [extraLines, setExtraLines] = useState<ExtraLine[]>(makeDefaultExtras);
  const [nextExtraId, setNextExtraId] = useState(4);
  const catalogTotal = serviceLines.reduce(
    (total, line) =>
      total + (line.selected ? amountValue(line.amount) : 0),
    0,
  );
  const extrasTotal = extraLines.reduce(
    (total, line) => total + amountValue(line.amount),
    0,
  );
  const total = catalogTotal + extrasTotal;
  function changeVehicleGroup(group: string) {
    const nextVehicles = catalogVehicles.filter((vehicle) => vehicleGroup(vehicle) === group);
    setSelectedGroup(group);
    setSelectedVehicleKey(nextVehicles[0] ? vehicleKey(nextVehicles[0]) : "");
    setServiceLines(initialServices(nextVehicles[0]));
  }

  function changeVehicle(key: string) {
    const vehicle = groupedVehicles.find((item) => vehicleKey(item) === key);
    setSelectedVehicleKey(key);
    setServiceLines(initialServices(vehicle));
  }

  function updateService(id: number, patch: Partial<ServiceLine>) {
    setServiceLines((lines) =>
      lines.map((line) => (line.id === id ? { ...line, ...patch } : line)),
    );
  }

  function updateExtra(id: number, patch: Partial<ExtraLine>) {
    setExtraLines((lines) =>
      lines.map((line) => (line.id === id ? { ...line, ...patch } : line)),
    );
  }

  function resetCalculation() {
    setServiceLines(initialServices(selectedVehicle));
    setExtraLines(makeDefaultExtras());
    setNextExtraId(4);
  }

  return (
    <main className="pricing-document-page calculator-page">
      <header className="pricing-document-topbar calculator-topbar">
        <Link className="article-back" href="/#narx">← Bosh sahifa</Link>
        <button className="button calculator-print-button" type="button" onClick={() => window.print()}>
          Chop etish
        </button>
      </header>

      <div className="calculator-document">
        <header className="pricing-document-heading">
          <span className="eyebrow">AVTOCHEXOL.UZ · MIJOZ HISOBI</span>
          <h1>Narx hisob-kitobi</h1>
          <p>Kerakli xizmatlarni belgilang va kelishilgan narxlarni kiriting.</p>
          <div className="calculator-car-selectors">
            <label className="calculator-field">
              <span>Avtomobil turi</span>
              <select
                value={selectedGroup}
                onChange={(event) => changeVehicleGroup(event.target.value)}
                disabled={!groups.length}
              >
                {groups.map((group) => <option key={group} value={group}>{group}</option>)}
              </select>
            </label>
            <label className="calculator-field">
              <span>Avtomobil</span>
              <select
                value={selectedVehicle ? vehicleKey(selectedVehicle) : ""}
                onChange={(event) => changeVehicle(event.target.value)}
                disabled={!groupedVehicles.length}
              >
                {groupedVehicles.map((vehicle) => (
                  <option key={vehicleKey(vehicle)} value={vehicleKey(vehicle)}>
                    {vehicle.name}
                  </option>
                ))}
              </select>
            </label>
            <span className="calculator-date">Sana: {generatedAt}</span>
          </div>
          <div className="calculator-print-heading">
            <strong>{selectedVehicle ? `${vehicleGroup(selectedVehicle)} · ${selectedVehicle.name}` : ""}</strong>
            <span>{generatedAt}</span>
          </div>
        </header>

        {!catalogVehicles.length ? (
          <p className="empty-state">
            Avtomobillar va narxlarni yuklab bo‘lmadi. Strapi API hamda Public `find`
            ruxsatlarini tekshiring.
          </p>
        ) : (
          <>
            <section className="calculator-section">
              <div className="calculator-section-heading">
                <div>
                  <h2>Narxnoma xizmatlari</h2>
                  <p>Narxni o‘zgartiring va hisobga qo‘shiladigan xizmatlarni belgilang.</p>
                </div>
                <span className="calculator-selection-hint">Belgilanmagan xizmat jami hisobiga kirmaydi.</span>
              </div>
              {serviceLines.length ? (
                <div className="calculator-lines">
                  {serviceLines.map((line) => (
                    <article
                      className={`calculator-line${line.selected ? " calculator-line-selected" : ""}`}
                      key={line.id}
                    >
                      <label className="calculator-service-check">
                        <input
                          type="checkbox"
                          checked={line.selected}
                          onChange={(event) =>
                            updateService(line.id, { selected: event.target.checked })
                          }
                        />
                        <strong>{line.name}</strong>
                      </label>
                      <span className="calculator-original-price">
                        Narxnoma: {line.listAmount === null ? "Kelishiladi" : formatPrice(line.listAmount)}
                      </span>
                      <label className="calculator-field calculator-price-input">
                        <span>Kelishilgan narx · so‘m</span>
                        <input
                          type="number"
                          min="0"
                          step="1000"
                          inputMode="numeric"
                          value={line.amount}
                          onChange={(event) =>
                            updateService(line.id, {
                              amount: event.target.value,
                              selected: true,
                            })
                          }
                        />
                      </label>
                    </article>
                  ))}
                </div>
              ) : (
                <p className="calculator-empty">Bu avtomobil uchun narxnoma xizmatlari kiritilmagan.</p>
              )}
            </section>

            <section className="calculator-section">
              <div className="calculator-section-heading">
                <div>
                  <h2>Qo‘shimcha xizmatlar va xarajatlar</h2>
                  <p>Kerakli narxlarni 0 o‘rniga kiriting.</p>
                </div>
                <button
                  className="calculator-add-line"
                  type="button"
                  onClick={() => {
                    setExtraLines((lines) => [
                      ...lines,
                      { id: nextExtraId, name: "Boshqa xarajat", amount: "0" },
                    ]);
                    setNextExtraId((id) => id + 1);
                  }}
                >
                  + Qator qo‘shish
                </button>
              </div>
              <div className="calculator-lines">
                {extraLines.map((line) => (
                  <article
                    className={`calculator-line calculator-extra-line${amountValue(line.amount) === 0 ? " calculator-line-zero" : ""}`}
                    key={line.id}
                  >
                    <label className="calculator-field calculator-extra-name">
                      <span>Xizmat / xarajat</span>
                      <input
                        type="text"
                        value={line.name}
                        onChange={(event) => updateExtra(line.id, { name: event.target.value })}
                      />
                    </label>
                    <label className="calculator-field calculator-price-input">
                      <span>Narxi · so‘m</span>
                      <input
                        type="number"
                        min="0"
                        step="1000"
                        inputMode="numeric"
                        value={line.amount}
                        onChange={(event) => updateExtra(line.id, { amount: event.target.value })}
                      />
                    </label>
                    <button
                      className="calculator-remove"
                      type="button"
                      onClick={() => setExtraLines((lines) => lines.filter((item) => item.id !== line.id))}
                      aria-label={`${line.name} qatorini olib tashlash`}
                    >
                      ×
                    </button>
                  </article>
                ))}
              </div>
            </section>

            <aside className="calculator-summary" aria-live="polite">
              <h2>Hisob-kitob</h2>
              <div>
                <span>Tanlangan xizmatlar ({serviceLines.filter((line) => line.selected).length})</span>
                <strong>{formatPrice(catalogTotal)}</strong>
              </div>
              <div>
                <span>Qo‘shimcha xizmatlar va xarajatlar</span>
                <strong>{formatPrice(extrasTotal)}</strong>
              </div>
              <div className="calculator-grand-total">
                <span>Jami</span>
                <strong>{formatPrice(total)}</strong>
              </div>
              <div className="calculator-summary-actions">
                <button className="button" type="button" onClick={() => window.print()}>
                  Chop etish
                </button>
                <button className="calculator-reset" type="button" onClick={resetCalculation}>
                  Tozalash
                </button>
              </div>
            </aside>
          </>
        )}
      </div>
    </main>
  );
}
