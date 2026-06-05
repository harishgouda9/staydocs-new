/* T1 Today (signed in), T2 Today (demo) */

const TodayCheckInCard = ({ name, room, nights, price, ch }) => (
  <div className="sd-card" style={{ padding: 14, marginBottom: 8 }}>
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start', marginBottom: 8 }}>
      <div>
        <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--ink)' }}>{name}</div>
        <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>{room} · {nights} · {price}</div>
      </div>
    </div>
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center' }}>
      <ChannelPill ch={ch} />
      <div style={{ display:'flex', gap: 8, alignItems:'center' }}>
        <Icon name="phone" size={16} color="#6B6560" />
        <Icon name="more-vertical" size={16} color="#6B6560" />
      </div>
    </div>
  </div>
);

const Stat = ({ label, value, color }) => (
  <div style={{ flex: 1 }}>
    <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--ink-3)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>{label}</div>
    <div style={{ fontSize: 18, fontWeight: 600, color: color || 'var(--ink)', fontVariantNumeric: 'tabular-nums', marginTop: 4 }}>{value}</div>
  </div>
);

const Screen_T1 = ({ go, demo = false }) => (
  <div className="sd-frame">
    <TopBar
      left={<Avatar letter="A" size={32} />}
      title="Aira – The Beach House"
      subtitle={demo ? "Demo property · Anjuna" : "Wed, 6 May 2026"}
      right={<div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <button onClick={(e) => { e.stopPropagation(); go && go('SY1'); }} style={{ width: 36, height: 36, borderRadius: 999, background: '#FFF4E3', border: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }} title="Sync calendars">
          <Icon name="refresh-cw" size={18} color="#C7923A" />
        </button>
        <button onClick={(e) => { e.stopPropagation(); go && go('N1'); }} style={{ width: 36, height: 36, borderRadius: 999, background: 'transparent', border: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', cursor: 'pointer' }}>
          <Icon name="bell" size={22} />
          <div style={{ position: 'absolute', top: 6, right: 8, width: 7, height: 7, borderRadius: 999, background: '#B04A3F', border: '1.5px solid #FBF9F6' }} />
        </button>
      </div>}
      onLeft={() => go && go('MP1')}
    />
    <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 96 }}>
      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {demo && (
          <div style={{ background: '#FFF4E3', border: '1px solid #E8C78A', borderRadius: 10, padding: 12, display: 'flex', alignItems: 'flex-start', gap: 10 }}>
            <Icon name="info" size={16} color="#C7923A" />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 13, fontWeight: 600 }}>You're in demo mode</div>
              <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>Sign in to save your bookings. Demo data resets every 24 hours.</div>
            </div>
            <button onClick={() => go && go('M1')} style={{ background: '#1F1D1B', color: '#fff', border: 0, borderRadius: 999, padding: '8px 14px', fontSize: 12, fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer' }}>Sign in</button>
          </div>
        )}

        <div style={{ background: '#EDF2EE', borderRadius: 14, padding: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-2)' }}>Good morning, Hari</div>
          <div style={{ fontSize: 22, fontWeight: 600, color: 'var(--ink)', marginTop: 6, lineHeight: 1.25 }}>3 check-ins · 2 check-outs today</div>
        </div>

        <div>
          <div style={{ display:'flex', alignItems:'center', gap: 8, marginBottom: 8 }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Check-ins</div>
            <span className="sd-count-chip">3</span>
          </div>
          <TodayCheckInCard name={demo ? "Sample Booking 1" : "Priya Sharma"} room="Deluxe 101" nights="2 nights" price="₹6,800" ch="airbnb" />
          <TodayCheckInCard name={demo ? "Demo Guest" : "Rahul Mehta"} room="Suite 204" nights="3 nights" price="₹14,400" ch="booking" />
          <TodayCheckInCard name={demo ? "Sample Booking 2" : "Maya Iyer"} room="Deluxe 102" nights="1 night" price="₹3,400" ch="direct" />
        </div>

        <div>
          <div style={{ display:'flex', alignItems:'center', gap: 8, marginBottom: 8 }}>
            <div style={{ fontSize: 14, fontWeight: 600 }}>Check-outs</div>
            <span className="sd-count-chip">2</span>
          </div>
          <TodayCheckInCard name={demo ? "Sample Booking 3" : "Arjun Kapoor"} room="Deluxe 103" nights="2 nights" price="₹6,400" ch="agoda" />
          <TodayCheckInCard name={demo ? "Demo Guest 2" : "Neha Verma"} room="Suite 205" nights="4 nights" price="₹16,800" ch="mmt" />
        </div>

        <div className="sd-card" style={{ padding: 16, display: 'flex', gap: 12 }}>
          <Stat label="Occupancy" value="67%" />
          <Stat label="Revenue today" value="₹12,400" />
          <Stat label="Pending" value="₹3,200" color="#B04A3F" />
        </div>
      </div>
    </div>
    <BottomNav active="today" onNav={(k) => go && go(k === 'calendar' ? 'C1' : k === 'bookings' ? 'B1' : k === 'settings' ? 'SE1' : 'T1')} onFab={() => go && go('S1')} />
  </div>
);

window.Screen_T1 = Screen_T1;
