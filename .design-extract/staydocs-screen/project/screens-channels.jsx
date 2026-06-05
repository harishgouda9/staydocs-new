/* CS1 Channels, CH1 four states, SE1, SE-LEGAL, SE-HELP, MP1 */

const ChannelRow = ({ ch, status, statusColor, action, onClick }) => (
  <div className="sd-card" style={{ padding: 14, display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer' }} onClick={onClick}>
    <div style={{ width: 32, height: 32, borderRadius: 999, background: CH[ch].color, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 600, opacity: action ? 0.4 : 1 }}>{CH[ch].name[0]}</div>
    <div style={{ flex: 1 }}>
      <div style={{ fontSize: 14, fontWeight: 600 }}>{CH[ch].name}</div>
      <div style={{ fontSize: 12, color: statusColor || 'var(--ink-2)', marginTop: 2 }}>{status}</div>
    </div>
    {action ? (
      <span style={{ background: '#F4F1EC', borderRadius: 999, padding: '6px 10px', fontSize: 12, fontWeight: 600, color: '#1F1D1B' }}>{action}</span>
    ) : (
      <Icon name="chevron-right" size={16} color="#A8A39C" />
    )}
  </div>
);

const Screen_CS1 = ({ go }) => (
  <div className="sd-frame">
    <TopBar left={<Icon name="chevron-left" size={24} />} title="Channels" onLeft={() => go('SE1')} />
    <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 32 }}>
      <div style={{ padding: '0 16px' }}>
        <div className="sd-section-h" style={{ marginTop: 8 }}>Connected channels</div>
        <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <ChannelRow ch="booking" status="Synced 2 min ago" statusColor="#4A7C59" onClick={() => go('CH1d')} />
          <ChannelRow ch="airbnb" status="Synced 12 min ago" statusColor="#4A7C59" onClick={() => go('CH1d')} />
          <ChannelRow ch="agoda" status="Sync error" statusColor="#B04A3F" onClick={() => go('CH1d')} />
        </div>

        <div className="sd-section-h" style={{ marginTop: 24 }}>Available channels</div>
        <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <ChannelRow ch="mmt" status="Not connected" action="Connect" onClick={() => go('CH1a')} />
          <ChannelRow ch="direct" status="Not connected" action="Connect" onClick={() => go('CH1a')} />
          <ChannelRow ch="manual" status="Not connected" action="Connect" onClick={() => go('CH1a')} />
        </div>

        <div onClick={() => go('CH1a')} style={{ border: '2px dashed #EBE8E3', borderRadius: 14, padding: 20, textAlign: 'center', marginTop: 32, cursor: 'pointer' }}>
          <Icon name="link" size={24} color="#6B6560" />
          <div style={{ fontSize: 14, fontWeight: 600, marginTop: 8 }}>Add a custom channel</div>
          <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>Paste any iCal feed URL</div>
        </div>
      </div>
    </div>
  </div>
);

const StepDots = ({ step, total = 3 }) => (
  <div style={{ display: 'flex', gap: 6 }}>
    {Array.from({length: total}).map((_, i) => (
      <div key={i} style={{ width: 6, height: 6, borderRadius: 999, background: i < step ? '#4A7C59' : '#EBE8E3' }} />
    ))}
  </div>
);

const Screen_CH1a = ({ go }) => (
  <div className="sd-frame">
    <TopBar left={<Icon name="chevron-left" size={24} />} title="Connect Booking.com" onLeft={() => go('CS1')} />
    <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 96 }}>
      <div style={{ padding: 20 }}>
        <StepDots step={1} />
        <div style={{ fontSize: 12, fontWeight: 500, color: '#4A7C59', textTransform: 'uppercase', letterSpacing: '0.04em', marginTop: 12 }}>Step 1 of 3</div>
        <div style={{ fontSize: 22, fontWeight: 600, marginTop: 8 }}>Paste your iCal URL</div>
        <div style={{ fontSize: 14, color: 'var(--ink-2)', marginTop: 6 }}>From Booking.com → Calendar → Sync calendars.</div>
        <input className="sd-input" style={{ marginTop: 20, height: 52, fontFamily: 'monospace', fontSize: 13 }} placeholder="https://ical.booking.com/..." />
        <div style={{ marginTop: 10, fontSize: 12, fontWeight: 500, color: '#4A7C59', textDecoration: 'underline', cursor: 'pointer' }}>Where do I find this?</div>
        <button className="sd-btn-primary" style={{ marginTop: 32 }} onClick={() => go('CH1b')}>Test connection</button>
      </div>
    </div>
  </div>
);

