/* C1 Calendars list, C2 four states, C3 Gantt, Y1 Year */

const MiniWeek = ({ today = 23 }) => {
  const days = [
    { d: 21, state: 'past' }, { d: 22, state: 'past' },
    { d: 23, state: 'today' }, { d: 24, state: 'available' },
    { d: 25, state: 'booked', ch: 'airbnb' },
    { d: 26, state: 'booked', ch: 'airbnb' },
    { d: 27, state: 'available' },
  ];
  return (
    <div style={{ display: 'flex', gap: 6, marginTop: 12 }}>
      {days.map((d, i) => {
        let bg = '#fff', border = '1px solid #EBE8E3', textColor = '#1F1D1B', strike = false, stripe = null;
        if (d.state === 'past') { bg = '#ECEAE6'; border = 'none'; textColor = 'rgba(31,29,27,0.45)'; }
        if (d.state === 'today') { bg = '#D9EADD'; border = '2px solid #4A7C59'; }
        if (d.state === 'booked') { bg = '#FBEEE0'; border = 'none'; textColor = '#6B6560'; strike = true; stripe = CH[d.ch].color; }
        return (
          <div key={i} style={{ width: 36, height: 36, borderRadius: 6, background: bg, border, position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
            <span style={{ fontSize: 12, fontWeight: d.state === 'today' ? 600 : 500, color: textColor, textDecoration: strike ? 'line-through' : 'none', textDecorationThickness: 1.5 }}>{d.d}</span>
            {stripe && <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 3, background: stripe }} />}
          </div>
        );
      })}
    </div>
  );
};

const RoomCard = ({ name, status, statusColor, nextLine, onClick }) => (
  <div className="sd-card" style={{ padding: 14, cursor: 'pointer' }} onClick={onClick}>
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
      <div style={{ fontSize: 16, fontWeight: 600 }}>{name}</div>
      <span className="sd-count-chip" style={{ color: statusColor || 'var(--ink-2)' }}>{status}</span>
    </div>
    <MiniWeek />
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 10 }}>
      <span style={{ fontSize: 12, color: 'var(--ink-2)' }}>{nextLine}</span>
      <Icon name="chevron-right" size={16} color="#A8A39C" />
    </div>
  </div>
);

const Screen_C1 = ({ go }) => (
  <div className="sd-frame">
    <TopBar
      left={<Avatar letter="A" size={32} />}
      title="Calendars"
      right={<Icon name="filter" size={24} />}
    />
    <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 96 }}>
      <div style={{ padding: '0 16px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <div className="sd-section-h">Aira – The Beach House</div>
          <span className="sd-count-chip">4 rooms</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <RoomCard name="Deluxe 101" status="8 booked" nextLine="Next check-in: Tomorrow, 2 PM" onClick={() => go('C2A')} />
          <RoomCard name="Deluxe 102" status="Available" statusColor="#4A7C59" nextLine="Next check-in: Fri, 8 May" onClick={() => go('C2A')} />
          <RoomCard name="Suite 204" status="6 booked" nextLine="Next check-in: Today, 4 PM" onClick={() => go('C2A')} />
          <RoomCard name="Suite 205" status="3 booked" nextLine="Currently occupied · checkout 11 AM" onClick={() => go('C2A')} />
        </div>
      </div>
    </div>
    <BottomNav active="calendar" onNav={(k) => go(k === 'today' ? 'T1' : k === 'bookings' ? 'B1' : k === 'settings' ? 'SE1' : 'C1')} onFab={() => go('S1')} />
  </div>
);

/* C2 grid renderer */
const C2Grid = ({ selected = [], today = 23 }) => {
  const cells = window.monthGrid(selected);
  // Apr 1 = Wed (col 3, 0-indexed: M=0,T=1,W=2). Pad with 2 empty cells.
  return (
    <div style={{ paddingTop: 100, paddingBottom: 120, paddingLeft: 3, paddingRight: 3 }}>
      <div style={{ padding: '8px 16px', fontSize: 14, fontWeight: 600 }}>April 2026</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 44px)', gap: 6, justifyContent: 'center' }}>
        <div /><div />
        {cells.map((c, i) => (
          <Cell key={i} day={c.d} state={c.state} price={c.price} channel={c.channel} avatar={c.avatar} todayDot={c.todayDot} />
        ))}
      </div>
      <div style={{ padding: '16px 16px 8px', fontSize: 14, fontWeight: 600 }}>May 2026</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 44px)', gap: 6, justifyContent: 'center', opacity: 0.6 }}>
        <div /><div /><div /><div />
        {[1,2,3,4,5,6,7].map(d => (
          <div key={d} className="sd-cell">
            <span className="num">{d}</span>
            <span className="price">₹3K</span>
          </div>
        ))}
      </div>
    </div>
  );
};

