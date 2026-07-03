import "./App.css";
import BalanceCard from "./components/BalanceCard.tsx";
import TransactionForm from "./components/TransactionForm.tsx";
import TransactionHistory from "./components/TransactionHistory.tsx";

function App() {
  return (
    <div className="container">
      <header>
        <h1>💳 UnlockD Finance</h1>
        <p>Secure Money Transfer Portal</p>
      </header>

      <div className="dashboard">
        <BalanceCard />
        <TransactionForm />
        <TransactionHistory />
      </div>
    </div>
  );
}

export default App;