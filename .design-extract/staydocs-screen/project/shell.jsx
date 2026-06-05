/* Shared shell components - top bar, bottom nav, FAB */
const TopBar = ({ left, title, subtitle, right, onLeft, onRight }) => (
  <div className="sd-topbar">
    <button className="sd-iconbtn" onClick={onLeft}>{left}</button>
    <div className="center">
      <div className="title">{title}</div>
      {subtitle && <div className="subtitle">{subtitle}</div>}
    </div>
    {React.isValidElement(right) && right.type === 'div' ? (
      <div onClick={onRight}>{right}</div>
    ) : (
      <button className="sd-iconbtn" onClick={onRight}>{right}</button>
    )}
  </div>
);

const BottomNav = ({ active = 'today', showFab = true, onTab, onFab, onNav }) => {
  const tabs = [
    { key: 'today', icon: 'bookmark', label: 'Today' },
    { key: 'calendar', icon: 'calendar', label: 'Calendar' },
    { key: 'bookings', icon: 'calendar-check', label: 'Bookings' },
    { key: 'settings', icon: 'settings-2', label: 'Settings' },
  ];
  const left = tabs.slice(0, 2);
  const right = tabs.slice(2);
  const tabBtn = (t) => {
    const isActive = t.key === active;
    return (
      <button key={t.key} className={`tab ${isActive ? 'active' : ''}`} onClick={() => (onNav || onTab) && (onNav || onTab)(t.key)}>
        <div className={isActive ? 'pill' : ''}>
          <Icon name={t.icon} size={22} color={isActive ? '#C7923A' : '#A8A39C'} fill={isActive && t.icon === 'calendar' ? '#C7923A' : 'none'} />
        </div>
        <span className="label" style={{ color: isActive ? '#C7923A' : '#A8A39C' }}>{t.label}</span>
      </button>
    );
  };
  return (
    <nav className="sd-nav">
      {left.map(tabBtn)}
      <div style={{ width: 64, position: 'relative' }}>
        {showFab && (
          <button className="sd-fab" onClick={onFab}>
            <Icon name="plus" size={20} color="#fff" />
          </button>
        )}
      </div>
      {right.map(tabBtn)}
    </nav>
  );
};

window.TopBar = TopBar;
window.BottomNav = BottomNav;