const C2Shell = ({ children, showFab = true, go }) => (
  <div className="sd-frame">
    <TopBar
      left={<Icon name="chevron-left" size={24} />}
      title="Deluxe 101"
      subtitle="April 2026"
      right={<Icon name="sliders-horizontal" size={24} />}
      onLeft={() => go('C1')}
    />
    {/* Day strip */}
    <div style={{
      position: 'absolute', top: 56, left: 0, width: 390, height: 36,
      background: 'rgba(251,249,246,0.95)', backdropFilter: 'blur(8px)',
      borderBottom: '1px solid #EBE8E3',
      display: 'flex', justifyContent: 'center', alignItems: 'center',
      padding: '0 3px', gap: 6, zIndex: 40,
    }}>
      {['M','T','W','T','F','S','S'].map((l, i) => (
        <div key={i} style={{ width: 44, textAlign: 'center', fontSize: 11, fontWeight: 600, letterSpacing: '0.05em', color: '#A8A39C' }}>{l}</div>
      ))}
    </div>
    <div className="sd-scroll">
      {children}
    </div>
    <BottomNav active="calendar" showFab={showFab} onNav={(k) => go(k === 'today' ? 'T1' : k === 'bookings' ? 'B1' : k === 'settings' ? 'SE1' : 'C1')} onFab={() => go('S1')} />
  </div>
);

const ScrollToToday = ({ bottom = 104 }) => (
  <button style={{
    position: 'absolute', bottom, right: 16, width: 40, height: 40, borderRadius: 999,
    background: '#fff', border: '1px solid #EBE8E3', boxShadow: '0 2px 6px rgba(31,29,27,0.06)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', zIndex: 35,
  }}>
    <Icon name="arrow-up" size={18} color="#1F1D1B" />
  </button>
);

const ActionPanel = ({ children, height = 140 }) => (
  <div style={{
    position: 'absolute', bottom: 88, left: 0, width: 390, height,
    background: '#FBF9F6', padding: 16, zIndex: 35, boxSizing: 'border-box',
  }}>
    {children}
  </div>
);

const SelectionPill = ({ text, onClose }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
    <span style={{ display: 'inline-flex', alignItems: 'center', background: '#1F1D1B', color: '#fff', borderRadius: 999, padding: '8px 14px', fontSize: 13, fontWeight: 600 }}>{text}</span>
    <button onClick={onClose} style={{ width: 32, height: 32, borderRadius: 999, background: '#F4F1EC', display: 'flex', alignItems: 'center', justifyContent: 'center', border: 0, cursor: 'pointer' }}>
      <Icon name="x" size={16} color="#1F1D1B" />
    </button>
  </div>
);

