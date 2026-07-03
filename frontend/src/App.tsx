import { useEffect, useState } from 'react'
import './App.css'

type Account = { id: string; name: string; balance: number }
type Tx = { from_account: string; to_account: string; amount: number; timestamp?: string }

const API_BASE = import.meta.env.VITE_API_BASE || 'http://localhost:3000'

function App() {
  const [accounts, setAccounts] = useState<Account[]>([])
  const [from, setFrom] = useState<string>('')
  const [to, setTo] = useState<string>('')
  const [amount, setAmount] = useState<string>('')
  const [txs, setTxs] = useState<Tx[]>([])
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState<string | null>(null)

  useEffect(() => { fetchAccounts() }, [])

  async function fetchAccounts() {
    try {
      const res = await fetch(`${API_BASE}/api/accounts`)
      const data = await res.json()
      setAccounts(data)
      if (data.length >= 2) {
        setFrom(data[0].id)
        setTo(data[1].id)
      }
    } catch (e) {
      setMessage('Failed to load accounts')
    }
  }

  async function doTransfer(e: React.FormEvent) {
    e.preventDefault()
    setMessage(null)
    setLoading(true)
    try {
      const amt = parseFloat(amount)
      if (isNaN(amt) || amt <= 0) {
        setMessage('Please enter a valid amount greater than 0')
        setLoading(false)
        return
      }

      if (!from || !to) {
        setMessage('Please select both source and destination accounts')
        setLoading(false)
        return
      }

      if (from === to) {
        setMessage('Source and destination must differ')
        setLoading(false)
        return
      }

      const payload = { from_account: from, to_account: to, amount: amt }
      const idempotency = `web-${Date.now()}`
      const res = await fetch(`${API_BASE}/api/transfer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': idempotency },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.detail || data.message || 'Transfer failed')
      setMessage(`Transferred $${payload.amount} successfully`)
      // Refresh accounts and minimal tx list
      fetchAccounts()
      setTxs(prev => [{ from_account: payload.from_account, to_account: payload.to_account, amount: payload.amount, timestamp: new Date().toISOString() }, ...prev])
      setAmount('')
    } catch (err: any) {
      setMessage(err.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="container">
      <header className="header">
        <h1>Unlock'D — Personal Finance</h1>
        <p className="subtitle">Manage accounts and perform secure transfers</p>
      </header>

      <main className="main">
        <section className="panel accounts">
          <h2>Accounts</h2>
          <ul>
            {accounts.map(a => (
              <li key={a.id}>
                <div className="acct-left">
                  <strong>{a.name}</strong>
                  <div className="muted">ID: {a.id}</div>
                </div>
                <div className="balance">${a.balance.toFixed(2)}</div>
              </li>
            ))}
          </ul>
        </section>

        <section className="panel transfer">
          <h2>Make a Transfer</h2>
          <form onSubmit={doTransfer}>
            <label>From</label>
            <select value={from} onChange={e => setFrom(e.target.value)}>
              {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>

            <label>To</label>
            <select value={to} onChange={e => setTo(e.target.value)}>
              {accounts.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>

            <label>Amount</label>
            <input type="number" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} />

            <button className="primary" type="submit" disabled={loading}>{loading ? 'Sending…' : 'Send Transfer'}</button>
          </form>
          {message && <div className="message">{message}</div>}
        </section>

        <section className="panel txs">
          <h2>Recent Transactions</h2>
          {txs.length === 0 && <div className="muted">No transactions yet.</div>}
          <ul>
            {txs.map((t, i) => (
              <li key={`${t.timestamp ?? i}-${t.from_account}-${t.to_account}-${t.amount}-${i}`}>
                <div>{t.from_account} → {t.to_account}</div>
                <div className="muted">${t.amount.toFixed(2)} • {new Date(t.timestamp || '').toLocaleString()}</div>
              </li>
            ))}
          </ul>
        </section>
      </main>

      <footer className="footer">Built for Unlock'D — keep your secrets safe.</footer>
    </div>
  )
}

export default App
