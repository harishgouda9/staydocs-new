/* B1 Bookings list, B2 Booking detail */

const BookingCard = ({ name, room, dates, nights, price, ch, status, onClick }) => {
  const statusClass = status === 'Confirmed' ? 'sd-status-confirmed' : status === 'Pending' ? 'sd-status-pending' : 'sd-status-cancelled';
  return (
    <div className="sd-card" style={{ padding: 14, marginBottom: 8, cursor: 'pointer' }} onClick={onClick}>
      <div style={{ display: 'flex', gap: 12 }}>
        <Avatar letter={name[0]} size={40} bg={CH[ch].color} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div style={{ fontSize: 15, fontWeight: 600 }}>{name}</div>
            <div style={{ fontSize: 14, fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{price}</div>
          </div>
          <div style={{ fontSize: 12, color: 'var(--ink-2)', marginTop: 2 }}>{room} · {dates} · {nights}</div>
          <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
            <ChannelPill ch={ch} />
            <span className={`sd-status-pill ${statusClass}`}>{status}</span>
          </div>
        </div>
      </div>
    </div>
  );
};

const Screen_B1 = ({ go }) => {
  const [filter, setFilter] = React.useState('All');
  const filters = ['All', 'Upcoming', 'Today', 'Past', 'Cancelled'];
  const data = [
    { name: 'Priya Sharma', room: 'Deluxe 101', dates: '8–10 May', nights: '2 nights', price: '₹6,800', ch: 'booking', status: 'Confirmed' },
    { name: 'Rahul Mehta', room: 'Suite 204', dates: '6–9 May', nights: '3 nights', price: '₹14,400', ch: 'airbnb', status: 'Confirmed' },
    { name: 'Maya Iyer', room: 'Deluxe 102', dates: '6–7 May', nights: '1 night', price: '₹3,400', ch: 'direct', status: 'Confirmed' },
    { name: 'Arjun Kapoor', room: 'Deluxe 103', dates: '4–6 May', nights: '2 nights', price: '₹6,400', ch: 'agoda', status: 'Pending' },
    { name: 'Neha Verma', room: 'Suite 205', dates: '2–6 May', nights: '4 nights', price: '₹16,800', ch: 'mmt', status: 'Confirmed' },
    { name: 'Sanjay Khanna', room: 'Deluxe 101', dates: '12–14 May', nights: '2 nights', price: '₹6,800', ch: 'airbnb', status: 'Confirmed' },
    { name: 'Tanya Roy', room: 'Suite 204', dates: '15–18 May', nights: '3 nights', price: '₹14,400', ch: 'manual', status: 'Cancelled' },
    { name: 'Karan Patel', room: 'Deluxe 102', dates: '20–22 May', nights: '2 nights', price: '₹6,800', ch: 'booking', status: 'Confirmed' },
  ];
  return (
    <div className="sd-frame">
      <TopBar left={<Icon name="menu" size={24} />} title="Bookings" subtitle="32 active" right={<Icon name="search" size={24} />} />
      {/* Filter chips */}
      <div style={{ position: 'absolute', top: 56, left: 0, width: 390, height: 48, background: 'var(--canvas)', borderBottom: '1px solid #EBE8E3', display: 'flex', alignItems: 'center', gap: 8, padding: '0 16px', overflowX: 'auto', zIndex: 40 }}>
        {filters.map(f => (
          <button key={f} onClick={() => setFilter(f)} style={{
            background: filter === f ? '#1F1D1B' : '#F4F1EC',
            color: filter === f ? '#fff' : '#6B6560',
            border: 0, borderRadius: 999, padding: '8px 14px', fontSize: 13, fontWeight: 500,
            fontFamily: 'inherit', cursor: 'pointer', whiteSpace: 'nowrap',
          }}>{f}</button>
        ))}
      </div>
      <div className="sd-scroll" style={{ paddingTop: 120, paddingBottom: 96 }}>
        <div style={{ padding: '0 16px' }}>
          {data.map((b, i) => <BookingCard key={i} {...b} onClick={() => go('B2')} />)}
        </div>
      </div>
      <BottomNav active="bookings" onNav={(k) => go(k === 'today' ? 'T1' : k === 'calendar' ? 'C1' : k === 'settings' ? 'SE1' : 'B1')} onFab={() => go('S1')} />
    </div>
  );
};

const DetailRow = ({ label, value, valueColor }) => (
  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid #EBE8E3' }}>
    <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-2)' }}>{label}</span>
    <span style={{ fontSize: 14, fontWeight: 600, color: valueColor || 'var(--ink)' }}>{value}</span>
  </div>
);

const Screen_B2 = ({ go }) => (
  <div className="sd-frame">
    <TopBar left={<Icon name="chevron-left" size={24} />} title="Booking" right={<Icon name="more-horizontal" size={24} />} onLeft={() => go('B1')} />
    <div className="sd-scroll" style={{ paddingTop: 72, paddingBottom: 32 }}>
      <div style={{ padding: '0 16px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* Hero */}
        <div className="sd-card" style={{ padding: 20 }}>
          <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
            <Avatar letter="P" size={56} bg="#1E3D6B" />
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 20, fontWeight: 600 }}>Priya Sharma</div>
              <div style={{ fontSize: 13, color: 'var(--ink-2)', marginTop: 2 }}>+91 98765 43210</div>
            </div>
          </div>
          <div style={{ marginTop: 16 }}>
            <span className="sd-status-pill sd-status-confirmed">Confirmed</span>
          </div>
        </div>

        {/* Stay details */}
        <div className="sd-card" style={{ padding: '4px 16px' }}>
          <DetailRow label="Room" value="Deluxe 101" />
          <DetailRow label="Check-in" value="Fri, 8 May · 2:00 PM" />
          <DetailRow label="Check-out" value="Sun, 10 May · 11:00 AM" />
          <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0' }}>
            <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--ink-2)' }}>Guests</span>
            <span style={{ fontSize: 14, fontWeight: 600 }}>2 adults</span>
          </div>
        </div>

        {/* Payment */}
        <div className="sd-card" style={{ padding: '4px 16px 16px' }}>
          <DetailRow label="Total" value="₹6,800" />
          <DetailRow label="Paid" value="₹3,400" />
          <DetailRow label="Balance" value="₹3,400" valueColor="#B04A3F" />
          <button className="sd-btn-sage" style={{ marginTop: 12 }}>Mark balance paid</button>
        </div>

        {/* Channel */}
        <div className="sd-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--ink-2)', marginBottom: 8 }}>Booking source</div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <ChannelPill ch="booking" />
            <span style={{ fontSize: 12, color: 'var(--ink-2)', fontFamily: 'monospace' }}>BDC-2HU8K91</span>
          </div>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', gap: 8 }}>
          {[
            { icon: 'pencil', label: 'Edit' },
            { icon: 'x', label: 'Cancel' },
            { icon: 'share-2', label: 'Share' },
          ].map((a, i) => (
            <button key={i} className="sd-btn-secondary" style={{ flex: 1, flexDirection: 'column', height: 64, gap: 4 }}>
              <Icon name={a.icon} size={16} />
              <span>{a.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  </div>
);

window.Screen_B1 = Screen_B1;
window.Screen_B2 = Screen_B2;
