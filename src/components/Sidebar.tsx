import type { Page } from '../App';

interface Props {
  page: Page;
  onNavigate: (p: Page) => void;
  isAdmin: boolean;
}

const ITEMS: { id: Page; label: string; icon: string }[] = [
  { id: 'home', label: 'Bosh sahifa', icon: '🏠' },
  { id: 'battles', label: 'Janglar', icon: '⚔️' },
  { id: 'ranking', label: 'Reyting', icon: '📊' },
  { id: 'duels', label: 'Duellar', icon: '🤝' },
  { id: 'profile', label: 'Profil', icon: '👤' }
];

export function Sidebar({ page, onNavigate, isAdmin }: Props) {
  return (
    <aside className="sidebar">
      <div className="brand">
        <div className="brand-badge">P</div>
        <div className="brand-text">
          <span className="title">PUSHUP LEGENDS</span>
          <span className="slogan">O'ZINGNI YENG</span>
        </div>
      </div>
      {ITEMS.map((it) => (
        <button
          key={it.id}
          className={`nav-item ${page === it.id ? 'active' : ''}`}
          onClick={() => onNavigate(it.id)}
        >
          <span className="icon">{it.icon}</span>
          {it.label}
        </button>
      ))}
      <button
        className={`nav-item ${page === 'missions' ? 'active' : ''}`}
        onClick={() => onNavigate('missions')}
      >
        <span className="icon">🎯</span>
        Vazifalar
      </button>
      <button
        className={`nav-item ${page === 'achievements' ? 'active' : ''}`}
        onClick={() => onNavigate('achievements')}
      >
        <span className="icon">🏆</span>
        Yutuqlar
      </button>
      <div className="sidebar-spacer" />
      {isAdmin && (
        <button
          className={`nav-item ${page === 'admin' ? 'active' : ''}`}
          onClick={() => onNavigate('admin')}
        >
          <span className="icon">🛡️</span>
          Admin panel
        </button>
      )}
    </aside>
  );
}
