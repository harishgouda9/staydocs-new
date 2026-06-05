/* Sheets, modals, paywall */

const Sheet = ({ children, onClose }) => (
  <>
    <div className="sd-backdrop" onClick={onClose} />
    <div style={{
      position: 'absolute', bottom: 0, left: 0, width: 390,
      background: '#fff', borderRadius: '20px 20px 0 0',
      padding: '20px 20px 32px', zIndex: 70,
    }}>
      <div style={{ width: 36, height: 4, background: '#EBE8E3', borderRadius: 999, margin: '0 auto 16px' }} />
      {children}
    </div>
  </>
);

const SheetTitle = ({ title, onClose }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
    <div style={{ fontSize: 18, fontWeight: 600 }}>{title}</div>
    <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 999, background: '#F4F1EC', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 0, cursor: 'pointer' }}>
      <Icon name="x" size={16} />
    </button>
  </div>
);

const Screen_S1 = ({ go }) => (
  <div className="sd-frame">
    {/* T1 underneath */}
    <Screen_T1 go={() => {}} />
    <Sheet onClose={() => go('T1')}>
      <SheetTitle title="Add a booking" onClose={() => go('T1')} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
        {[
          { icon: 'plus', title: 'Quick add', desc: '30-second entry', go: 'A1' },
          { icon: 'image', title: 'From screenshot', desc: 'Paste OTA confirmation', go: 'O1a' },
          { icon: 'calendar-check', title: 'Walk-in guest', desc: 'No advance booking', go: 'A2' },
          { icon: 'link', title: 'Connect channel', desc: 'Auto-import from OTA', go: 'CS1' },
        ].map((t, i) => (
          <div key={i} onClick={() => go(t.go)} style={{ background: '#F4F1EC', borderRadius: 14, padding: 16, display: 'flex', flexDirection: 'column', gap: 8, cursor: 'pointer' }}>
            <div style={{ width: 40, height: 40, borderRadius: 999, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Icon name={t.icon} size={20} color="#1F1D1B" />
            </div>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>{t.title}</div>
              <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>{t.desc}</div>
            </div>
          </div>
        ))}
      </div>
    </Sheet>
  </div>
);

const Screen_S2 = ({ go }) => {
  const [selected, setSelected] = React.useState('booking');
  const channels = ['airbnb','booking','agoda','mmt','direct','manual'];
  return (
    <div className="sd-frame">
      <Screen_T1 go={() => {}} />
      <Sheet onClose={() => go('T1')}>
        <SheetTitle title="Booking source" onClose={() => go('T1')} />
        <div>
          {channels.map((ch, i) => (
            <div key={ch} onClick={() => setSelected(ch)} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 0', borderBottom: i < channels.length - 1 ? '1px solid #EBE8E3' : 'none', cursor: 'pointer' }}>
              <div style={{ width: 24, height: 24, borderRadius: 999, background: CH[ch].color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 11, fontWeight: 600 }}>{CH[ch].name[0]}</div>
              <div style={{ flex: 1, fontSize: 15, fontWeight: 500 }}>{CH[ch].name}</div>
              <div style={{ width: 24, height: 24, borderRadius: 999, border: selected === ch ? 0 : '2px solid #EBE8E3', background: selected === ch ? '#4A7C59' : 'transparent', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {selected === ch && <Icon name="check" size={14} color="#fff" />}
              </div>
            </div>
          ))}
        </div>
      </Sheet>
    </div>
  );
};

const Screen_M1 = ({ go }) => (
  <div className="sd-frame">
    <Screen_T1 go={() => {}} demo={true} />
    <div className="sd-backdrop" onClick={() => go('T1')} />
    <div style={{
      position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)',
      width: 342, background: '#fff', borderRadius: 20, padding: 24, zIndex: 70,
    }}>
      <div style={{ width: 56, height: 56, borderRadius: 14, background: '#fff', border: '1px solid var(--hairline)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <img src="logo.png" alt="StayDocs" style={{ width: 42, height: 42, objectFit: 'contain' }} />
      </div>
      <div style={{ fontSize: 22, fontWeight: 600, marginTop: 16 }}>Welcome back</div>
      <div style={{ fontSize: 13, color: 'var(--ink-2)', marginTop: 6 }}>Sign in to sync your bookings</div>
      <div style={{ marginTop: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <label className="sd-input-label">Email</label>
          <input className="sd-input" defaultValue="harishgouda9916@gmail.com" />
        </div>
        <div>
          <label className="sd-input-label">Password</label>
          <input type="password" className="sd-input" defaultValue="••••••••" />
        </div>
      </div>
      <div style={{ textAlign: 'right', marginTop: 6 }}>
        <a style={{ fontSize: 12, color: '#4A7C59', textDecoration: 'underline', fontWeight: 500 }}>Forgot password?</a>
      </div>
      <button className="sd-btn-primary" style={{ marginTop: 20 }} onClick={() => go('T1')}>Sign in</button>
      <div style={{ textAlign: 'center', marginTop: 16, fontSize: 13, color: 'var(--ink-2)' }}>
        Don't have an account? <a style={{ color: '#4A7C59', textDecoration: 'underline', fontWeight: 500 }}>Create one</a>
      </div>
    </div>
  </div>
);

const Screen_DM1 = ({ go }) => (
  <div className="sd-frame">
    <Screen_T1 go={() => {}} demo={true} />
    <div className="sd-backdrop" onClick={() => go('T2')} />
    <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', width: 342, background: '#fff', borderRadius: 20, padding: 24, zIndex: 70 }}>
      <div style={{ width: 48, height: 48, borderRadius: 999, background: '#FFF4E3', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="crown" size={24} color="#C7923A" />
      </div>
      <div style={{ fontSize: 20, fontWeight: 600, marginTop: 16 }}>You've hit a demo limit</div>
      <div style={{ fontSize: 14, color: 'var(--ink-2)', marginTop: 6, lineHeight: 1.45 }}>Demo mode caps you at 2 rooms and 30 bookings per month. Sign in to save your work and unlock more.</div>
      <div style={{ background: '#FFF4E3', borderRadius: 10, padding: 14, marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
        {[
          { label: 'Rooms used', val: '2 / 2', pct: 100 },
          { label: 'Bookings this month', val: '28 / 30', pct: 93 },
        ].map((r, i) => (
          <div key={i}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, fontWeight: 500 }}>
              <span>{r.label}</span><span>{r.val}</span>
            </div>
            <div style={{ height: 4, background: '#E8C78A', borderRadius: 999, marginTop: 6, overflow: 'hidden' }}>
              <div style={{ width: r.pct + '%', height: '100%', background: '#C7923A' }} />
            </div>
          </div>
        ))}
      </div>
      <button className="sd-btn-primary" style={{ marginTop: 20 }} onClick={() => go('M1')}>Sign in to continue</button>
      <div style={{ textAlign: 'center', marginTop: 12, fontSize: 13, color: 'var(--ink-2)', textDecoration: 'underline', cursor: 'pointer' }} onClick={() => go('T2')}>Stay in demo</div>
    </div>
  </div>
);

const Screen_P1 = ({ go }) => {
  const [billing, setBilling] = React.useState('annual');
  const features = [
    { icon: 'home', label: 'Unlimited rooms', desc: 'Add every room and unit you operate' },
    { icon: 'calendar-check', label: 'Unlimited bookings', desc: 'No monthly cap, ever' },
    { icon: 'link', label: 'Channel iCal sync', desc: 'Airbnb, Booking.com, Agoda, MMT' },
    { icon: 'image', label: 'Screenshot OCR', desc: 'Paste an OTA screenshot, we read it' },
    { icon: 'message-circle', label: 'WhatsApp daily summary', desc: 'Auto-sent to your staff at 8 AM' },
    { icon: 'shield', label: 'Priority support', desc: 'Same-day reply, every day' },
  ];
  return (
    <div className="sd-frame">
      {/* Hero band with brand */}
      <div style={{ position: 'absolute', top: 0, left: 0, width: 390, height: 280, background: 'linear-gradient(180deg, #FFF4E3 0%, #FBF9F6 100%)', zIndex: 0 }} />
      <button onClick={() => go('SE1')} style={{ position: 'absolute', top: 14, left: 12, width: 40, height: 40, borderRadius: 999, background: 'rgba(255,255,255,0.7)', border: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, cursor: 'pointer', backdropFilter: 'blur(8px)' }}>
        <Icon name="x" size={20} />
      </button>
      <div className="sd-scroll" style={{ paddingTop: 0 }}>
        <div style={{ padding: '64px 20px 0', position: 'relative', zIndex: 1 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{ width: 56, height: 56, borderRadius: 14, background: '#fff', border: '1px solid var(--hairline)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', boxShadow: '0 4px 12px rgba(199,146,58,0.15)' }}>
              <img src="logo.png" alt="StayDocs" style={{ width: 42, height: 42, objectFit: 'contain' }} />
            </div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, background: '#1F1D1B', color: '#fff', borderRadius: 999, padding: '6px 12px' }}>
              <Icon name="crown" size={14} color="#C7923A" />
              <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Pro</span>
            </div>
          </div>
          <div style={{ fontSize: 30, fontWeight: 600, lineHeight: '36px', letterSpacing: '-0.02em', marginTop: 18 }}>Run your full property,<br/>no limits.</div>
          <div style={{ fontSize: 14, color: 'var(--ink-2)', marginTop: 10, lineHeight: 1.5 }}>Unlimited rooms, OCR, channel sync and a daily staff summary on WhatsApp — for less than the price of a single late check-out.</div>
        </div>

        <div style={{ padding: '24px 20px 32px', position: 'relative', zIndex: 1 }}>
          {/* Billing toggle */}
          <div style={{ background: '#fff', border: '1px solid var(--hairline)', borderRadius: 999, padding: 4, height: 44, display: 'flex', boxShadow: '0 1px 2px rgba(31,29,27,0.04)' }}>
            {['monthly', 'annual'].map(b => (
              <button key={b} onClick={() => setBilling(b)} style={{
                flex: 1, borderRadius: 999, border: 0, fontFamily: 'inherit',
                background: billing === b ? '#1F1D1B' : 'transparent',
                color: billing === b ? '#fff' : '#6B6560',
                fontWeight: billing === b ? 600 : 500, fontSize: 13,
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6, cursor: 'pointer',
                textTransform: 'capitalize',
              }}>
                {b}
                {b === 'annual' && <span style={{ background: billing === 'annual' ? '#C7923A' : '#FFF4E3', color: billing === 'annual' ? '#fff' : '#C7923A', borderRadius: 999, padding: '2px 6px', fontSize: 10, fontWeight: 600 }}>Save 17%</span>}
              </button>
            ))}
          </div>

          {/* Price card */}
          <div style={{ marginTop: 16, padding: 20, borderRadius: 16, background: '#fff', border: '1.5px solid #C7923A', position: 'relative', overflow: 'hidden' }}>
            <div style={{ position: 'absolute', top: 0, right: 0, width: 120, height: 120, background: 'radial-gradient(circle at top right, rgba(199,146,58,0.12) 0%, transparent 70%)' }} />
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', position: 'relative' }}>
              <div>
                <div style={{ fontSize: 11, fontWeight: 600, color: '#C7923A', textTransform: 'uppercase', letterSpacing: '0.06em' }}>{billing === 'annual' ? 'Best value · Annual' : 'Monthly'}</div>
                <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 8 }}>
                  <span style={{ fontSize: 40, fontWeight: 600, fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em' }}>{billing === 'annual' ? '₹3,990' : '₹399'}</span>
                  <span style={{ fontSize: 14, color: 'var(--ink-2)' }}>/{billing === 'annual' ? 'year' : 'month'}</span>
                </div>
                {billing === 'annual' && (
                  <div style={{ display: 'flex', gap: 8, marginTop: 4, alignItems: 'center' }}>
                    <span style={{ textDecoration: 'line-through', fontSize: 13, color: 'var(--ink-3)' }}>₹4,788</span>
                    <span style={{ fontSize: 12, color: '#4A7C59', fontWeight: 600 }}>₹798 off</span>
                  </div>
                )}
                {billing === 'monthly' && (
                  <div style={{ marginTop: 4, fontSize: 12, color: 'var(--ink-3)' }}>≈ ₹13/day</div>
                )}
              </div>
              {billing === 'annual' && (
                <div style={{ background: '#FFF4E3', color: '#C7923A', borderRadius: 8, padding: '4px 8px', fontSize: 11, fontWeight: 600 }}>2 months free</div>
              )}
            </div>
          </div>

          {/* Feature list */}
          <div style={{ marginTop: 24 }}>
            <div className="sd-section-h" style={{ marginBottom: 12 }}>What's included</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {features.map(f => (
                <div key={f.label} style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
                  <div style={{ width: 32, height: 32, borderRadius: 10, background: '#EDF2EE', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                    <Icon name={f.icon} size={16} color="#4A7C59" />
                  </div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 14, fontWeight: 600 }}>{f.label}</div>
                    <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>{f.desc}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Testimonial */}
          <div style={{ marginTop: 24, padding: 16, borderRadius: 14, background: '#FBEEE0', border: '1px solid #E8C78A' }}>
            <div style={{ fontSize: 13, lineHeight: 1.5, color: '#1F1D1B', fontStyle: 'italic' }}>"The WhatsApp summary alone saves me a phone call every morning. Worth it."</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10 }}>
              <Avatar letter="R" size={24} bg="#C7923A" />
              <span style={{ fontSize: 12, color: 'var(--ink-2)', fontWeight: 500 }}>Ramesh K. · 8 rooms, Goa</span>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky CTA */}
      <div style={{ position: 'absolute', bottom: 0, left: 0, width: 390, padding: 16, background: '#fff', borderTop: '1px solid #EBE8E3', zIndex: 40 }}>
        <button className="sd-btn-primary" style={{ height: 52, fontSize: 15, background: '#C7923A' }}>
          {billing === 'annual' ? 'Start Pro · ₹3,990/year' : 'Start Pro · ₹399/month'}
        </button>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 8, fontSize: 11, color: 'var(--ink-2)' }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}><Icon name="shield" size={12} color="#A8A39C" /> Razorpay secure</span>
          <span>·</span>
          <span>Cancel anytime</span>
        </div>
      </div>
    </div>
  );
};

/* P2 — Pro active / Manage subscription */
const Screen_P2 = ({ go }) => (
  <div className="sd-frame">
    <TopBar left={<Icon name="chevron-left" size={24} />} title="Subscription" onLeft={() => go('SE1')} />
    <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 32 }}>
      <div style={{ padding: '0 20px' }}>
        {/* Pro card */}
        <div style={{ padding: 20, borderRadius: 16, background: 'linear-gradient(135deg, #1F1D1B 0%, #2d2a26 100%)', color: '#fff', position: 'relative', overflow: 'hidden' }}>
          <div style={{ position: 'absolute', top: -20, right: -20, width: 140, height: 140, background: 'radial-gradient(circle, rgba(199,146,58,0.25) 0%, transparent 70%)' }} />
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div style={{ width: 40, height: 40, borderRadius: 10, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                <img src="logo.png" alt="StayDocs" style={{ width: 30, height: 30, objectFit: 'contain' }} />
              </div>
              <div>
                <div style={{ fontSize: 11, opacity: 0.7, textTransform: 'uppercase', letterSpacing: '0.06em' }}>StayDocs</div>
                <div style={{ fontSize: 18, fontWeight: 600, marginTop: 2, display: 'flex', alignItems: 'center', gap: 6 }}>
                  Pro <Icon name="crown" size={14} color="#C7923A" />
                </div>
              </div>
            </div>
            <span style={{ background: 'rgba(74,124,89,0.25)', color: '#A8DAB5', borderRadius: 999, padding: '4px 10px', fontSize: 11, fontWeight: 600 }}>Active</span>
          </div>
          <div style={{ marginTop: 20, position: 'relative', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
            <div>
              <div style={{ fontSize: 11, opacity: 0.6 }}>Renews on</div>
              <div style={{ fontSize: 14, fontWeight: 600, marginTop: 2 }}>March 12, 2027</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 11, opacity: 0.6 }}>Annual plan</div>
              <div style={{ fontSize: 14, fontWeight: 600, marginTop: 2 }}>₹3,990/year</div>
            </div>
          </div>
        </div>

        {/* Usage */}
        <div style={{ marginTop: 24 }}>
          <div className="sd-section-h" style={{ marginBottom: 12 }}>Usage this month</div>
          <div className="sd-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
            {[
              { label: 'Rooms', val: '4 rooms', sub: 'Unlimited' },
              { label: 'Bookings', val: '67 this month', sub: 'Unlimited' },
              { label: 'OCR scans', val: '12 used', sub: 'Unlimited' },
            ].map((r, i) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: 13, color: 'var(--ink-2)' }}>{r.label}</div>
                  <div style={{ fontSize: 15, fontWeight: 600, marginTop: 2 }}>{r.val}</div>
                </div>
                <span className="sd-pill" style={{ background: '#EDF2EE', color: '#4A7C59' }}>{r.sub}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Billing */}
        <div style={{ marginTop: 24 }}>
          <div className="sd-section-h" style={{ marginBottom: 12 }}>Billing</div>
          <div className="sd-card">
            {[
              { label: 'Payment method', val: '•••• 4821', icon: 'chevron-right' },
              { label: 'Billing email', val: 'harishgouda9916@gmail.com', icon: 'chevron-right' },
              { label: 'Invoices', val: '6 receipts', icon: 'chevron-right' },
            ].map((r, i, arr) => (
              <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 52, padding: '0 16px', borderBottom: i < arr.length - 1 ? '1px solid #EBE8E3' : 'none', cursor: 'pointer' }}>
                <span style={{ fontSize: 14, fontWeight: 500 }}>{r.label}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>{r.val}</span>
                  <Icon name={r.icon} size={16} color="#A8A39C" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button className="sd-btn-secondary" style={{ height: 48 }}>Switch to monthly</button>
          <button style={{ height: 48, background: 'transparent', border: 0, color: '#B04A3F', fontSize: 14, fontWeight: 500, fontFamily: 'inherit', cursor: 'pointer' }}>Cancel subscription</button>
        </div>
      </div>
    </div>
  </div>
);

window.Screen_S1 = Screen_S1;
window.Screen_S2 = Screen_S2;
window.Screen_M1 = Screen_M1;
window.Screen_DM1 = Screen_DM1;
window.Screen_P1 = Screen_P1;
window.Screen_P2 = Screen_P2;
