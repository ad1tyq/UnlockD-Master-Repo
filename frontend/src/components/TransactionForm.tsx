import { useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import type { TransferForm } from "../types/types";

function TransactionForm() {
  const [form, setForm] = useState<TransferForm>({
    sender: "",
    receiver: "",
    amount: "",
  });

  const handleChange = (
    e: ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;

    setForm((prev) => ({
      ...prev,
      [name]: name === "amount" ? Number(value) : value,
    }));
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    console.log(form);

    alert("Transfer feature will be connected to the backend.");
  };

  return (
    <div className="card">
      <h2>Transfer Money</h2>

      <form onSubmit={handleSubmit}>
        <label>Sender</label>

        <select
          name="sender"
          value={form.sender}
          onChange={handleChange}
        >
          <option value="">Select Account</option>
          <option>Alice</option>
          <option>Bob</option>
        </select>

        <label>Receiver</label>

        <select
          name="receiver"
          value={form.receiver}
          onChange={handleChange}
        >
          <option value="">Select Account</option>
          <option>Alice</option>
          <option>Bob</option>
        </select>

        <label>Amount</label>

        <input
          type="number"
          name="amount"
          value={form.amount}
          placeholder="Enter Amount"
          onChange={handleChange}
        />

        <button type="submit">
          Transfer
        </button>
      </form>
    </div>
  );
}

export default TransactionForm;