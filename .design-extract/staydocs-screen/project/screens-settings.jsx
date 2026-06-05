/* SE1 Settings, SE-LEGAL, SE-HELP, MP1 */

const SettingsRow = ({ icon, title, value, accent, onClick }) => (
  <div onClick={onClick} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 0', borderBottom: '1px solid #EBE8E3', cursor: 'pointer' }}>
    <Icon name={icon} size={20} />
    <div style={{ flex: 1, fontSize: 15, fontWeight: 500 }}>{title}</div>
    {accent && <span style={{ background: '#EDF2EE', color: '#4A7C59', borderRadius: 999, padding: '2px 8px', fontSize: 11, fontWeight: 600 }}>{accent}</span>}
    {value && <span style={{ fontSize: 13, color: 'var(--ink-2)' }}>{value}</span>}
    <Icon name="chevron-right" size={16} color="#A8A39C" />
  </div>
);

const Screen_SE1 = ({ go }) => (
  <div className="sd-frame">
    <TopBar left={<Icon name="menu" size={24} />} title="Settings" right={<Icon name="search" size={24} />} />
    <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 96 }}>
      <div style={{ padding: '0 16px' }}>
        <div className="sd-card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }} onClick={() => go('PR1')}>
          <Avatar letter="HG" size={48} />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: 16, fontWeight: 600 }}>Hari Gouda</div>
            <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>harishgouda9916@gmail.com</div>
          </div>
          <Icon name="chevron-right" size={16} color="#A8A39C" />
        </div>

        <div className="sd-section-h" style={{ marginTop: 24 }}>Account</div>
        <SettingsRow icon="home" title="Property" value="Aira – The Beach House" onClick={() => go('MP1')} />
        <SettingsRow icon="bell" title="Notifications" />
        <SettingsRow icon="crown" title="Subscription" accent="Pro" onClick={() => go('P1')} />

        <div className="sd-section-h" style={{ marginTop: 24 }}>Integrations</div>
        <SettingsRow icon="link" title="Channels" onClick={() => go('CS1')} />
        <SettingsRow icon="phone" title="WhatsApp daily summary" onClick={() => go('W1')} />
        <SettingsRow icon="download" title="Calendar export" />

        <div className="sd-section-h" style={{ marginTop: 24 }}>Support</div>
        <SettingsRow icon="info" title="Help & Support" onClick={() => go('SE-HELP')} />
        <SettingsRow icon="mail" title="Send feedback" />
        <SettingsRow icon="star" title="Rate StayDocs" />

        <div className="sd-section-h" style={{ marginTop: 24 }}>Legal</div>
        <SettingsRow icon="lock" title="Privacy" onClick={() => go('SE-LEGAL')} />
        <SettingsRow icon="lock" title="Terms" onClick={() => go('SE-LEGAL')} />
        <SettingsRow icon="lock" title="Open-source licenses" onClick={() => go('SE-LEGAL')} />

        <div style={{ textAlign: 'center', fontSize: 14, fontWeight: 500, color: '#B04A3F', marginTop: 32, cursor: 'pointer' }} onClick={() => go('L1')}>Sign out</div>
      </div>
    </div>
    <BottomNav active="settings" showFab={false} onNav={(k) => go(k === 'today' ? 'T1' : k === 'calendar' ? 'C1' : k === 'bookings' ? 'B1' : 'SE1')} />
  </div>
);

