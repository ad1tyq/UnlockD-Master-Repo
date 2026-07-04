// import Transactions from "./components/transactions/Transactions";

// function App() {
//   return <Transactions />;
// }

// export default App;
import { useState } from "react";
import Transactions from "./components/transactions/Transactions";
import Budgets from "./components/Budgets/Budgets";
import Splits from "./components/Splits/Splits";
import TxManagement from "./components/TxManagement/TxManagement";
import Analytics from "./components/Analytics/Analytics";
import Goals from "./components/Goals/Goals";

type Tab = "transactions" | "budgets" | "splits" | "TRANSACTION MANAGEMENT" | "analytics" | "goals";

export default function App() {
  const [tab, setTab] = useState<Tab>("transactions");

  return (
    <div>
      <nav
        style={{
          position: "sticky",
          top: 0,
          zIndex: 10,
          display: "flex",
          gap: 8,
          padding: "10px 16px",
          background: "#0d1526",
          borderBottom: "1px solid #2a3a5c",
        }}
      >
        {(["transactions", "budgets", "splits","TRANSACTION MANAGEMENT", "analytics" , "goals"] as Tab[]).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            style={{
              background: tab === t ? "#c6a15b" : "transparent",
              color: tab === t ? "#241a08" : "#f6f1e4",
              border: "1px solid #2a3a5c",
              borderRadius: 8,
              padding: "8px 14px",
              fontFamily: "Inter, sans-serif",
              fontWeight: 600,
              fontSize: 13,
              cursor: "pointer",
              textTransform: "capitalize",
            }}
          >
            {t}
          </button>
        ))}
      </nav>

      {tab === "transactions" && <Transactions />}
      {tab === "budgets" && <Budgets />}
      {tab === "splits" && <Splits />}
      {tab === "TRANSACTION MANAGEMENT" && <TxManagement />}
      {tab === "analytics" && <Analytics />}
      {tab === "goals" && <Goals />}
    </div>
  );
}