const DarkCard = ({ height = 90, children }) => (
  <div style={{ flex: 1, height, borderRadius: 14, background: '#1F1D1B', padding: 14, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
    {children}
  </div>
);

const Toggle = ({ on = true, blocked = false }) => {
  // 'on' = available (white circle on left with check)
  // blocked = white circle on right with x
  const right = blocked || !on;
  return (
    <div style={{ width: 56, height: 28, borderRadius: 999, background: 'rgba(255,255,255,0.10)', display: 'flex', alignItems: 'center', padding: 3, position: 'relative' }}>
      {!right && <div style={{ width: 22, height: 22, borderRadius: 999, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={12} color="#1F1D1B" /></div>}
      {!right && <div style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)' }}><Icon name="x" size={12} color="rgba(255,255,255,0.40)" /></div>}
      {right && <div style={{ position: 'absolute', left: 8, top: '50%', transform: 'translateY(-50%)' }}><Icon name="check" size={12} color="rgba(255,255,255,0.40)" /></div>}
      {right && <div style={{ width: 22, height: 22, borderRadius: 999, background: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', marginLeft: 'auto' }}><Icon name="x" size={12} color="#1F1D1B" /></div>}
    </div>
  );
};

const Screen_C2A = ({ go }) => (
  <C2Shell go={go}>
    <C2Grid selected={[]} />
  </C2Shell>
);

const Screen_C2B = ({ go }) => (
  <C2Shell go={go} showFab={false}>
    <C2Grid selected={[24]} />
    <ScrollToToday bottom={228} />
    <ActionPanel height={140}>
      <SelectionPill text="24 Apr" onClose={() => go('C2A')} />
      <div style={{ display: 'flex', gap: 10 }}>
        <DarkCard height={90}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ color: '#fff', fontSize: 12, fontWeight: 500 }}>Available</span>
            <span style={{ width: 8, height: 8, borderRadius: 999, background: '#4A7C59' }} />
          </div>
          <Toggle on={true} blocked={false} />
        </DarkCard>
        <DarkCard height={90}>
          <span style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,0.65)' }}>Price per night</span>
          <div style={{ fontSize: 22, fontWeight: 600, color: '#fff', fontVariantNumeric: 'tabular-nums' }}>₹3,400</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: '#fff', fontSize: 12, fontWeight: 500 }}>Custom settings</span>
            <Icon name="plus" size={14} color="#fff" />
          </div>
        </DarkCard>
      </div>
    </ActionPanel>
  </C2Shell>
);

const Screen_C2C = ({ go }) => (
  <C2Shell go={go} showFab={false}>
    <C2Grid selected={[24]} />
    <ScrollToToday bottom={248} />
    <ActionPanel height={160}>
      <SelectionPill text="24 Apr" onClose={() => go('C2A')} />
      <div style={{ display: 'flex', gap: 10 }}>
        <DarkCard height={110}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ color: '#fff', fontSize: 12, fontWeight: 500 }}>Blocked by you</span>
            <span style={{ width: 8, height: 8, borderRadius: 999, background: '#B04A3F' }} />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Icon name="pencil" size={12} color="#fff" />
            <span style={{ color: '#fff', fontSize: 13, fontWeight: 500, textDecoration: 'underline' }}>Add a note</span>
          </div>
          <Toggle blocked={true} />
        </DarkCard>
        <DarkCard height={110}>
          <span style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,0.65)' }}>Price per night</span>
          <div style={{ fontSize: 22, fontWeight: 600, color: '#fff', fontVariantNumeric: 'tabular-nums' }}>₹3,400</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: '#fff', fontSize: 12, fontWeight: 500 }}>Custom settings</span>
            <Icon name="plus" size={14} color="#fff" />
          </div>
        </DarkCard>
      </div>
    </ActionPanel>
  </C2Shell>
);

const Screen_C2D = ({ go }) => (
  <C2Shell go={go} showFab={false}>
    <C2Grid selected={[23, 24]} />
    <ScrollToToday bottom={268} />
    <ActionPanel height={180}>
      <SelectionPill text="2 nights" onClose={() => go('C2A')} />
      <div style={{ display: 'flex', gap: 10 }}>
        <DarkCard height={130}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ color: '#fff', fontSize: 12, fontWeight: 500 }}>Mixed availability</span>
            <span style={{ width: 8, height: 8, borderRadius: 999, background: '#C7923A' }} />
          </div>
          <div>
            <div style={{ color: 'rgba(255,255,255,0.65)', fontSize: 12 }}>1 night open</div>
            <div style={{ color: 'rgba(255,255,255,0.65)', fontSize: 12 }}>1 night blocked</div>
          </div>
          <span style={{ display: 'inline-flex', alignSelf: 'flex-start', alignItems: 'center', justifyContent: 'center', padding: '8px 18px', borderRadius: 999, background: 'rgba(255,255,255,0.10)', color: '#fff', fontSize: 13, fontWeight: 500 }}>Edit</span>
        </DarkCard>
        <DarkCard height={130}>
          <span style={{ fontSize: 12, fontWeight: 500, color: 'rgba(255,255,255,0.65)' }}>Price per night</span>
          <div style={{ fontSize: 18, fontWeight: 600, color: '#fff', fontVariantNumeric: 'tabular-nums' }}>₹3,018 – ₹3,380</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ color: '#fff', fontSize: 12, fontWeight: 500 }}>Custom settings</span>
            <Icon name="plus" size={14} color="#fff" />
          </div>
        </DarkCard>
      </div>
    </ActionPanel>
  </C2Shell>
);

