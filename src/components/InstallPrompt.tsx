import { useEffect, useState } from 'react';

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

export function InstallPrompt() {
  const [ev, setEv] = useState<BIPEvent | null>(null);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setEv(e as BIPEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!ev || dismissed) return null;

  return (
    <div className="banner banner-install">
      <span>📱</span>
      Ilovani telefoningizga o'rnating — oflayn ishlaydi!
      <button
        className="btn btn-sm btn-primary"
        onClick={async () => {
          try {
            await ev.prompt();
            await ev.userChoice;
          } catch {
            // ignore
          }
          setEv(null);
        }}
      >
        O'rnatish
      </button>
      <button className="btn btn-sm btn-ghost" onClick={() => setDismissed(true)}>
        Keyin
      </button>
    </div>
  );
}
