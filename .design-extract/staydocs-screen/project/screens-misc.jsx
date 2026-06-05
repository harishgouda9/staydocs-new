/* L1, L2, A1, A2, W1, DM2, DM3 */

const Screen_L1 = ({ go }) => (
  <div className="sd-frame">
    <div className="sd-scroll" style={{ padding: 24, paddingTop: 64 }}>
      <div style={{ width: 64, height: 64, borderRadius: 16, background: '#fff', border: '1px solid var(--hairline)', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
        <img src="logo.png" alt="StayDocs" style={{ width: 48, height: 48, objectFit: 'contain' }} />
      </div>
      <div style={{ fontSize: 28, fontWeight: 600, marginTop: 20, lineHeight: '34px', letterSpacing: '-0.01em' }}>Welcome to StayDocs</div>
      <div style={{ fontSize: 14, color: 'var(--ink-2)', marginTop: 8 }}>Sign in to manage your bookings.</div>

      <div style={{ marginTop: 32, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <label className="sd-input-label">Email</label>
          <input className="sd-input" placeholder="you@example.com" />
        </div>
        <div>
          <label className="sd-input-label">Password</label>
          <input type="password" className="sd-input" placeholder="••••••••" />
        </div>
      </div>
      <div style={{ textAlign: 'right', marginTop: 6 }}>
        <a onClick={() => go('L2a')} style={{ fontSize: 12, color: '#4A7C59', textDecoration: 'underline', fontWeight: 500, cursor: 'pointer' }}>Forgot password?</a>
      </div>
      <button className="sd-btn-primary" style={{ height: 52, fontSize: 15, marginTop: 20 }} onClick={() => go('T1')}>Sign in</button>
      <div style={{ textAlign: 'center', marginTop: 40, fontSize: 13, color: 'var(--ink-2)' }}>
        Don't have an account? <a style={{ color: '#4A7C59', textDecoration: 'underline', fontWeight: 500, cursor: 'pointer' }}>Create one</a>
      </div>
    </div>
  </div>
);

const Screen_L2a = ({ go }) => (
  <div className="sd-frame">
    <TopBar left={<Icon name="chevron-left" size={24} />} title="Reset password" onLeft={() => go('L1')} />
    <div className="sd-scroll" style={{ padding: 24, paddingTop: 120 }}>
      <div style={{ fontSize: 22, fontWeight: 600 }}>Forgot your password?</div>
      <div style={{ fontSize: 14, color: 'var(--ink-2)', marginTop: 6 }}>Enter your email and we'll send you a reset link.</div>
      <div style={{ marginTop: 24 }}>
        <label className="sd-input-label">Email</label>
        <input className="sd-input" defaultValue="harishgouda9916@gmail.com" />
      </div>
      <button className="sd-btn-primary" style={{ height: 52, fontSize: 15, marginTop: 20 }} onClick={() => go('L2b')}>Send reset link</button>
      <div style={{ textAlign: 'center', marginTop: 24, fontSize: 13, color: '#4A7C59', textDecoration: 'underline', fontWeight: 500, cursor: 'pointer' }} onClick={() => go('L1')}>Back to sign in</div>
    </div>
  </div>
);

const Screen_L2b = ({ go }) => (
  <div className="sd-frame">
    <TopBar left={<Icon name="chevron-left" size={24} />} title="Reset password" onLeft={() => go('L2a')} />
    <div className="sd-scroll" style={{ padding: 24, paddingTop: 120 }}>
      <div style={{ display: 'flex', justifyContent: 'center', marginTop: 32 }}>
        <div style={{ width: 64, height: 64, borderRadius: 999, background: '#D9EADD', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Icon name="mail" size={28} color="#4A7C59" />
        </div>
      </div>
      <div style={{ fontSize: 22, fontWeight: 600, textAlign: 'center', marginTop: 20 }}>Check your inbox</div>
      <div style={{ fontSize: 14, color: 'var(--ink-2)', textAlign: 'center', marginTop: 10, lineHeight: 1.45 }}>We sent a reset link to harishgouda9916@gmail.com. Tap the link to set a new password.</div>
      <button className="sd-btn-secondary" style={{ marginTop: 24, width: '100%' }}>Open mail app</button>
      <div style={{ textAlign: 'center', marginTop: 16, fontSize: 13, color: 'var(--ink-2)', textDecoration: 'underline', fontWeight: 500, cursor: 'pointer' }}>Resend link</div>
    </div>
  </div>
);

const Screen_A1 = ({ go }) => (
  <div className="sd-frame">
    <Screen_T1 go={() => {}} />
    <Sheet onClose={() => go('T1')}>
      <SheetTitle title="Quick add booking" onClose={() => go('T1')} />
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div>
          <label className="sd-input-label">Guest name</label>
          <input className="sd-input" placeholder="Full name" />
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <div style={{ flex: 1 }}>
            <label className="sd-input-label">Check-in</label>
            <div className="sd-input" style={{ display: 'flex', alignItems: 'center', color: 'var(--ink-3)' }}>Select</div>
          </div>
          <div style={{ flex: 1 }}>
            <label className="sd-input-label">Check-out</label>
            <div className="sd-input" style={{ display: 'flex', alignItems: 'center', color: 'var(--ink-3)' }}>Select</div>
          </div>
        </div>
        <div>
          <label className="sd-input-label">Room</label>
          <div className="sd-input" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ color: 'var(--ink-3)' }}>Choose room</span>
            <Icon name="chevron-down" size={16} color="#A8A39C" />
          </div>
        </div>
        <div>
          <label className="sd-input-label">Source</label>
          <div className="sd-input" onClick={() => go('S2')} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', cursor: 'pointer' }}>
            <span style={{ color: 'var(--ink-3)' }}>Choose channel</span>
            <Icon name="chevron-down" size={16} color="#A8A39C" />
          </div>
        </div>
      </div>
      <button className="sd-btn-primary" style={{ marginTop: 20 }} onClick={() => go('B2')}>Add booking</button>
      <div style={{ textAlign: 'center', marginTop: 10, fontSize: 13, color: 'var(--ink-2)', textDecoration: 'underline', fontWeight: 500, cursor: 'pointer' }} onClick={() => go('A2')}>Need more details? Use full add</div>
    </Sheet>
  </div>
);

const FullAddRow = ({ label, value, last }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', height: 48, padding: '0 14px', borderBottom: last ? 'none' : '1px solid #EBE8E3' }}>
    <span style={{ fontSize: 13, color: 'var(--ink-2)', fontWeight: 500 }}>{label}</span>
    <span style={{ fontSize: 14, color: value ? 'var(--ink)' : 'var(--ink-3)', fontWeight: value ? 600 : 400 }}>{value || 'Required'}</span>
  </div>
);

const Screen_A2 = ({ go }) => (
  <div className="sd-frame">
    <TopBar left={<Icon name="x" size={24} />} title="Add booking" right={<span style={{ fontSize: 14, fontWeight: 600, color: '#4A7C59' }}>Save</span>} onLeft={() => go('T1')} />
    <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 96 }}>
      <div style={{ padding: '0 16px' }}>
        {[
          { h: 'Guest', rows: [['Name'], ['Phone'], ['Email (optional)'], ['ID (optional)']] },
          { h: 'Stay', rows: [['Room'], ['Check-in'], ['Check-out'], ['Nights', '— auto'], ['Adults', '2'], ['Children', '0']] },
          { h: 'Booking', rows: [['Source'], ['Reservation ID'], ['Total', '₹0'], ['Paid', '₹0'], ['Payment method']] },
        ].map((sec, i) => (
          <div key={i} style={{ marginTop: i > 0 ? 24 : 16 }}>
            <div className="sd-section-h" style={{ marginBottom: 12 }}>{sec.h}</div>
            <div className="sd-card">
              {sec.rows.map((r, j) => <FullAddRow key={j} label={r[0]} value={r[1]} last={j === sec.rows.length - 1} />)}
            </div>
          </div>
        ))}
        <div style={{ marginTop: 24 }}>
          <div className="sd-section-h" style={{ marginBottom: 12 }}>Notes</div>
          <textarea className="sd-card" style={{ width: '100%', height: 96, padding: 14, fontSize: 14, fontFamily: 'inherit', resize: 'none' }} placeholder="Special requests, dietary needs, etc." />
        </div>
      </div>
    </div>
    <div style={{ position: 'absolute', bottom: 0, left: 0, width: 390, padding: 16, background: '#fff', borderTop: '1px solid #EBE8E3' }}>
      <button className="sd-btn-primary" style={{ height: 52, fontSize: 15 }} onClick={() => go('B2')}>Save booking</button>
    </div>
  </div>
);

const W1_TEMPLATES = {
  standard: `Good morning! Daily update for Aira – The Beach House

Today, 6 May
• 3 check-ins (Priya at 2 PM, Rahul at 4 PM, Maya at 6 PM)
• 2 check-outs by 11 AM
• 67% occupancy

Tomorrow, 7 May
• 1 check-in
• 4 check-outs

Have a great day!`,
  brief: `Aira – 6 May
3 in · 2 out · 67% occupancy
Next-day: 1 in, 4 out`,
  detailed: `Good morning team — Aira – The Beach House

OCCUPANCY
• Today 6 May: 67% (8/12 rooms)
• Tomorrow 7 May: 42%

CHECK-INS TODAY (3)
• Priya Sharma · Deluxe 102 · 2:00 PM
• Rahul Mehta · Suite 201 · 4:00 PM
• Maya Iyer · Garden 305 · 6:00 PM

CHECK-OUTS TODAY (2)
• Room 101 · by 11 AM
• Room 204 · by 11 AM

REVENUE TODAY: ₹42,800

Have a great day!`,
};

const Screen_W1 = ({ go }) => {
  const [mode, setMode] = React.useState('preview'); // preview | edit
  const [template, setTemplate] = React.useState('standard');
  const [text, setText] = React.useState(W1_TEMPLATES.standard);
  const [active, setActive] = React.useState(true);

  const pickTemplate = (k) => { setTemplate(k); setText(W1_TEMPLATES[k]); };

  return (
  <div className="sd-frame">
    <TopBar
      left={<Icon name="chevron-left" size={24} />}
      title="WhatsApp daily summary"
      right={mode === 'edit' ? <span style={{ fontSize: 14, fontWeight: 600, color: '#C7923A' }}>Done</span> : <Icon name="pencil" size={20} />}
      onLeft={() => mode === 'edit' ? setMode('preview') : go('SE1')}
      onRight={() => setMode(mode === 'edit' ? 'preview' : 'edit')}
    />
    <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 120 }}>
      <div style={{ padding: 20 }}>
        <div style={{ fontSize: 22, fontWeight: 600 }}>{mode === 'edit' ? 'Customize your summary' : 'Your daily summary'}</div>
        <div style={{ fontSize: 14, color: 'var(--ink-2)', marginTop: 6 }}>{mode === 'edit' ? 'Pick a template or write your own. Variables auto-fill on send.' : 'Sent every morning at 8 AM to your staff WhatsApp group.'}</div>

        {mode === 'edit' && (
          <div style={{ marginTop: 20 }}>
            <div className="sd-section-h" style={{ marginBottom: 10 }}>Template</div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
              {[
                { k: 'brief', label: 'Brief', desc: '3 lines' },
                { k: 'standard', label: 'Standard', desc: 'Default' },
                { k: 'detailed', label: 'Detailed', desc: 'Full report' },
              ].map(t => (
                <button key={t.k} onClick={() => pickTemplate(t.k)} style={{
                  background: template === t.k ? '#FFF4E3' : '#fff',
                  border: template === t.k ? '1.5px solid #C7923A' : '1px solid #EBE8E3',
                  borderRadius: 12, padding: '10px 8px', cursor: 'pointer', fontFamily: 'inherit', textAlign: 'left',
                }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color: template === t.k ? '#C7923A' : '#1F1D1B' }}>{t.label}</div>
                  <div style={{ fontSize: 11, color: 'var(--ink-2)', marginTop: 2 }}>{t.desc}</div>
                </button>
              ))}
            </div>

            <div className="sd-section-h" style={{ marginTop: 20, marginBottom: 8 }}>Message</div>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value)}
              style={{ width: '100%', minHeight: 220, padding: 14, fontSize: 13, fontFamily: 'inherit', lineHeight: 1.5, border: '1px solid #EBE8E3', borderRadius: 12, resize: 'vertical', background: '#fff', color: '#1F1D1B' }}
            />

            <div className="sd-section-h" style={{ marginTop: 16, marginBottom: 8 }}>Insert variable</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {['{{property}}','{{date}}','{{check_ins}}','{{check_outs}}','{{occupancy}}','{{revenue}}'].map(v => (
                <button key={v} onClick={() => setText(t => t + ' ' + v)} style={{ background: '#F4F1EC', border: '1px solid #EBE8E3', borderRadius: 999, padding: '6px 10px', fontSize: 11, fontFamily: 'monospace', color: '#6B6560', cursor: 'pointer' }}>{v}</button>
              ))}
            </div>
          </div>
        )}

        {mode === 'preview' && (
        <div style={{ marginTop: 20 }}>
          <div style={{ background: '#D9EADD', borderRadius: 14, padding: 14, maxWidth: 280, fontSize: 13, lineHeight: '19px', color: '#1F1D1B', whiteSpace: 'pre-line' }}>
            {text}
            <div style={{ fontSize: 11, color: 'var(--ink-2)', marginTop: 8, textAlign: 'right' }}>8:00 AM</div>
          </div>
          <button onClick={() => setMode('edit')} style={{ marginTop: 12, background: '#fff', border: '1px solid #EBE8E3', borderRadius: 999, padding: '8px 14px', fontSize: 13, fontWeight: 600, color: '#C7923A', display: 'inline-flex', alignItems: 'center', gap: 6, cursor: 'pointer', fontFamily: 'inherit' }}>
            <Icon name="pencil" size={14} color="#C7923A" /> Edit message
          </button>
        </div>
        )}

        <div style={{ marginTop: 24 }}>
          <div className="sd-section-h" style={{ marginBottom: 8 }}>Recipients</div>
          {['Hari (you) · +91 98765 43210', 'Suresh (manager) · +91 91234 56789', 'Reena (front desk) · +91 99887 76655'].map((r, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: '1px solid #EBE8E3' }}>
              <Avatar letter={r[0]} size={36} bg="#4A7C59" />
              <span style={{ flex: 1, fontSize: 13 }}>{r}</span>
              <Icon name="x" size={16} color="#A8A39C" />
            </div>
          ))}
          <div style={{ padding: '12px 0', fontSize: 14, fontWeight: 500, color: '#4A7C59', cursor: 'pointer' }}>+ Add a phone number</div>
        </div>

        <div style={{ marginTop: 16, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="sd-card" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Send daily summary</div>
              <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>Active</div>
            </div>
            <div onClick={() => setActive(!active)} style={{ width: 44, height: 26, background: active ? '#C7923A' : '#EBE8E3', borderRadius: 999, padding: 3, display: 'flex', justifyContent: active ? 'flex-end' : 'flex-start', cursor: 'pointer', transition: 'all 0.15s' }}>
              <div style={{ width: 20, height: 20, borderRadius: 999, background: '#fff' }} />
            </div>
          </div>
          <div className="sd-card" style={{ padding: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 14, fontWeight: 500 }}>Time</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>8:00 AM</span>
              <Icon name="chevron-right" size={16} color="#A8A39C" />
            </div>
          </div>
        </div>

        <button className="sd-btn-sage" style={{ marginTop: 24, background: '#C7923A' }}>Save</button>
      </div>
    </div>
  </div>
);};

