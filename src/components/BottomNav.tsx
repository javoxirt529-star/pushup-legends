import type { Page } from '../App';

interface Props {
  page: Page;
  onNavigate: (p: Page) => void;
}

const ITEMS: { id: Page; label: string; icon: string }[] = [
  { id: 'home', label: 'Bosh', icon: '🏠' },
  { id: 'battles', label: 'Jang', icon: '⚔️' },
  { id: 'ranking', label: 'Reyting', icon: '📊' },
  { id: 'duels', label: 'Duel', icon: '🤝' },
  { id: 'shop', label: "Do'kon", icon: '🛒' },
  { id: 'profile', label: 'Profil', icon: '👤' }
];

export function BottomNav({ page, onNavigate }: Props) {
  return (
    <nav className="bottom-nav">
      <div className="bottom-nav-inner">
        {ITEMS.map((it) => (
          <button
            key={it.id}
            className={`bn-item ${page === it.id ? 'active' : ''}`}
            onClick={() => onNavigate(it.id)}
          >
            <span className="icon">{it.icon}</span>
            <span>{it.label}</span>
          </button>
        ))}
      </div>
    </nav>
  );
}
