"use client";

import { useState } from "react";
import BusinessInventory from "./inventory";
import BusinessOperations from "./operations";
import BusinessFinance from "./finance";

export default function BusinessModules() {
  const [section, setSection] = useState<"operations" | "inventory" | "finance">("operations");
  return (
    <>
      <nav className="business-main-tabs" aria-label="Boshqaruv modullari">
        <button className={section === "operations" ? "is-active" : ""}
          type="button" onClick={() => setSection("operations")}>
          Mijoz va buyurtmalar
        </button>
        <button className={section === "inventory" ? "is-active" : ""}
          type="button" onClick={() => setSection("inventory")}>
          Ombor va materiallar
        </button>
        <button className={section === "finance" ? "is-active" : ""}
          type="button" onClick={() => setSection("finance")}>
          Moliya
        </button>
      </nav>
      {section === "operations" ? <BusinessOperations /> : section === "inventory" ? <BusinessInventory /> : <BusinessFinance />}
    </>
  );
}