/* PR1 — Profile (view + edit) */
const Screen_PR1 = ({ go }) => {
  const [editing, setEditing] = React.useState(false);
  const [name, setName] = React.useState('Hari Gouda');
  const [email, setEmail] = React.useState('harishgouda9916@gmail.com');
  const [phone, setPhone] = React.useState('+91 98765 43210');
  const [role, setRole] = React.useState('Owner · Aira – The Beach House');
  const [showPicker, setShowPicker] = React.useState(false);
  const [avatar, setAvatar] = React.useState('letter'); // letter | A | B | C

  const avatarBg = { letter: '#C7923A', A: '#4A7C59', B: '#1E3D6B', C: '#B04A3F' };
  return (
    <div className="sd-frame">
      <TopBar
        left={<Icon name={editing ? 'x' : 'chevron-left'} size={24} />}
        title="Profile"
        right={editing ? <span style={{ fontSize: 14, fontWeight: 600, color: '#C7923A' }}>Save</span> : <Icon name="pencil" size={20} />}
        onLeft={() => editing ? setEditing(false) : go('SE1')}
        onRight={() => setEditing(!editing)}
      />
      <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 32 }}>
        <div style={{ padding: 20 }}>
          {/* Avatar block */}
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 8 }}>
            <div style={{ position: 'relative' }}>
              <div style={{ width: 96, height: 96, borderRadius: 999, background: avatarBg[avatar], color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 36, fontWeight: 600, border: '4px solid #fff', boxShadow: '0 4px 14px rgba(31,29,27,0.12)' }}>
                {avatar === 'letter' ? 'HG' : avatar}
              </div>
              {editing && (
                <button onClick={() => setShowPicker(true)} style={{ position: 'absolute', bottom: 0, right: 0, width: 32, height: 32, borderRadius: 999, background: '#C7923A', border: '3px solid #fff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}>
                  <Icon name="pencil" size={14} color="#fff" />
                </button>
              )}
            </div>
            {editing && (
              <button onClick={() => setShowPicker(true)} style={{ marginTop: 12, background: 'transparent', border: 0, color: '#C7923A', fontSize: 13, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>Change profile picture</button>
            )}
            {!editing && (
              <>
                <div style={{ fontSize: 22, fontWeight: 600, marginTop: 14 }}>{name}</div>
                <div style={{ fontSize: 13, color: 'var(--ink-2)', marginTop: 4 }}>{role}</div>
              </>
            )}
          </div>

          {/* Fields */}
          <div style={{ marginTop: 28 }}>
            <div className="sd-section-h" style={{ marginBottom: 10 }}>{editing ? 'Personal info' : 'Contact'}</div>
            {editing ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div>
                  <label className="sd-input-label">Full name</label>
                  <input className="sd-input" value={name} onChange={(e) => setName(e.target.value)} />
                </div>
                <div>
                  <label className="sd-input-label">Email</label>
                  <input className="sd-input" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div>
                  <label className="sd-input-label">Phone</label>
                  <input className="sd-input" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
                <div>
                  <label className="sd-input-label">Role</label>
                  <input className="sd-input" value={role} onChange={(e) => setRole(e.target.value)} />
                </div>
              </div>
            ) : (
              <div className="sd-card">
                {[
                  { icon: 'mail', label: 'Email', val: email },
                  { icon: 'phone', label: 'Phone', val: phone },
                  { icon: 'home', label: 'Property', val: 'Aira – The Beach House' },
                  { icon: 'crown', label: 'Plan', val: 'Pro · Annual' },
                ].map((r, i, arr) => (
                  <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderBottom: i < arr.length - 1 ? '1px solid #EBE8E3' : 'none' }}>
                    <Icon name={r.icon} size={18} color="#6B6560" />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 12, color: 'var(--ink-2)' }}>{r.label}</div>
                      <div style={{ fontSize: 14, fontWeight: 500, marginTop: 2 }}>{r.val}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {!editing && (
            <>
              <div style={{ marginTop: 24 }}>
                <div className="sd-section-h" style={{ marginBottom: 10 }}>Account</div>
                <div className="sd-card">
                  {[
                    { icon: 'lock', label: 'Change password' },
                    { icon: 'shield', label: 'Two-factor auth', val: 'Off' },
                    { icon: 'bell', label: 'Notifications' },
                  ].map((r, i, arr) => (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderBottom: i < arr.length - 1 ? '1px solid #EBE8E3' : 'none', cursor: 'pointer' }}>
                      <Icon name={r.icon} size={18} />
                      <span style={{ flex: 1, fontSize: 14, fontWeight: 500 }}>{r.label}</span>
                      {r.val && <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>{r.val}</span>}
                      <Icon name="chevron-right" size={16} color="#A8A39C" />
                    </div>
                  ))}
                </div>
              </div>
              <button onClick={() => setEditing(true)} className="sd-btn-primary" style={{ marginTop: 24, background: '#C7923A' }}>Edit profile</button>
              <div style={{ textAlign: 'center', fontSize: 14, fontWeight: 500, color: '#B04A3F', marginTop: 20, cursor: 'pointer' }} onClick={() => go('L1')}>Sign out</div>
            </>
          )}
        </div>
      </div>

      {/* Picture picker sheet */}
      {showPicker && (
        <>
          <div className="sd-backdrop" onClick={() => setShowPicker(false)} />
          <div style={{ position: 'absolute', bottom: 0, left: 0, width: 390, background: '#fff', borderRadius: '20px 20px 0 0', padding: '20px 20px 32px', zIndex: 70 }}>
            <div style={{ width: 36, height: 4, background: '#EBE8E3', borderRadius: 999, margin: '0 auto 16px' }} />
            <div style={{ fontSize: 18, fontWeight: 600, marginBottom: 4 }}>Change profile picture</div>
            <div style={{ fontSize: 13, color: 'var(--ink-2)', marginBottom: 20 }}>Upload a photo or pick a colored avatar.</div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              <button style={{ background: '#F4F1EC', border: 0, borderRadius: 12, padding: '16px 12px', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <Icon name="image" size={22} />
                <span style={{ fontSize: 13, fontWeight: 600 }}>Upload photo</span>
              </button>
              <button style={{ background: '#F4F1EC', border: 0, borderRadius: 12, padding: '16px 12px', cursor: 'pointer', fontFamily: 'inherit', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
                <Icon name="user" size={22} />
                <span style={{ fontSize: 13, fontWeight: 600 }}>Take photo</span>
              </button>
            </div>

            <div className="sd-section-h" style={{ marginTop: 20, marginBottom: 10 }}>Or pick an avatar</div>
            <div style={{ display: 'flex', gap: 12, justifyContent: 'space-around' }}>
              {[
                { k: 'letter', label: 'HG', bg: '#C7923A' },
                { k: 'A', label: 'A', bg: '#4A7C59' },
                { k: 'B', label: 'B', bg: '#1E3D6B' },
                { k: 'C', label: 'C', bg: '#B04A3F' },
              ].map(a => (
                <button key={a.k} onClick={() => { setAvatar(a.k); setShowPicker(false); }} style={{
                  width: 60, height: 60, borderRadius: 999, background: a.bg, color: '#fff', border: avatar === a.k ? '3px solid #1F1D1B' : '3px solid transparent',
                  fontSize: 22, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit',
                }}>{a.label}</button>
              ))}
            </div>

            {avatar !== 'letter' && (
              <button onClick={() => { setAvatar('letter'); setShowPicker(false); }} style={{ marginTop: 16, width: '100%', background: 'transparent', border: 0, color: '#B04A3F', fontSize: 13, fontWeight: 500, cursor: 'pointer', fontFamily: 'inherit' }}>Remove picture</button>
            )}
          </div>
        </>
      )}
    </div>
  );
};

/* DM2 Drag-to-move and DM3 Drag-to-extend */
const C2GridDrag = ({ mode = 'move' }) => {
  const cells = window.monthGrid([]);
  return (
    <div style={{ paddingTop: 100, paddingBottom: 120, paddingLeft: 3, paddingRight: 3 }}>
      <div style={{ padding: '8px 16px', fontSize: 14, fontWeight: 600 }}>April 2026</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 44px)', gap: 6, justifyContent: 'center' }}>
        <div /><div />
        {cells.map((c, i) => {
          // Apr 28-30 are the dragged booking
          const isDragSource = mode === 'move' && (c.d === 28 || c.d === 29 || c.d === 30);
          const isDragPreview = mode === 'extend' && (c.d === 28 || c.d === 29 || c.d === 30);
          if (isDragSource && mode === 'move') {
            return (
              <div key={i} style={{ width: 44, height: 72, borderRadius: 6, background: 'rgba(251,238,224,0.40)', border: '1.5px dashed #EBE8E3', padding: 4, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                <span style={{ fontSize: 11, color: 'var(--ink-3)', textDecoration: 'line-through', textDecorationThickness: 1.5 }}>{c.d}</span>
              </div>
            );
          }
          return <Cell key={i} day={c.d} state={c.state} price={c.price} channel={c.channel} avatar={c.avatar} />;
        })}
        {/* Extend preview cell - May 1 */}
      </div>
      {mode === 'move' && (
        /* Floating dragged booking - shown overlapping May area */
        <div style={{ position: 'absolute', top: 320, left: '50%', transform: 'translateX(-50%)', display: 'flex', gap: 6, boxShadow: '0 8px 20px rgba(31,29,27,0.18)', borderRadius: 6 }}>
          {[28,29,30].map((d, i) => (
            <div key={i} style={{ width: 44, height: 72, borderRadius: 6, background: '#FBEEE0', padding: 4, position: 'relative', overflow: 'hidden' }}>
              <span style={{ fontSize: 11, fontWeight: 500, color: '#6B6560', textDecoration: 'line-through', textDecorationThickness: 1.5 }}>{d + 4}</span>
              <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 4, background: '#C26660' }} />
            </div>
          ))}
        </div>
      )}
      {mode === 'extend' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 44px)', gap: 6, justifyContent: 'center', marginTop: 6 }}>
          <div style={{ width: 44, height: 72, borderRadius: 6, background: 'rgba(251,238,224,0.60)', border: '1.5px dashed #C26660', padding: 4, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
            <span style={{ fontSize: 11, color: 'var(--ink-2)' }}>1</span>
            <span style={{ fontSize: 9, color: 'var(--ink-2)', fontWeight: 500 }}>+1 night</span>
          </div>
        </div>
      )}
    </div>
  );
};

const Screen_DM2 = ({ go }) => (
  <div className="sd-frame">
    <TopBar left={<Icon name="chevron-left" size={24} />} title="Deluxe 101" subtitle="April 2026" right={<Icon name="sliders-horizontal" size={24} />} onLeft={() => go('C2A')} />
    <div style={{ position: 'absolute', top: 56, left: 0, width: 390, height: 36, background: 'rgba(251,249,246,0.95)', backdropFilter: 'blur(8px)', borderBottom: '1px solid #EBE8E3', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '0 3px', gap: 6, zIndex: 40 }}>
      {['M','T','W','T','F','S','S'].map((l, i) => (
        <div key={i} style={{ width: 44, textAlign: 'center', fontSize: 11, fontWeight: 600, letterSpacing: '0.05em', color: '#A8A39C' }}>{l}</div>
      ))}
    </div>
    <div className="sd-scroll">
      <C2GridDrag mode="move" />
    </div>
    {/* Drag banner */}
    <div style={{ position: 'absolute', top: 100, left: 16, right: 16, background: '#1F1D1B', color: '#fff', borderRadius: 14, padding: 14, display: 'flex', alignItems: 'center', gap: 10, zIndex: 45 }}>
      <Icon name="info" size={16} color="#fff" />
      <span style={{ fontSize: 13, fontWeight: 500 }}>Drop on a new date to reschedule. Cancel to keep where it is.</span>
    </div>
    {/* Bottom action bar */}
    <div style={{ position: 'absolute', bottom: 0, left: 0, width: 390, height: 88, background: '#fff', borderTop: '1px solid #EBE8E3', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px', zIndex: 40 }}>
      <button onClick={() => go('C2A')} style={{ background: '#F4F1EC', borderRadius: 10, height: 44, padding: '0 20px', fontSize: 14, fontWeight: 600, border: 0, fontFamily: 'inherit', cursor: 'pointer' }}>Cancel</button>
      <button onClick={() => go('C2A')} style={{ background: '#4A7C59', color: '#fff', borderRadius: 10, height: 44, padding: '0 24px', fontSize: 14, fontWeight: 600, border: 0, fontFamily: 'inherit', cursor: 'pointer' }}>Move booking</button>
    </div>
  </div>
);

const Screen_DM3 = ({ go }) => (
  <div className="sd-frame">
    <TopBar left={<Icon name="chevron-left" size={24} />} title="Deluxe 101" subtitle="April 2026" right={<Icon name="sliders-horizontal" size={24} />} onLeft={() => go('C2A')} />
    <div style={{ position: 'absolute', top: 56, left: 0, width: 390, height: 36, background: 'rgba(251,249,246,0.95)', backdropFilter: 'blur(8px)', borderBottom: '1px solid #EBE8E3', display: 'flex', justifyContent: 'center', alignItems: 'center', padding: '0 3px', gap: 6, zIndex: 40 }}>
      {['M','T','W','T','F','S','S'].map((l, i) => (
        <div key={i} style={{ width: 44, textAlign: 'center', fontSize: 11, fontWeight: 600, letterSpacing: '0.05em', color: '#A8A39C' }}>{l}</div>
      ))}
    </div>
    <div className="sd-scroll">
      <C2GridDrag mode="extend" />
    </div>
    <div style={{ position: 'absolute', top: 100, left: 16, right: 16, background: '#1F1D1B', color: '#fff', borderRadius: 14, padding: 14, display: 'flex', alignItems: 'center', gap: 10, zIndex: 45 }}>
      <Icon name="info" size={16} color="#fff" />
      <span style={{ fontSize: 13, fontWeight: 500 }}>Drag the edge to add or remove nights.</span>
    </div>
    <div style={{ position: 'absolute', bottom: 0, left: 0, width: 390, height: 88, background: '#fff', borderTop: '1px solid #EBE8E3', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 16px', zIndex: 40 }}>
      <button onClick={() => go('C2A')} style={{ background: '#F4F1EC', borderRadius: 10, height: 44, padding: '0 20px', fontSize: 14, fontWeight: 600, border: 0, fontFamily: 'inherit', cursor: 'pointer' }}>Cancel</button>
      <button onClick={() => go('C2A')} style={{ background: '#4A7C59', color: '#fff', borderRadius: 10, height: 44, padding: '0 24px', fontSize: 14, fontWeight: 600, border: 0, fontFamily: 'inherit', cursor: 'pointer' }}>Add 1 night</button>
    </div>
  </div>
);

window.Screen_L1 = Screen_L1;
window.Screen_L2a = Screen_L2a;
window.Screen_L2b = Screen_L2b;
window.Screen_A1 = Screen_A1;
window.Screen_A2 = Screen_A2;
window.Screen_W1 = Screen_W1;
window.Screen_PR1 = Screen_PR1;

/* N1 — Notifications */
const Screen_N1 = ({ go }) => {
  const [filter, setFilter] = React.useState('All');
  const items = [
    { type: 'booking', icon: 'calendar-check', color: '#4A7C59', bg: '#EDF2EE', title: 'New booking · Priya Sharma', meta: 'Airbnb · Deluxe 102 · ₹8,400 · 2 nights', time: '8 min ago', unread: true },
    { type: 'sync', icon: 'refresh-cw', color: '#C7923A', bg: '#FFF4E3', title: 'Booking.com sync complete', meta: '3 new bookings, 1 updated', time: '12 min ago', unread: true },
    { type: 'alert', icon: 'alert-triangle', color: '#B04A3F', bg: '#F6EDEC', title: 'Double booking detected', meta: 'Suite 201 · 12–14 May', time: '1 hour ago', unread: true, action: 'B1' },
    { type: 'checkin', icon: 'user', color: '#1F1D1B', bg: '#F4F1EC', title: 'Rahul Mehta checking in at 4 PM', meta: 'Suite 201 · 3 nights', time: '3 hours ago' },
    { type: 'review', icon: 'star', color: '#C7923A', bg: '#FFF4E3', title: 'New 5-star review', meta: 'Anika G. · "Perfect stay, view was incredible"', time: 'Yesterday' },
    { type: 'sync', icon: 'refresh-cw', color: '#C7923A', bg: '#FFF4E3', title: 'Agoda sync failed', meta: 'iCal URL expired · Reconnect to fix', time: 'Yesterday', action: 'CS1' },
    { type: 'billing', icon: 'crown', color: '#C7923A', bg: '#FFF4E3', title: 'Pro renewed', meta: '₹3,990 · Annual · Next on 12 Mar 2027', time: '2 days ago' },
  ];
  const filtered = filter === 'All' ? items : items.filter(i => {
    if (filter === 'Bookings') return i.type === 'booking' || i.type === 'checkin';
    if (filter === 'Sync') return i.type === 'sync';
    if (filter === 'Alerts') return i.type === 'alert';
    return true;
  });
  return (
    <div className="sd-frame">
      <TopBar
        left={<Icon name="chevron-left" size={24} />}
        title="Notifications"
        right={<span style={{ fontSize: 13, fontWeight: 500, color: '#6B6560' }}>Mark all read</span>}
        onLeft={() => go('T1')}
      />
      {/* Filter chips */}
      <div style={{ position: 'absolute', top: 56, left: 0, width: 390, padding: '12px 16px', background: '#FBF9F6', borderBottom: '1px solid #EBE8E3', display: 'flex', gap: 8, overflowX: 'auto', zIndex: 40 }}>
        {['All','Bookings','Sync','Alerts'].map(f => (
          <button key={f} onClick={() => setFilter(f)} style={{
            background: filter === f ? '#1F1D1B' : '#fff',
            color: filter === f ? '#fff' : '#1F1D1B',
            border: filter === f ? 0 : '1px solid #EBE8E3',
            borderRadius: 999, padding: '6px 14px', fontSize: 12, fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap',
          }}>{f}</button>
        ))}
      </div>
      <div className="sd-scroll" style={{ paddingTop: 110, paddingBottom: 32 }}>
        <div style={{ padding: '0 16px' }}>
          {filtered.map((n, i) => (
            <div key={i} onClick={() => n.action && go(n.action)} style={{
              display: 'flex', gap: 12, padding: '14px 0',
              borderBottom: i < filtered.length - 1 ? '1px solid #EBE8E3' : 'none',
              cursor: n.action ? 'pointer' : 'default', position: 'relative',
            }}>
              <div style={{ width: 40, height: 40, borderRadius: 999, background: n.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                <Icon name={n.icon} size={18} color={n.color} />
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 14, fontWeight: n.unread ? 600 : 500, color: '#1F1D1B' }}>{n.title}</div>
                <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2, lineHeight: 1.4 }}>{n.meta}</div>
                <div style={{ fontSize: 11, color: 'var(--ink-3)', marginTop: 4 }}>{n.time}</div>
              </div>
              {n.unread && <div style={{ width: 8, height: 8, borderRadius: 999, background: '#C7923A', marginTop: 16, flexShrink: 0 }} />}
            </div>
          ))}
          <div style={{ textAlign: 'center', fontSize: 13, color: 'var(--ink-2)', marginTop: 24, paddingBottom: 16 }}>You're all caught up · 7 days of history</div>
        </div>
      </div>
    </div>
  );
};

/* SY1 — Manual sync sheet */
const Screen_SY1 = ({ go }) => {
  const [syncing, setSyncing] = React.useState(null);
  const channels = [
    { k: 'airbnb', name: 'Airbnb', last: '2 min ago', status: 'ok', count: '12 bookings' },
    { k: 'booking', name: 'Booking.com', last: '12 min ago', status: 'ok', count: '8 bookings' },
    { k: 'agoda', name: 'Agoda', last: 'Yesterday · failed', status: 'error', count: 'Reconnect needed' },
    { k: 'mmt', name: 'MakeMyTrip', last: '1 hour ago', status: 'ok', count: '4 bookings' },
  ];
  return (
    <div className="sd-frame">
      <Screen_T1 go={() => {}} />
      <div className="sd-backdrop" onClick={() => go('T1')} />
      <div style={{ position: 'absolute', bottom: 0, left: 0, width: 390, background: '#fff', borderRadius: '20px 20px 0 0', padding: '20px 20px 32px', zIndex: 70 }}>
        <div style={{ width: 36, height: 4, background: '#EBE8E3', borderRadius: 999, margin: '0 auto 16px' }} />
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <div style={{ fontSize: 18, fontWeight: 600 }}>Sync calendars</div>
            <div style={{ fontSize: 13, color: 'var(--ink-2)', marginTop: 2 }}>Pull the latest bookings from connected channels.</div>
          </div>
          <button onClick={() => go('T1')} style={{ width: 32, height: 32, borderRadius: 999, background: '#F4F1EC', border: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', flexShrink: 0 }}>
            <Icon name="x" size={16} />
          </button>
        </div>

        <button onClick={() => { setSyncing('all'); setTimeout(() => setSyncing('done'), 1200); }} style={{
          marginTop: 16, width: '100%', height: 52, background: '#C7923A', color: '#fff', border: 0, borderRadius: 12,
          fontSize: 15, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10,
        }}>
          <Icon name="refresh-cw" size={18} color="#fff" />
          {syncing === 'all' ? 'Syncing all channels…' : syncing === 'done' ? 'All synced · 4 new bookings' : 'Sync all now'}
        </button>

        <div className="sd-section-h" style={{ marginTop: 20, marginBottom: 8 }}>By channel</div>
        <div>
          {channels.map((c, i) => (
            <div key={c.k} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0', borderBottom: i < channels.length - 1 ? '1px solid #EBE8E3' : 'none' }}>
              <div style={{ width: 32, height: 32, borderRadius: 8, background: window.CH[c.k]?.color || '#8A8580', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 600 }}>{c.name[0]}</div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, fontWeight: 600 }}>{c.name}</div>
                <div style={{ fontSize: 12, color: c.status === 'error' ? '#B04A3F' : 'var(--ink-2)', marginTop: 2 }}>{c.last} · {c.count}</div>
              </div>
              <button style={{
                background: c.status === 'error' ? '#F6EDEC' : '#FFF4E3',
                color: c.status === 'error' ? '#B04A3F' : '#C7923A',
                border: 0, borderRadius: 999, padding: '6px 12px', fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer',
                display: 'flex', alignItems: 'center', gap: 4,
              }}>
                <Icon name="refresh-cw" size={12} color={c.status === 'error' ? '#B04A3F' : '#C7923A'} />
                {c.status === 'error' ? 'Retry' : 'Sync'}
              </button>
            </div>
          ))}
        </div>

        <div style={{ marginTop: 16, padding: 12, background: '#F4F1EC', borderRadius: 10, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <Icon name="info" size={14} color="#6B6560" />
          <div style={{ fontSize: 12, color: 'var(--ink-2)', lineHeight: 1.5 }}>Auto-sync runs every 15 minutes. Manual sync forces an immediate refresh across all platforms.</div>
        </div>
      </div>
    </div>
  );
};

window.Screen_N1 = Screen_N1;
window.Screen_SY1 = Screen_SY1;
window.Screen_DM2 = Screen_DM2;
window.Screen_DM3 = Screen_DM3;

/* Demo screen wrapper */
const Screen_T2 = ({ go }) => <Screen_T1 go={go} demo={true} />;
window.Screen_T2 = Screen_T2;
