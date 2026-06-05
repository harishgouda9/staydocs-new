/* O1 OCR three stages */

const OcrShell = ({ children, go, title = 'Add from screenshot' }) => (
  <div className="sd-frame">
    <TopBar left={<Icon name="chevron-left" size={24} />} title={title} onLeft={() => go('S1')} />
    <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 96 }}>
      <div style={{ padding: 20 }}>{children}</div>
    </div>
  </div>
);

const Screen_O1a = ({ go }) => (
  <OcrShell go={go}>
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {[
        { icon: 'image', title: 'Upload screenshot', desc: 'JPG, PNG, up to 10MB' },
        { icon: 'copy', title: 'Paste from clipboard', desc: 'Cmd/Ctrl + V works too' },
      ].map((z, i) => (
        <div key={i} onClick={() => go('O1b')} style={{
          border: '2px dashed #EBE8E3', borderRadius: 14, padding: 24, background: '#fff',
          textAlign: 'center', cursor: 'pointer'
        }}>
          <div style={{ display: 'flex', justifyContent: 'center' }}>
            <Icon name={z.icon} size={28} color="#A8A39C" />
          </div>
          <div style={{ fontSize: 15, fontWeight: 600, marginTop: 10 }}>{z.title}</div>
          <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>{z.desc}</div>
        </div>
      ))}
    </div>
    <div style={{ marginTop: 20 }}>
      <div className="sd-section-h" style={{ marginBottom: 8 }}>Supported sources</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {['airbnb','booking','agoda','mmt'].map(c => <ChannelPill key={c} ch={c} />)}
      </div>
    </div>
  </OcrShell>
);

const Screen_O1b = ({ go }) => (
  <OcrShell go={go}>
    <div style={{
      width: '100%', height: 280, borderRadius: 14, border: '1px solid #EBE8E3',
      background: 'linear-gradient(135deg, #2a2a2a 0%, #1a1a1a 100%)',
      position: 'relative', overflow: 'hidden',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>
      <div style={{
        position: 'absolute', inset: 16, borderRadius: 8, background: '#fff', opacity: 0.95,
        padding: 16, fontSize: 11, color: '#1F1D1B', fontFamily: 'monospace', overflow: 'hidden'
      }}>
        <div style={{ background: '#C26660', color: '#fff', padding: 6, marginBottom: 10, borderRadius: 4, fontWeight: 600 }}>Airbnb</div>
        <div>Reservation confirmed</div>
        <div style={{ marginTop: 8 }}>Guest: Priya Sharma</div>
        <div>Check-in: May 8, 2026</div>
        <div>Check-out: May 10, 2026</div>
        <div>Total: ₹6,800</div>
      </div>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(31,29,27,0.35)' }} />
    </div>
    <div style={{ fontSize: 16, fontWeight: 600, textAlign: 'center', marginTop: 20 }}>Reading screenshot…</div>
    <div style={{ fontSize: 13, color: 'var(--ink-2)', textAlign: 'center', marginTop: 6 }}>This usually takes 10–15 seconds</div>
    <div style={{ marginTop: 24, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {[70, 50, 40, 60].map((w, i) => (
        <div key={i} style={{ height: 16, width: w + '%', background: '#F4F1EC', borderRadius: 6 }} />
      ))}
    </div>
    <button onClick={() => go('O1c')} className="sd-btn-secondary" style={{ marginTop: 20, width: '100%' }}>(skip to result)</button>
  </OcrShell>
);

const OcrField = ({ label, value, uncertain }) => (
  <div style={{ padding: '12px 0', borderBottom: '1px solid #EBE8E3', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
    <div>
      <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-2)', display: 'flex', alignItems: 'center', gap: 6 }}>
        {uncertain && <span style={{ width: 6, height: 6, borderRadius: 999, background: '#C7923A' }} />}
        {label}
      </div>
      <div style={{ fontSize: 14, fontWeight: 600, marginTop: 2 }}>{value}</div>
    </div>
    <Icon name="pencil" size={14} color="#A8A39C" />
  </div>
);

const Screen_O1c = ({ go }) => (
  <OcrShell go={go}>
    <div style={{ background: '#EDF2EE', border: '1px solid rgba(74,124,89,0.30)', borderRadius: 10, padding: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
      <Icon name="check" size={18} color="#4A7C59" />
      <span style={{ fontSize: 13, fontWeight: 500 }}>Booking detected from Airbnb</span>
    </div>
    <div className="sd-card" style={{ padding: '4px 16px', marginTop: 16 }}>
      <OcrField label="Guest name" value="Priya Sharma" />
      <OcrField label="Check-in" value="Fri, 8 May · 2:00 PM" />
      <OcrField label="Check-out" value="Sun, 10 May · 11:00 AM" />
      <OcrField label="Room" value="Deluxe 101" uncertain />
      <OcrField label="Total" value="₹6,800" />
      <div style={{ padding: '12px 0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div>
          <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-2)' }}>Source</div>
          <div style={{ marginTop: 4 }}><ChannelPill ch="airbnb" /></div>
        </div>
        <Icon name="pencil" size={14} color="#A8A39C" />
      </div>
    </div>
    <button onClick={() => go('B2')} className="sd-btn-primary" style={{ marginTop: 24 }}>Save booking</button>
    <div style={{ textAlign: 'center', marginTop: 12, fontSize: 13, color: 'var(--ink-2)', textDecoration: 'underline', fontWeight: 500, cursor: 'pointer' }} onClick={() => go('S1')}>Discard</div>
  </OcrShell>
);

window.Screen_O1a = Screen_O1a;
window.Screen_O1b = Screen_O1b;
window.Screen_O1c = Screen_O1c;
