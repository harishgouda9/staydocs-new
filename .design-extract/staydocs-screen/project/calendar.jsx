/* Calendar cell utility for C2 states */
const Cell = ({ state = 'available', day, price, channel, avatar, isToday, todayDot, dashed }) => {
  const channelColors = {
    airbnb: '#C26660', booking: '#1E3D6B', agoda: '#D19238',
    mmt: '#7A4A8A', direct: '#3D9960', manual: '#8A8580'
  };
  const ch = channel ? channelColors[channel] : null;

  let cls = 'sd-cell';
  if (state === 'past') cls += ' past';
  else if (state === 'past-booked') cls += ' past';
  else if (state === 'booked') cls += ' booked';
  else if (state === 'today') cls += ' today';
  else if (state === 'selected') cls += ' selected';

  const numEl = (
    state === 'today'
      ? <div className="num-wrap"><span className="num">{day}</span></div>
      : <span className="num">{day}</span>
  );

  return (
    <div className={cls} style={dashed ? { boxShadow: 'inset 0 0 0 1px rgba(255,255,255,0.30)' } : {}}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        {numEl}
        {avatar && (
          <div className="avatar" style={{
            background: state === 'past-booked' ? `${ch}66` : ch,
            opacity: 1
          }}>{avatar}</div>
        )}
      </div>
      {price && state !== 'past' && state !== 'past-booked' && state !== 'booked' && (
        <span className="price">{price}</span>
      )}
      {todayDot && (
        <div style={{
          position: 'absolute', bottom: 2, left: '50%', transform: 'translateX(-50%)',
          width: 4, height: 4, borderRadius: 999, background: '#4A7C59'
        }} />
      )}
      {ch && (state === 'past-booked' || state === 'booked') && (
        <div className="stripe" style={{
          background: ch,
          opacity: state === 'past-booked' ? 0.4 : 1
        }} />
      )}
    </div>
  );
};

window.Cell = Cell;

/* April 2026 sample data, today = Apr 23 */
const monthGrid = (selectedDays = [], opts = {}) => {
  const cells = [];
  // March 30, 31 to align (Apr 1 is a Wednesday)
  cells.push({ day: 30, state: 'past', month: 'Mar' });
  cells.push({ day: 31, state: 'past', month: 'Mar' });
  // April
  const aprData = [
    { d: 1, state: 'past' },
    { d: 2, state: 'past-booked', channel: 'booking', avatar: 'L' },
    { d: 3, state: 'past-booked', channel: 'booking' },
    { d: 4, state: 'past-booked', channel: 'booking' },
    { d: 5, state: 'past' }, { d: 6, state: 'past' }, { d: 7, state: 'past' },
    { d: 8, state: 'past-booked', channel: 'airbnb', avatar: 'P' },
    { d: 9, state: 'past-booked', channel: 'airbnb' },
    { d: 10, state: 'past-booked', channel: 'airbnb' },
    { d: 11, state: 'past' }, { d: 12, state: 'past' }, { d: 13, state: 'past' }, { d: 14, state: 'past' },
    { d: 15, state: 'past-booked', channel: 'direct', avatar: 'R' },
    { d: 16, state: 'past-booked', channel: 'direct' },
    { d: 17, state: 'past-booked', channel: 'direct' },
    { d: 18, state: 'past' }, { d: 19, state: 'past' }, { d: 20, state: 'past' }, { d: 21, state: 'past' }, { d: 22, state: 'past' },
    { d: 23, state: 'today', price: '₹3K' },
    { d: 24, state: 'available', price: '₹3K' },
    { d: 25, state: 'available', price: '₹3.4K' },
    { d: 26, state: 'available', price: '₹3.4K' },
    { d: 27, state: 'available', price: '₹3K' },
    { d: 28, state: 'booked', channel: 'airbnb', avatar: 'D' },
    { d: 29, state: 'booked', channel: 'airbnb' },
    { d: 30, state: 'booked', channel: 'airbnb' },
  ];
  return aprData.map(c => {
    let state = c.state;
    let todayDot = false;
    if (selectedDays.includes(c.d)) {
      state = 'selected';
      if (c.d === 23) todayDot = true;
    }
    return { ...c, state, todayDot };
  });
};

window.monthGrid = monthGrid;