const Screen_CH1b = ({ go }) => (
  <div className="sd-frame">
    <TopBar left={<Icon name="chevron-left" size={24} />} title="Connect Booking.com" onLeft={() => go('CH1a')} />
    <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 96 }}>
      <div style={{ padding: 20 }}>
        <StepDots step={2} />
        <div style={{ fontSize: 12, fontWeight: 500, color: '#4A7C59', textTransform: 'uppercase', letterSpacing: '0.04em', marginTop: 12 }}>Step 2 of 3 · Map room</div>
        <div style={{ fontSize: 22, fontWeight: 600, marginTop: 8 }}>Map your room</div>
        <div className="sd-card" style={{ padding: 16, marginTop: 20 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #EBE8E3' }}>
            <span style={{ fontSize: 13, color: 'var(--ink-2)', fontWeight: 500 }}>iCal feed</span>
            <ChannelPill ch="booking" label="Deluxe Room" />
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 0' }}>
            <span style={{ fontSize: 13, color: 'var(--ink-2)', fontWeight: 500 }}>StayDocs room</span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 14, fontWeight: 600 }}>Deluxe 101</span>
              <Icon name="chevron-down" size={16} color="#A8A39C" />
            </div>
          </div>
        </div>
        <button className="sd-btn-primary" style={{ marginTop: 24 }} onClick={() => go('CH1c')}>Continue</button>
      </div>
    </div>
  </div>
);

const Screen_CH1c = ({ go }) => (
  <div className="sd-frame">
    <TopBar left={<Icon name="chevron-left" size={24} />} title="Connect Booking.com" onLeft={() => go('CH1b')} />
    <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 96 }}>
      <div style={{ padding: 20 }}>
        <StepDots step={3} />
        <div style={{ fontSize: 12, fontWeight: 500, color: '#4A7C59', textTransform: 'uppercase', letterSpacing: '0.04em', marginTop: 12 }}>Step 3 of 3 · Connected</div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 48 }}>
          <div style={{ width: 96, height: 96, borderRadius: 999, background: '#EDF2EE', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <Icon name="check" size={48} color="#4A7C59" />
          </div>
          <div style={{ fontSize: 22, fontWeight: 600, marginTop: 24 }}>All set</div>
          <div style={{ fontSize: 14, color: 'var(--ink-2)', marginTop: 8, textAlign: 'center' }}>Booking.com is now syncing every 30 minutes.</div>
        </div>
        <button className="sd-btn-primary" style={{ marginTop: 48 }} onClick={() => go('CS1')}>Done</button>
      </div>
    </div>
  </div>
);

const Screen_CH1d = ({ go }) => (
  <div className="sd-frame">
    <TopBar left={<Icon name="chevron-left" size={24} />} title="Booking.com – Deluxe" onLeft={() => go('CS1')} />
    <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 96 }}>
      <div style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ background: '#EDF2EE', borderRadius: 10, padding: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ width: 8, height: 8, borderRadius: 999, background: '#4A7C59' }} />
          <span style={{ fontSize: 13, fontWeight: 500 }}>Connected · last sync 2 min ago</span>
        </div>
        <div className="sd-card" style={{ padding: 16 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 12, borderBottom: '1px solid #EBE8E3' }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>Auto-sync</div>
              <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>Refreshes every 30 min</div>
            </div>
            <div style={{ width: 44, height: 26, background: '#4A7C59', borderRadius: 999, padding: 3, display: 'flex', justifyContent: 'flex-end' }}>
              <div style={{ width: 20, height: 20, borderRadius: 999, background: '#fff' }} />
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 12 }}>
            <div>
              <div style={{ fontSize: 14, fontWeight: 600 }}>iCal URL</div>
              <div style={{ fontSize: 11, color: 'var(--ink-2)', fontFamily: 'monospace', marginTop: 2 }}>ical.booking.com/v1/...</div>
            </div>
            <Icon name="copy" size={18} color="#6B6560" />
          </div>
        </div>
        <button style={{ background: '#fff', border: '1px solid #B04A3F', color: '#B04A3F', borderRadius: 10, height: 48, fontSize: 14, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>Disconnect</button>
      </div>
    </div>
  </div>
);

window.Screen_CS1 = Screen_CS1;
window.Screen_CH1a = Screen_CH1a;
window.Screen_CH1b = Screen_CH1b;
window.Screen_CH1c = Screen_CH1c;
window.Screen_CH1d = Screen_CH1d;
