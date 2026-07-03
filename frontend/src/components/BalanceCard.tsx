import type { Account } from "../types/types";

const accounts: Account[] = [
  {
    id: 1,
    name: "Alice",
    balance: 10000,
  },
  {
    id: 2,
    name: "Bob",
    balance: 5000,
  },
];

function BalanceCard() {
  return (
    <div className="card">
      <h2>Account Balances</h2>

      {accounts.map((account) => (
        <div className="balanceRow" key={account.id}>
          <span>{account.name}</span>
          <span>₹ {account.balance}</span>
        </div>
      ))}
    </div>
  );
}

export default BalanceCard;