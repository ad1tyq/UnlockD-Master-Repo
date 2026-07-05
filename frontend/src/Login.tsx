import { useState } from 'react';

interface LoginProps {
  onLogin: (token: string, name: string) => void;
}

const USERS = [
  { id: 'alice', name: 'Alice', token: 'alice-owner-token', account: 'Checking' },
  { id: 'bob',   name: 'Bob',   token: 'bob-owner-token',   account: 'Savings' },
];

export default function Login({ onLogin }: LoginProps) {
  const [selectedId, setSelectedId] = useState('');
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!selectedId) { setError('Select a user to continue.'); return; }
    if (pin !== '1234') { setError('Incorrect PIN. Try 1234.'); return; }
    setLoading(true);
    await new Promise(r => setTimeout(r, 500));
    const user = USERS.find(u => u.id === selectedId)!;
    localStorage.setItem('ownerToken', user.token);
    localStorage.setItem('userName', user.name);
    onLogin(user.token, user.name);
    setLoading(false);
  };

  return (
    <div style={s.page}>
      <style>{`
        * { box-sizing: border-box; margin: 0; padding: 0; }
        @keyframes fadeUp { from{opacity:0;transform:translateY(20px)} to{opacity:1;transform:translateY(0)} }
        .loginCard { animation: fadeUp 0.5s ease-out; }
        .userBtn:hover { border-color: rgba(239,68,68,0.6) !important; background: rgba(239,68,68,0.08) !important; transform: translateY(-2px); }
        .userBtn { transition: all 0.2s ease; }
        .pinInput:focus { border-color: #ef4444 !important; box-shadow: 0 0 0 3px rgba(239,68,68,0.15) !important; outline: none; }
        .submitBtn:hover:not(:disabled) { filter: brightness(1.1); transform: translateY(-2px); }
        .submitBtn { transition: all 0.2s ease; }
      `}</style>
      <div style={s.bg1} /><div style={s.bg2} />
      <div className="loginCard" style={s.card}>
        <div style={s.logoRow}>
          <div style={s.logoIcon}>₹</div>
          <span style={s.logoText}>Ledger</span>
        </div>
        <h1 style={s.title}>Welcome back</h1>
        <p style={s.sub}>Select your account and enter your PIN to continue.</p>
        <form onSubmit={handleLogin}>
          <div style={s.sectionLabel}>SELECT ACCOUNT</div>
          <div style={s.userGrid}>
            {USERS.map(u => (
              <button key={u.id} type="button" className="userBtn"
                onClick={() => setSelectedId(u.id)}
                style={{ ...s.userBtn, ...(selectedId === u.id ? s.userBtnActive : {}) }}>
                <div style={s.avatar}>{u.name[0]}</div>
                <div style={s.userName}>{u.name}</div>
                <div style={s.userAccount}>{u.account}</div>
                {selectedId === u.id && <div style={s.checkmark}>✓</div>}
              </button>
            ))}
          </div>
          <div style={s.sectionLabel}>ENTER PIN</div>
          <div style={s.pinRow}>
            {[0,1,2,3].map(i => (
              <input key={i} className="pinInput"
                type="password" maxLength={1} inputMode="numeric"
                value={pin[i] || ''}
                onChange={e => {
                  const val = e.target.value.replace(/\D/,'');
                  const arr = pin.split('');
                  arr[i] = val;
                  setPin(arr.join('').slice(0,4));
                  if (val && i < 3) document.getElementById(`pin-${i+1}`)?.focus();
                }}
                onKeyDown={e => {
                  if (e.key === 'Backspace' && !pin[i] && i > 0) document.getElementById(`pin-${i-1}`)?.focus();
                }}
                id={`pin-${i}`} style={s.pinInput} />
            ))}
          </div>
          <div style={s.pinHint}>Demo PIN: 1234</div>
          {error && <div style={s.error}>{error}</div>}
          <button type="submit" className="submitBtn" style={s.submit} disabled={loading}>
            {loading ? 'Signing in…' : 'Sign In →'}
          </button>
        </form>
        <div style={s.securityNote}>
          <span style={s.securityDot}>🔒</span>
          UUID-secured accounts · Atomic transfers · ACID guaranteed
        </div>
      </div>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  page: { minHeight: '100vh', background: '#0a0a0a', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Inter', -apple-system, sans-serif", color: '#f5f5f7', position: 'relative', overflow: 'hidden', padding: 20 },
  bg1: { position: 'absolute', top: '-20%', right: '-10%', width: '50vw', height: '50vw', borderRadius: '50%', background: 'radial-gradient(circle,rgba(220,38,38,0.18),transparent 70%)', filter: 'blur(40px)', pointerEvents: 'none' },
  bg2: { position: 'absolute', bottom: '-20%', left: '-10%', width: '40vw', height: '40vw', borderRadius: '50%', background: 'radial-gradient(circle,rgba(239,68,68,0.12),transparent 70%)', filter: 'blur(40px)', pointerEvents: 'none' },
  card: { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 24, padding: '40px 36px', width: '100%', maxWidth: 420, backdropFilter: 'blur(20px)', position: 'relative', zIndex: 1 },
  logoRow: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 28 },
  logoIcon: { width: 38, height: 38, borderRadius: 11, background: 'linear-gradient(135deg,#ef4444,#dc2626)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 17, color: '#fff', boxShadow: '0 4px 14px rgba(220,38,38,0.4)' },
  logoText: { fontSize: 20, fontWeight: 800, letterSpacing: '-0.02em' },
  title: { fontSize: 26, fontWeight: 800, marginBottom: 8 },
  sub: { fontSize: 14, color: '#a1a1aa', marginBottom: 28, lineHeight: 1.5 },
  sectionLabel: { fontSize: 10, fontWeight: 700, color: '#71717a', letterSpacing: '0.12em', marginBottom: 10 },
  userGrid: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 24 },
  userBtn: { background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 14, padding: '16px 12px', cursor: 'pointer', color: '#f5f5f7', textAlign: 'center', position: 'relative' },
  userBtnActive: { border: '1px solid rgba(239,68,68,0.6)', background: 'rgba(239,68,68,0.1)' },
  avatar: { width: 44, height: 44, borderRadius: '50%', background: 'linear-gradient(135deg,#ef4444,#dc2626)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18, fontWeight: 800, margin: '0 auto 8px', color: '#fff' },
  userName: { fontSize: 14, fontWeight: 700 },
  userAccount: { fontSize: 11, color: '#a1a1aa', marginTop: 2 },
  checkmark: { position: 'absolute', top: 8, right: 10, fontSize: 12, color: '#ef4444', fontWeight: 800 },
  pinRow: { display: 'flex', gap: 12, justifyContent: 'center', marginBottom: 8 },
  pinInput: { width: 56, height: 56, borderRadius: 14, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.15)', color: '#f5f5f7', fontSize: 22, textAlign: 'center', fontWeight: 800, transition: 'all 0.15s ease' },
  pinHint: { fontSize: 11, color: '#71717a', textAlign: 'center', marginBottom: 20 },
  error: { background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)', color: '#fca5a5', padding: '10px 14px', borderRadius: 10, fontSize: 13, marginBottom: 16, textAlign: 'center' },
  submit: { width: '100%', background: 'linear-gradient(135deg,#ef4444,#dc2626)', color: '#fff', border: 'none', borderRadius: 12, padding: '15px', fontSize: 15, fontWeight: 700, cursor: 'pointer', marginBottom: 20, boxShadow: '0 4px 14px rgba(220,38,38,0.35)' },
  securityNote: { fontSize: 11, color: '#52525b', textAlign: 'center', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 },
  securityDot: { fontSize: 12 },
};
