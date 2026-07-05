import { useMemo, useRef, useState } from 'react';

interface HeroProps { onEnter: () => void; }

function Hero({ onEnter }: HeroProps) {
  const [tilt, setTilt] = useState({ x: 0, y: 0 });
  const sceneRef = useRef<HTMLDivElement>(null);

  const particles = useMemo(() => Array.from({ length: 44 }).map((_, i) => ({
    id: i, top: Math.random() * 100, left: Math.random() * 100,
    size: Math.random() * 3 + 1, duration: Math.random() * 8 + 6,
    delay: Math.random() * 6, opacity: Math.random() * 0.5 + 0.2,
  })), []);

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ x: py * -16, y: px * 20 });
  };
  const handleMouseLeave = () => setTilt({ x: 0, y: 0 });

  return (
    <div style={s.page}>
      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; }
        html { scroll-behavior: smooth; }
        @keyframes floatCard { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-16px)} }
        @keyframes drift { 0%{transform:translateY(0) translateX(0)} 50%{transform:translateY(-14px) translateX(6px)} 100%{transform:translateY(0) translateX(0)} }
        @keyframes twinkle { 0%,100%{opacity:0.15} 50%{opacity:0.9} }
        @keyframes badgeBob { 0%,100%{transform:translateY(0)} 50%{transform:translateY(-8px)} }
        @keyframes shine { 0%{background-position:-200% 0} 100%{background-position:200% 0} }
        @keyframes fadeUp { from{opacity:0;transform:translateY(24px)} to{opacity:1;transform:translateY(0)} }
        .particle { position:absolute; border-radius:50%; background:#fca5a5; pointer-events:none; }
        .navLink { color:#a1a1aa; text-decoration:none; font-size:14px; font-weight:500; transition:color 0.15s ease; cursor:pointer; }
        .navLink:hover { color:#f5f5f7; }
        .ctaBtn:hover { filter:brightness(1.12); transform:translateY(-2px); }
        .ctaBtn { transition:all 0.2s ease; }
        .featurePill { transition:transform 0.25s ease, border-color 0.25s ease, box-shadow 0.25s ease; }
        .featurePill:hover { transform:translateY(-4px); border-color:rgba(239,68,68,0.5); box-shadow:0 12px 30px rgba(239,68,68,0.2); }
        .floatCardWrap { animation:floatCard 5s ease-in-out infinite; }
        .cardShine { background:linear-gradient(120deg,transparent 20%,rgba(255,255,255,0.18) 35%,transparent 50%); background-size:200% 100%; animation:shine 5s linear infinite; }
        .fadeIn { animation:fadeUp 0.8s ease-out both; }
        .insightCard { transition:transform 0.3s ease, box-shadow 0.3s ease; }
        .insightCard:hover { transform:translateY(-6px) rotateX(4deg); box-shadow:0 20px 40px rgba(0,0,0,0.5); }
        .securityCard { transition:transform 0.3s ease, border-color 0.3s ease; }
        .securityCard:hover { transform:translateY(-4px); border-color:rgba(239,68,68,0.5); }
      `}</style>

      <section ref={sceneRef} onMouseMove={handleMouseMove} onMouseLeave={handleMouseLeave} style={s.heroSection}>
        {particles.map(p => (
          <div key={p.id} className="particle" style={{
            top: `${p.top}%`, left: `${p.left}%`, width: p.size, height: p.size,
            opacity: p.opacity, animation: `drift ${p.duration}s ease-in-out infinite, twinkle ${p.duration * 0.8}s ease-in-out infinite`,
            animationDelay: `${p.delay}s`,
          }} />
        ))}
        <div style={{ ...s.glowOrb, top: '-10%', right: '-8%' }} />
        <div style={{ ...s.glowOrb, bottom: '-15%', left: '-10%', background: 'radial-gradient(circle,rgba(239,68,68,0.14),transparent 70%)' }} />

        <nav style={s.nav}>
          <div style={s.navLogo}>
            <div style={s.navLogoIcon}>₹</div>
            <span style={s.navBrand}>Ledger</span>
          </div>
          <div style={s.navLinks}>
            <a className="navLink" href="#features">Features</a>
            <a className="navLink" href="#insights">Insights</a>
            <a className="navLink" href="#security">Security</a>
          </div>
          <button className="ctaBtn" style={s.navCta} onClick={onEnter}>Launch Dashboard →</button>
        </nav>

        <main style={s.hero}>
          <div style={s.heroLeft}>
            <div style={s.kicker}>
              <span style={s.kickerDot} />
              Personal finance, reimagined
              <span style={s.kickerBadge}>6 Features</span>
            </div>
            <h1 style={s.h1}>
              Smarter<br />
              <span style={s.h1Gradient}>Money</span><br />
              Management
            </h1>
            <p style={s.subtext}>
              Track every transfer, split bills instantly, budget by category, and see a live Financial Health Score — all synced across one unified dashboard.
            </p>
            <div style={s.ctaRow}>
              <button className="ctaBtn" style={s.primaryCta} onClick={onEnter}>Launch Dashboard</button>
              <a href="#features" style={s.secondaryCta}>See how it works ↓</a>
            </div>
            <div style={s.scrollHint}>
              <span>Scroll to explore</span>
              <span style={s.scrollArrow}>↓</span>
            </div>
          </div>

          <div style={s.heroRight}>
            <div className="floatCardWrap" style={s.cardScene}>
              <div style={{
                ...s.card,
                transform: `perspective(1200px) rotateX(${10 + tilt.x}deg) rotateY(${-22 + tilt.y}deg)`,
              }}>
                <div className="cardShine" style={s.cardShineOverlay} />
                <div style={s.cardTopRow}>
                  <div style={s.chip} />
                  <div style={s.contactless}>)))</div>
                </div>
                <div style={s.cardNumber}>•••• &nbsp; •••• &nbsp; •••• &nbsp; 4832</div>
                <div style={s.cardBottomRow}>
                  <div>
                    <div style={s.cardLabel}>CARD HOLDER</div>
                    <div style={s.cardValue}>YOUR NAME</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={s.cardLabel}>VALID THRU</div>
                    <div style={s.cardValue}>07/29</div>
                  </div>
                </div>
                <div style={s.cardBrand}>LEDGER</div>
              </div>

              <div style={{ ...s.floatBadge, top: '6%', left: '-14%', animationDelay: '0s' }}>
                <span style={s.floatBadgeIcon}>🧠</span>
                <div>
                  <div style={s.floatBadgeValue}>78</div>
                  <div style={s.floatBadgeLabel}>Health Score</div>
                </div>
              </div>
              <div style={{ ...s.floatBadge, bottom: '2%', right: '-16%', animationDelay: '1.2s' }}>
                <span style={s.floatBadgeIcon}>⚡</span>
                <div>
                  <div style={s.floatBadgeValue}>0.2s</div>
                  <div style={s.floatBadgeLabel}>Transfer Time</div>
                </div>
              </div>
              <div style={{ ...s.floatBadge, top: '58%', left: '-20%', animationDelay: '0.6s' }}>
                <span style={s.floatBadgeIcon}>🔒</span>
                <div>
                  <div style={s.floatBadgeValue}>UUID</div>
                  <div style={s.floatBadgeLabel}>Secured</div>
                </div>
              </div>
            </div>
          </div>
        </main>
      </section>

      <section id="features" style={s.featureStripSection}>
        <div style={s.sectionHeader} className="fadeIn">
          <div style={s.sectionEyebrow}>WHAT'S INSIDE</div>
          <h2 style={s.sectionTitle}>Six features. One unified surface.</h2>
          <p style={s.sectionLead}>Every part of your financial life, connected and observable — from a single transfer to a live health score.</p>
        </div>
        <div style={s.featureStrip}>
          {[
            { icon: '💸', title: 'Instant Transfers', sub: 'Atomic, idempotent, and traceable end-to-end' },
            { icon: '🎯', title: 'Smart Budgeting', sub: 'Category budgets that auto-carry each month' },
            { icon: '👥', title: 'Bill Splitting', sub: 'Groups with minimum-payment settlement math' },
            { icon: '🔍', title: 'Transaction Search', sub: 'Multi-field filters, inline edits, CSV export' },
            { icon: '📊', title: 'Import & Analytics', sub: 'CSV & PDF ingestion with auto-categorization' },
            { icon: '🧠', title: 'Health Score', sub: 'Live composite score with actionable insights' },
          ].map((f, i) => (
            <div key={i} className="featurePill fadeIn" style={{ ...s.featureCard, animationDelay: `${i * 0.08}s` }}>
              <div style={s.featureIcon}>{f.icon}</div>
              <div>
                <div style={s.featureTitle}>{f.title}</div>
                <div style={s.featureSub}>{f.sub}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section id="insights" style={s.insightsSection}>
        <div style={s.sectionHeader} className="fadeIn">
          <div style={s.sectionEyebrow}>THE INSIGHT ENGINE</div>
          <h2 style={s.sectionTitle}>Numbers alone don't help. <span style={s.h1Gradient}>Judgment does.</span></h2>
          <p style={s.sectionLead}>Ledger doesn't just show you data — it computes a live composite score across five weighted signals and calls out the trends, anomalies, and forecasts that matter.</p>
        </div>

        <div style={s.insightGrid}>
          <div className="insightCard" style={{ ...s.insightCardBig, background: 'linear-gradient(135deg,rgba(239,68,68,0.15),rgba(153,27,27,0.08))' }}>
            <div style={s.insightBigNumber}>78<span style={s.insightBigSlash}>/100</span></div>
            <div style={s.insightBigLabel}>YOUR FINANCIAL HEALTH SCORE</div>
            <div>
              {[
                { label: 'Savings Rate', pct: 82, color: '#4ade80' },
                { label: 'Budget Adherence', pct: 71, color: '#4ade80' },
                { label: 'Liquidity Buffer', pct: 58, color: '#fbbf24' },
                { label: 'Spending Diversity', pct: 74, color: '#4ade80' },
                { label: 'Recurring Stability', pct: 66, color: '#fbbf24' },
              ].map(m => (
                <div key={m.label} style={{ marginBottom: 10 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, marginBottom: 4, color: '#c4c4cc' }}>
                    <span>{m.label}</span><span style={{ color: m.color, fontWeight: 700 }}>{m.pct}</span>
                  </div>
                  <div style={{ height: 5, borderRadius: 999, background: 'rgba(255,255,255,0.08)' }}>
                    <div style={{ height: '100%', width: `${m.pct}%`, borderRadius: 999, background: m.color }} />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div style={s.insightRight}>
            <div className="insightCard" style={s.insightSmall}>
              <div style={s.insightSmallIcon}>📈</div>
              <div>
                <div style={s.insightSmallTitle}>Trend Detection</div>
                <div style={s.insightSmallSub}>Flags any category with a ≥20% swing month-over-month, so you catch shifts before they compound.</div>
              </div>
            </div>
            <div className="insightCard" style={s.insightSmall}>
              <div style={s.insightSmallIcon}>⚠️</div>
              <div>
                <div style={s.insightSmallTitle}>Anomaly Alerts</div>
                <div style={s.insightSmallSub}>Any transaction more than 2.5× your typical spend in its category surfaces immediately, with context.</div>
              </div>
            </div>
            <div className="insightCard" style={s.insightSmall}>
              <div style={s.insightSmallIcon}>🔮</div>
              <div>
                <div style={s.insightSmallTitle}>Spend Forecasting</div>
                <div style={s.insightSmallSub}>A weighted moving average projects your next month's spend by category — see it coming, not after.</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="security" style={s.securitySection}>
        <div style={s.sectionHeader} className="fadeIn">
          <div style={s.sectionEyebrow}>BUILT SAFELY BY DEFAULT</div>
          <h2 style={s.sectionTitle}>Security isn't a feature. <span style={s.h1Gradient}>It's the foundation.</span></h2>
          <p style={s.sectionLead}>Every design decision was made with financial integrity first — from how money is represented in the database to how requests are authenticated.</p>
        </div>

        <div style={s.securityGrid}>
          {[
            { icon: '🔐', title: 'UUID Account IDs', body: 'No sequential integers. Every account uses a cryptographically random UUID, so accounts can\'t be guessed or enumerated by scanning IDs.', tag: 'IDOR-hardened' },
            { icon: '🛡️', title: 'Owner Token Ownership Checks', body: 'Every transfer verifies an owner token against the source account inside the same database transaction — no separate middleware that can be bypassed.', tag: 'Enforced at DB layer' },
            { icon: '🧮', title: 'Integer Paise Money Math', body: 'All monetary values are stored and computed as BIGINT paise. Zero floating-point drift, zero rounding errors — money math is always exact.', tag: 'No IEEE-754 drift' },
            { icon: '🔁', title: 'Idempotent Transfers', body: 'A UUID key generated once per form-mount, enforced as UNIQUE at the database level. Double-clicks never turn into double-transfers.', tag: 'Race-condition proof' },
            { icon: '⚛️', title: 'Atomic Row-Locked Writes', body: 'Debits, credits, and transaction inserts run inside a single BEGIN/COMMIT block with row-level locks. Either everything commits or nothing does.', tag: 'ACID guaranteed' },
            { icon: '✅', title: 'Strict Type Validation', body: 'Number.isInteger() gates every ID and amount before it touches the database — no loose coercion, no silent NaN insertions.', tag: 'Zero-trust inputs' },
          ].map((item, i) => (
            <div key={i} className="securityCard fadeIn" style={{ ...s.securityCard, animationDelay: `${i * 0.06}s` }}>
              <div style={s.securityIconWrap}>
                <span style={s.securityIcon}>{item.icon}</span>
              </div>
              <div style={s.securityTitle}>{item.title}</div>
              <div style={s.securityBody}>{item.body}</div>
              <div style={s.securityTag}>{item.tag}</div>
            </div>
          ))}
        </div>
      </section>

      <section style={s.finalCta}>
        <div className="fadeIn">
          <h2 style={{ ...s.sectionTitle, textAlign: 'center' }}>Ready to see it live?</h2>
          <p style={{ ...s.sectionLead, textAlign: 'center', margin: '16px auto 32px' }}>
            Every feature, every insight, every safety guarantee — running in your browser right now.
          </p>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <button className="ctaBtn" style={s.primaryCta} onClick={onEnter}>Launch Dashboard →</button>
          </div>
        </div>
      </section>

      <footer style={s.footer}>
        <div style={s.footerLeft}>
          <div style={s.navLogo}>
            <div style={s.navLogoIcon}>₹</div>
            <span style={s.navBrand}>Ledger</span>
          </div>
          <div style={{ fontSize: 12, color: '#71717a', marginTop: 8 }}>Personal finance, unified.</div>
        </div>
        <div style={{ fontSize: 12, color: '#71717a' }}>© {new Date().getFullYear()} Ledger. All rights reserved.</div>
      </footer>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  page: { minHeight: '100vh', width: '100%', background: '#0a0a0a', color: '#f5f5f7', fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif", overflowX: 'hidden' },
  heroSection: { position: 'relative', overflow: 'hidden', padding: '28px 48px 60px', minHeight: '100vh' },
  glowOrb: { position: 'absolute', width: '55vw', height: '55vw', borderRadius: '50%', background: 'radial-gradient(circle,rgba(220,38,38,0.16),transparent 70%)', pointerEvents: 'none', filter: 'blur(10px)' },
  nav: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative', zIndex: 10, marginBottom: 40, flexWrap: 'wrap', gap: 16 },
  navLogo: { display: 'flex', alignItems: 'center', gap: 10 },
  navLogoIcon: { width: 34, height: 34, borderRadius: 10, background: 'linear-gradient(135deg,#ef4444,#dc2626)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 16, color: '#fff' },
  navBrand: { fontSize: 18, fontWeight: 800, letterSpacing: '-0.02em' },
  navLinks: { display: 'flex', gap: 32 },
  navCta: { background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.15)', color: '#f5f5f7', padding: '10px 20px', borderRadius: 999, fontSize: 13.5, fontWeight: 700, cursor: 'pointer' },
  hero: { display: 'flex', alignItems: 'center', gap: 40, position: 'relative', zIndex: 10, minHeight: '60vh', flexWrap: 'wrap' },
  heroLeft: { flex: '1 1 420px', minWidth: 320 },
  kicker: { display: 'inline-flex', alignItems: 'center', gap: 10, fontSize: 13, color: '#fca5a5', background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.25)', padding: '7px 16px 7px 12px', borderRadius: 999, marginBottom: 26, fontWeight: 600 },
  kickerDot: { width: 6, height: 6, borderRadius: '50%', background: '#4ade80', boxShadow: '0 0 6px #4ade80' },
  kickerBadge: { background: '#ef4444', color: '#fff', fontSize: 11, padding: '2px 9px', borderRadius: 999, fontWeight: 700, marginLeft: 4 },
  h1: { fontSize: 64, fontWeight: 800, lineHeight: 1.04, letterSpacing: '-0.03em', margin: '0 0 24px' },
  h1Gradient: { background: 'linear-gradient(135deg,#fca5a5,#ef4444,#dc2626)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text' },
  subtext: { fontSize: 16, color: '#a1a1aa', lineHeight: 1.6, maxWidth: 460, marginBottom: 34 },
  ctaRow: { display: 'flex', alignItems: 'center', gap: 24, flexWrap: 'wrap', marginBottom: 50 },
  primaryCta: { background: 'linear-gradient(135deg,#ef4444,#dc2626)', color: '#fff', border: 'none', borderRadius: 12, padding: '16px 32px', fontSize: 15, fontWeight: 700, cursor: 'pointer', boxShadow: '0 8px 24px rgba(220,38,38,0.4)' },
  secondaryCta: { color: '#e4e4e7', fontSize: 14.5, fontWeight: 600, textDecoration: 'none', borderBottom: '1px solid rgba(255,255,255,0.25)', paddingBottom: 2 },
  scrollHint: { display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: '#71717a', fontWeight: 600 },
  scrollArrow: { display: 'inline-block', animation: 'floatCard 2s ease-in-out infinite' },
  heroRight: { flex: '1 1 420px', minWidth: 320, display: 'flex', justifyContent: 'center', position: 'relative' },
  cardScene: { position: 'relative', width: 360, height: 320, display: 'flex', alignItems: 'center', justifyContent: 'center' },
  card: { width: 340, height: 210, borderRadius: 22, position: 'relative', overflow: 'hidden', background: 'linear-gradient(135deg,#991b1b 0%,#dc2626 45%,#ef4444 100%)', boxShadow: '0 30px 70px rgba(220,38,38,0.45), 0 0 0 1px rgba(255,255,255,0.08) inset', padding: '24px 26px', transition: 'transform 0.15s ease-out', transformStyle: 'preserve-3d' },
  cardShineOverlay: { position: 'absolute', inset: 0, pointerEvents: 'none' },
  cardTopRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 30 },
  chip: { width: 42, height: 32, borderRadius: 6, background: 'linear-gradient(135deg,#fde68a,#fbbf24)' },
  contactless: { fontSize: 18, color: 'rgba(255,255,255,0.75)', letterSpacing: -2, transform: 'rotate(90deg)' },
  cardNumber: { fontSize: 20, letterSpacing: 3, fontWeight: 600, color: '#fff', marginBottom: 28, fontFamily: 'monospace' },
  cardBottomRow: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' },
  cardLabel: { fontSize: 9, color: 'rgba(255,255,255,0.6)', letterSpacing: 1, marginBottom: 3 },
  cardValue: { fontSize: 13, color: '#fff', fontWeight: 700, letterSpacing: 0.5 },
  cardBrand: { position: 'absolute', bottom: 20, right: 26, fontSize: 15, fontWeight: 800, color: '#fff', letterSpacing: 1, fontStyle: 'italic' },
  floatBadge: { position: 'absolute', display: 'flex', alignItems: 'center', gap: 10, background: 'rgba(22,20,22,0.88)', backdropFilter: 'blur(8px)', border: '1px solid rgba(255,255,255,0.12)', borderRadius: 14, padding: '10px 16px', boxShadow: '0 10px 30px rgba(0,0,0,0.4)', animation: 'badgeBob 4s ease-in-out infinite', zIndex: 5, whiteSpace: 'nowrap' },
  floatBadgeIcon: { fontSize: 18 },
  floatBadgeValue: { fontSize: 15, fontWeight: 800, color: '#fff', lineHeight: 1.1 },
  floatBadgeLabel: { fontSize: 10, color: '#a1a1aa' },

  featureStripSection: { padding: '100px 48px', maxWidth: 1200, margin: '0 auto' },
  sectionHeader: { textAlign: 'center', marginBottom: 60, maxWidth: 720, margin: '0 auto 60px' },
  sectionEyebrow: { fontSize: 12, fontWeight: 700, color: '#fca5a5', letterSpacing: '0.15em', marginBottom: 12 },
  sectionTitle: { fontSize: 42, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.02em', margin: 0 },
  sectionLead: { fontSize: 16, color: '#a1a1aa', lineHeight: 1.6, marginTop: 18 },
  featureStrip: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 },
  featureCard: { display: 'flex', alignItems: 'flex-start', gap: 14, background: 'rgba(255,255,255,0.04)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 16, padding: '22px 22px', opacity: 0 },
  featureIcon: { width: 44, height: 44, borderRadius: 12, background: 'rgba(239,68,68,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 },
  featureTitle: { fontSize: 15, fontWeight: 700, color: '#f5f5f7', marginBottom: 4 },
  featureSub: { fontSize: 13, color: '#8b8b96', lineHeight: 1.5 },

  insightsSection: { padding: '80px 48px 120px', maxWidth: 1200, margin: '0 auto' },
  insightGrid: { display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: 24, alignItems: 'stretch' },
  insightCardBig: { border: '1px solid rgba(239,68,68,0.25)', borderRadius: 20, padding: 34, position: 'relative' },
  insightBigNumber: { fontSize: 84, fontWeight: 800, lineHeight: 1, background: 'linear-gradient(135deg,#fca5a5,#ef4444)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', backgroundClip: 'text', marginBottom: 4 },
  insightBigSlash: { fontSize: 32, color: '#71717a', WebkitTextFillColor: '#71717a', fontWeight: 600 },
  insightBigLabel: { fontSize: 11, color: '#a1a1aa', fontWeight: 700, letterSpacing: '0.12em', marginBottom: 28 },
  insightRight: { display: 'flex', flexDirection: 'column', gap: 16 },
  insightSmall: { display: 'flex', gap: 16, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 16, padding: 22 },
  insightSmallIcon: { width: 44, height: 44, borderRadius: 12, background: 'rgba(239,68,68,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 22, flexShrink: 0 },
  insightSmallTitle: { fontSize: 15, fontWeight: 700, marginBottom: 6 },
  insightSmallSub: { fontSize: 13, color: '#a1a1aa', lineHeight: 1.55 },

  securitySection: { padding: '80px 48px 120px', maxWidth: 1200, margin: '0 auto' },
  securityGrid: { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 18 },
  securityCard: { background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 18, padding: 26, opacity: 0 },
  securityIconWrap: { marginBottom: 16 },
  securityIcon: { width: 46, height: 46, borderRadius: 12, background: 'rgba(239,68,68,0.15)', display: 'inline-flex', alignItems: 'center', justifyContent: 'center', fontSize: 22 },
  securityTitle: { fontSize: 16, fontWeight: 700, marginBottom: 10 },
  securityBody: { fontSize: 13.5, color: '#a1a1aa', lineHeight: 1.6, marginBottom: 16 },
  securityTag: { display: 'inline-block', fontSize: 11, fontWeight: 700, color: '#4ade80', background: 'rgba(74,222,128,0.12)', padding: '4px 10px', borderRadius: 999, letterSpacing: '0.02em' },

  finalCta: { padding: '100px 48px', maxWidth: 900, margin: '0 auto', textAlign: 'center' },
  footer: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '32px 48px', borderTop: '1px solid rgba(255,255,255,0.06)', flexWrap: 'wrap', gap: 16 },
  footerLeft: {},
};

export default Hero;