/* C3 Gantt */
const Screen_C3 = ({ go }) => {
  const dates = Array.from({length: 14}, (_, i) => 23 + i);
  const today = 23;
  const rooms = [
    { name: 'Deluxe 101', cap: '2 guests', bookings: [{ start: 25, len: 3, name: 'Priya', ch: 'airbnb' }, { start: 30, len: 2, name: 'Aman', ch: 'booking' }] },
    { name: 'Deluxe 102', cap: '2 guests', bookings: [{ start: 24, len: 2, name: 'Rahul', ch: 'direct' }] },
    { name: 'Suite 204', cap: '4 guests', bookings: [{ start: 23, len: 4, name: 'Maya', ch: 'agoda' }, { start: 28, len: 3, name: 'Neha', ch: 'mmt' }] },
    { name: 'Suite 205', cap: '4 guests', bookings: [{ start: 26, len: 2, name: 'Arjun', ch: 'airbnb', tentative: true }] },
  ];
  const colW = 56, rowH = 64, leftW = 96;
  const formatDate = (d) => {
    const month = d > 30 ? 'May' : 'Apr';
    const day = d > 30 ? d - 30 : d;
    const wd = ['Thu','Fri','Sat','Sun','Mon','Tue','Wed'][(d - 23) % 7];
    return { wd, day };
  };
  return (
    <div className="sd-frame">
      <TopBar
        left={<Icon name="chevron-left" size={24} />}
        title="Gantt view"
        subtitle="Aira – The Beach House"
        right={<Icon name="sliders-horizontal" size={24} />}
        onLeft={() => go('C1')}
      />
      <div className="sd-scroll" style={{ paddingTop: 56, paddingBottom: 88 }}>
        <div style={{ display: 'flex', position: 'relative' }}>
          {/* Sticky left col */}
          <div style={{ position: 'sticky', left: 0, zIndex: 5, background: '#fff', width: leftW, flexShrink: 0, borderRight: '1px solid #EBE8E3' }}>
            <div style={{ height: 40, borderBottom: '1px solid #EBE8E3' }} />
            {rooms.map((r, i) => (
              <div key={i} style={{ height: rowH, padding: 12, borderBottom: '1px solid #EBE8E3' }}>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{r.name}</div>
                <div style={{ fontSize: 11, color: 'var(--ink-2)', marginTop: 2 }}>{r.cap}</div>
              </div>
            ))}
          </div>

          {/* Scrollable right */}
          <div style={{ overflowX: 'auto', flex: 1 }}>
            <div style={{ width: dates.length * colW, position: 'relative' }}>
              {/* Header */}
              <div style={{ display: 'flex', height: 40, borderBottom: '1px solid #EBE8E3', position: 'sticky', top: 0, background: '#FBF9F6', zIndex: 4 }}>
                {dates.map((d, i) => {
                  const { wd, day } = formatDate(d);
                  return (
                    <div key={i} style={{ width: colW, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', opacity: d < today ? 0.45 : 1 }}>
                      <span style={{ fontSize: 11, fontWeight: 500, textTransform: 'uppercase', color: '#A8A39C' }}>{wd}</span>
                      <span style={{ fontSize: 14, fontWeight: 600, color: '#1F1D1B' }}>
                        {d === today ? <span style={{ display: 'inline-flex', width: 22, height: 22, borderRadius: 999, border: '2px solid #4A7C59', alignItems: 'center', justifyContent: 'center' }}>{day}</span> : day}
                      </span>
                    </div>
                  );
                })}
              </div>
              {/* Today vertical line */}
              <div style={{ position: 'absolute', top: 40, bottom: 0, left: 0 * colW + colW / 2, width: 0, borderLeft: '2px dashed #4A7C59', zIndex: 1 }} />

              {/* Rows */}
              {rooms.map((r, ri) => (
                <div key={ri} style={{ display: 'flex', height: rowH, borderBottom: '1px solid #EBE8E3', position: 'relative' }}>
                  {dates.map((d, i) => (
                    <div key={i} style={{ width: colW, borderRight: '1px solid #EBE8E3', height: '100%' }} />
                  ))}
                  {r.bookings.map((b, bi) => {
                    const offset = (b.start - dates[0]) * colW;
                    return (
                      <div key={bi} style={{
                        position: 'absolute', top: 12, left: offset + 2, width: b.len * colW - 4, height: 40,
                        borderRadius: 6, background: b.tentative ? '#F4F1EC' : '#FBEEE0',
                        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                        padding: '0 8px', overflow: 'hidden'
                      }}>
                        <span style={{ fontSize: 12, fontWeight: 500, color: '#1F1D1B' }}>{b.name}</span>
                        <span style={{ fontSize: 11, color: 'var(--ink-2)' }}>{b.len}N</span>
                        <div style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 4, background: CH[b.ch].color }} />
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <BottomNav active="calendar" onNav={(k) => go(k === 'today' ? 'T1' : k === 'bookings' ? 'B1' : k === 'settings' ? 'SE1' : 'C1')} onFab={() => go('S1')} />
    </div>
  );
};

/* Y1 Year view */
const Screen_Y1 = ({ go }) => {
  const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  const occupancy = [82, 75, 68, 73, 67, 88, 92, 95, 71, 64, 78, 84];
  const currentMonth = 4; // May = index 4
  return (
    <div className="sd-frame">
      <TopBar
        left={<Icon name="chevron-left" size={24} />}
        title="Year view · Deluxe 101"
        right={<Icon name="filter" size={24} />}
        onLeft={() => go('C1')}
      />
      <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 96 }}>
        <div style={{ padding: '0 16px' }}>
          <div className="sd-card" style={{ padding: '12px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <Icon name="chevron-left" size={16} />
            <div style={{ fontSize: 18, fontWeight: 600 }}>2026</div>
            <Icon name="chevron-right" size={16} />
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 16 }}>
            {months.map((m, i) => {
              const occ = occupancy[i];
              const isCurrent = i === currentMonth;
              return (
                <div key={i} className="sd-card" style={{ padding: 10, border: isCurrent ? '1.5px solid #4A7C59' : '1px solid #EBE8E3' }}>
                  <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 6 }}>{m.slice(0,3)}</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 12px)', gap: 1 }}>
                    {Array.from({length: 35}).map((_, di) => {
                      const isPast = i < 4 || (i === 4 && di < 6);
                      const isToday = i === 4 && di === 6;
                      const isBooked = !isPast && Math.random() > (1 - occ/120);
                      let bg = '#fff';
                      if (isPast) bg = '#ECEAE6';
                      if (isBooked) bg = '#FBEEE0';
                      if (isToday) bg = '#4A7C59';
                      return <div key={di} style={{ width: 12, height: 12, borderRadius: 2, background: bg }} />;
                    })}
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--ink-2)', marginTop: 8 }}>
                    <span style={{ fontWeight: 600, color: 'var(--ink)' }}>{occ}%</span> booked
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <BottomNav active="calendar" onNav={(k) => go(k === 'today' ? 'T1' : k === 'bookings' ? 'B1' : k === 'settings' ? 'SE1' : 'C1')} onFab={() => go('S1')} />
    </div>
  );
};

window.Screen_C1 = Screen_C1;
window.Screen_C2A = Screen_C2A;
window.Screen_C2B = Screen_C2B;
window.Screen_C2C = Screen_C2C;
window.Screen_C2D = Screen_C2D;
window.Screen_C3 = Screen_C3;
window.Screen_Y1 = Screen_Y1;
