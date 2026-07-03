import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'

const API_BASE = 'http://localhost:8000'

interface Account {
  id: number
  owner_name: string
  balance: number
  created_at: string
}

interface Transaction {
  id: number
  from_account_id: number
  to_account_id: number
  amount: number
  status: 'pending' | 'completed' | 'failed'
  idempotency_key: string
  created_at: string
}

interface StatusMessage {
  kind: 'success' | 'error'
  text: string
}

function accountLabel(accounts: Account[], id: number): string {
  const account = accounts.find((a) => a.id === id)
  return account ? account.owner_name : `#${id}`
}

function Transactions() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [transactions, setTransactions] = useState<Transaction[]>([])
  const [fromAccountId, setFromAccountId] = useState('')
  const [toAccountId, setToAccountId] = useState('')
  const [amount, setAmount] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState<StatusMessage | null>(null)

  const fetchAccounts = useCallback(async () => {
    const res = await fetch(`${API_BASE}/accounts`)
    const data: Account[] = await res.json()
    setAccounts(data)
    return data
  }, [])

  const fetchTransactions = useCallback(async () => {
    const res = await fetch(`${API_BASE}/transactions`)
    const data: Transaction[] = await res.json()
    setTransactions(data)
    return data
  }, [])

  useEffect(() => {
    fetchAccounts()
    fetchTransactions()
  }, [fetchAccounts, fetchTransactions])

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setMessage(null)

    const payload = {
      from_account_id: Number(fromAccountId),
      to_account_id: Number(toAccountId),
      amount: Number(amount),
      idempotency_key: crypto.randomUUID(),
    }

    setSubmitting(true)
    try {
      const res = await fetch(`${API_BASE}/transactions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()

      if (!res.ok) {
        setMessage({ kind: 'error', text: data.detail ?? 'Transaction failed' })
        return
      }

      const updatedAccounts = await fetchAccounts()
      await fetchTransactions()
      const newBalance = updatedAccounts.find((a) => a.id === payload.from_account_id)?.balance
      setMessage({
        kind: 'success',
        text: `Transferred ${payload.amount} from ${accountLabel(updatedAccounts, payload.from_account_id)} to ${accountLabel(updatedAccounts, payload.to_account_id)}. New balance: ${newBalance}`,
      })
      setAmount('')
    } catch {
      setMessage({ kind: 'error', text: 'Could not reach the backend.' })
    } finally {
      setSubmitting(false)
    }
  }

  const sameAccountSelected = fromAccountId !== '' && fromAccountId === toAccountId

  return (
    <section id="transactions">
      <h1>Transactions</h1>

      <form className="transfer-form" onSubmit={handleSubmit}>
        <label>
          From
          <select value={fromAccountId} onChange={(e) => setFromAccountId(e.target.value)} required>
            <option value="" disabled>
              Select account
            </option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.owner_name} ({a.balance})
              </option>
            ))}
          </select>
        </label>

        <label>
          To
          <select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)} required>
            <option value="" disabled>
              Select account
            </option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.owner_name} ({a.balance})
              </option>
            ))}
          </select>
        </label>

        <label>
          Amount
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
          />
        </label>

        <button type="submit" disabled={submitting || sameAccountSelected}>
          {submitting ? 'Sending...' : 'Send'}
        </button>

        {sameAccountSelected && <p className="form-hint">From and to accounts must be different.</p>}
      </form>

      {message && <p className={`message message-${message.kind}`}>{message.text}</p>}

      <h2>Accounts</h2>
      <ul className="account-list">
        {accounts.map((a) => (
          <li key={a.id}>
            <span>{a.owner_name}</span>
            <span>{a.balance}</span>
          </li>
        ))}
      </ul>

      <h2>Transaction history</h2>
      <table className="history-table">
        <thead>
          <tr>
            <th>From</th>
            <th>To</th>
            <th>Amount</th>
            <th>Status</th>
            <th>Timestamp</th>
          </tr>
        </thead>
        <tbody>
          {transactions.map((t) => (
            <tr key={t.id}>
              <td>{accountLabel(accounts, t.from_account_id)}</td>
              <td>{accountLabel(accounts, t.to_account_id)}</td>
              <td>{t.amount}</td>
              <td>
                <span className={`badge badge-${t.status}`}>{t.status}</span>
              </td>
              <td>{new Date(t.created_at).toLocaleString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  )
}

export default Transactions
