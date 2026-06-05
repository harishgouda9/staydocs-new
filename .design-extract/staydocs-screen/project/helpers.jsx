/* Screen registry - each screen is a function returning JSX inside <div className="sd-frame"> */

// Channel data
const CH = {
  airbnb: { color: '#C26660', name: 'Airbnb' },
  booking: { color: '#1E3D6B', name: 'Booking.com' },
  agoda: { color: '#D19238', name: 'Agoda' },
  mmt: { color: '#7A4A8A', name: 'MakeMyTrip' },
  direct: { color: '#3D9960', name: 'Direct' },
  manual: { color: '#8A8580', name: 'Walk-in' },
};

const ChannelPill = ({ ch, label }) => (
  <span className="sd-pill sd-channel-pill">
    <span className="sd-channel-dot" style={{ background: CH[ch].color }} />
    {label || CH[ch].name}
  </span>
);

const Avatar = ({ letter, size = 40, bg = '#1F1D1B' }) => (
  <div style={{
    width: size, height: size, borderRadius: 999, background: bg, color: '#fff',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: size * 0.4, fontWeight: 600, flexShrink: 0
  }}>{letter}</div>
);

window.CH = CH;
window.ChannelPill = ChannelPill;
window.Avatar = Avatar;
