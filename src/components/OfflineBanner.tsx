import { useEffect, useState } from 'react';
import { isOnline, onConnectivityChange } from '../lib/offline';

export function OfflineBanner() {
  const [online, setOnline] = useState(isOnline());
  useEffect(() => {
    const off = onConnectivityChange(setOnline);
    return off;
  }, []);
  if (online) return null;
  return (
    <div className="banner banner-offline">
      <span>📡</span>
      Offlayn rejim — pushingiz saqlanadi, internet qaytganda sinxronlanadi.
    </div>
  );
}
