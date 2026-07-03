import type { Transaction } from "../types/types";

const transactions: Transaction[] = [
  {
    id: "TXN1001",
    sender: "Alice",
    receiver: "Bob",
    amount: 500,
    status: "SUCCESS",
    time: "26 Jun 2026",
  },
  {
    id: "TXN1002",
    sender: "Bob",
    receiver: "Alice",
    amount: 1000,
    status: "FAILED",
    time: "27 Jun 2026",
  },
];

function TransactionHistory() {
  return (
    <div className="card">
      <h2>Recent Transactions</h2>

      <table>
        <thead>
          <tr>
            <th>ID</th>
            <th>From</th>
            <th>To</th>
            <th>Amount</th>
            <th>Status</th>
            <th>Time</th>
          </tr>
        </thead>

        <tbody>
          {transactions.map((transaction) => (
            <tr key={transaction.id}>
              <td>{transaction.id}</td>
              <td>{transaction.sender}</td>
              <td>{transaction.receiver}</td>
              <td>₹ {transaction.amount}</td>

              <td
                className={
                  transaction.status === "SUCCESS"
                    ? "success"
                    : "failed"
                }
              >
                {transaction.status}
              </td>

              <td>{transaction.time}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default TransactionHistory;