const Screen_SELEGAL = ({ go }) => {
  const [tab, setTab] = React.useState('Privacy');
  return (
    <div className="sd-frame">
      <TopBar left={<Icon name="chevron-left" size={24} />} title="Legal" onLeft={() => go('SE1')} />
      <div style={{ position: 'absolute', top: 56, left: 0, width: 390, height: 48, background: '#fff', borderBottom: '1px solid #EBE8E3', display: 'flex', zIndex: 40 }}>
        {['Privacy','Terms','Licenses'].map(t => (
          <div key={t} onClick={() => setTab(t)} style={{
            flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 14, fontWeight: tab === t ? 600 : 500,
            color: tab === t ? '#1F1D1B' : '#6B6560',
            borderBottom: tab === t ? '2px solid #4A7C59' : 'none', cursor: 'pointer',
          }}>{t}</div>
        ))}
      </div>
      <div className="sd-scroll" style={{ paddingTop: 104, paddingBottom: 64 }}>
        <div style={{ padding: 20 }}>
          {[
            { h: 'Effective date', p: 'These terms became effective on 1 January 2026 and apply to all StayDocs accounts.' },
            { h: 'What we collect', p: 'We collect your account email, property names, room data, and bookings you create. We do not collect guest payment details.' },
            { h: 'How we use it', p: 'Your data is used solely to provide the StayDocs service: syncing channels, generating reports, and sending you notifications you opt into.' },
            { h: 'Retention', p: 'Booking data is retained for 24 months after deletion to comply with hospitality record-keeping norms in India.' },
            { h: 'Contact', p: 'Questions about privacy can be sent to support@staydocs.in. We respond within 24 hours.' },
          ].map((s, i) => (
            <div key={i} style={{ marginBottom: 16 }}>
              <div style={{ fontSize: 16, fontWeight: 600, marginBottom: 8 }}>{s.h}</div>
              <div style={{ fontSize: 14, color: 'var(--ink-2)', lineHeight: '20px' }}>{s.p}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const Screen_SEHELP = ({ go }) => (
  <div className="sd-frame">
    <TopBar left={<Icon name="chevron-left" size={24} />} title="Help & Support" onLeft={() => go('SE1')} />
    <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 32 }}>
      <div style={{ padding: 20 }}>
        <div style={{ background: '#fff', border: '1px solid #EBE8E3', borderRadius: 10, height: 48, padding: '0 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
          <Icon name="search" size={18} color="#A8A39C" />
          <span style={{ fontSize: 14, color: '#A8A39C' }}>Search help articles</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginTop: 20 }}>
          {[
            { icon: 'plus', title: 'Getting started', desc: 'Set up your first property' },
            { icon: 'link', title: 'Channel sync', desc: 'Connect OTAs via iCal' },
            { icon: 'crown', title: 'Billing', desc: 'Plans and subscriptions' },
            { icon: 'alert-triangle', title: 'Common issues', desc: 'Sync errors and fixes' },
          ].map((t, i) => (
            <div key={i} style={{ background: '#F4F1EC', borderRadius: 14, padding: 16 }}>
              <div style={{ width: 40, height: 40, borderRadius: 999, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                <Icon name={t.icon} size={20} />
              </div>
              <div style={{ fontSize: 14, fontWeight: 600, marginTop: 10 }}>{t.title}</div>
              <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>{t.desc}</div>
            </div>
          ))}
        </div>

        <div style={{ background: '#EDF2EE', borderRadius: 14, padding: 16, marginTop: 24 }}>
          <div style={{ fontSize: 14, fontWeight: 600 }}>Still need help?</div>
          <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>Reply within 24 hours</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
            <div style={{ background: '#fff', border: '1px solid #EBE8E3', borderRadius: 999, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
              <Icon name="mail" size={16} />
              <span style={{ fontSize: 13, fontWeight: 500 }}>support@staydocs.in</span>
            </div>
            <div style={{ background: '#fff', border: '1px solid #EBE8E3', borderRadius: 999, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 10 }}>
              <Icon name="phone" size={16} />
              <span style={{ fontSize: 13, fontWeight: 500 }}>+91 XXXXX XXXXX</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
);

const Screen_MP1 = ({ go }) => (
  <div className="sd-frame">
    <Screen_T1 go={() => {}} />
    <div className="sd-backdrop" onClick={() => go('T1')} />
    <div style={{ position: 'absolute', top: 0, left: 0, height: 844, width: 320, background: '#fff', boxShadow: '8px 0 24px rgba(0,0,0,0.10)', padding: 20, zIndex: 70 }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ fontSize: 18, fontWeight: 600 }}>Properties</div>
        <button onClick={() => go('T1')} style={{ background: 'transparent', border: 0, cursor: 'pointer' }}><Icon name="x" size={24} /></button>
      </div>
      <div style={{ marginTop: 24 }}>
        {[
          { name: 'Aira – The Beach House', meta: '4 rooms · Anjuna', selected: true },
          { name: 'Sunrise Villas', meta: '8 rooms · Goa' },
          { name: 'Hilltop Cottages', meta: '3 rooms · Coorg' },
        ].map((p, i) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 0', borderBottom: '1px solid #EBE8E3', cursor: 'pointer' }}>
            <Avatar letter={p.name[0]} size={40} />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 15, fontWeight: 600 }}>{p.name}</div>
              <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>{p.meta}</div>
            </div>
            {p.selected && <Icon name="check" size={18} color="#4A7C59" />}
          </div>
        ))}
      </div>
      <div style={{ position: 'absolute', bottom: 20, left: 20, right: 20 }}>
        <div style={{ border: '2px dashed #EBE8E3', borderRadius: 14, padding: 16, textAlign: 'center', cursor: 'pointer' }}>
          <Icon name="plus" size={20} color="#6B6560" />
          <div style={{ fontSize: 14, fontWeight: 600, marginTop: 6 }}>Add a property</div>
        </div>
      </div>
    </div>
  </div>
);

window.Screen_SE1 = Screen_SE1;
window.Screen_SELEGAL = Screen_SELEGAL;
window.Screen_SEHELP = Screen_SEHELP;
window.Screen_MP1 = Screen_MP1;
