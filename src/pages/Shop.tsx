import { useEffect, useState } from 'react';
import type { Profile } from '../App';
import type { Wallet } from '../lib/wallet';
import {
  fetchShopCatalog,
  fetchMyItems,
  purchaseItem,
  equipItem,
  RARITY_COLORS,
  type ShopItem,
  type MyItems
} from '../lib/shop';
import { SkeletonPreview } from '../components/SkeletonPreview';
import { CurrencyIcon } from '../components/CurrencyIcon';
import { useToast } from '../components/Toast';
import { EmptyState } from '../components/EmptyState';

interface Props {
  profile: Profile;
  wallet: Wallet | null;
  refresh: () => Promise<void>;
}

type Tab = 'shop' | 'inventory';

export function Shop({ profile: _profile, wallet, refresh }: Props) {
  const toast = useToast();
  const [tab, setTab] = useState<Tab>('shop');
  const [catalog, setCatalog] = useState<ShopItem[]>([]);
  const [my, setMy] = useState<MyItems>({ owned: [], equipped: {} });
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  async function loadAll() {
    const [cat, items] = await Promise.all([fetchShopCatalog(), fetchMyItems()]);
    setCatalog(cat);
    setMy(items);
    setLoading(false);
  }

  useEffect(() => {
    loadAll();
  }, [wallet]);

  async function handleBuy(item: ShopItem) {
    setBusyId(item.id);
    try {
      const res = await purchaseItem(item.id);
      toast(`${item.name} sotib olindi!`, 'success', '🛒');
      if (item.price > 0) toast(`-${item.price} YADRO`, 'success', '💎');
      await loadAll();
      await refresh();
      void res;
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  }

  async function handleEquip(item: ShopItem) {
    setBusyId(item.id);
    try {
      await equipItem(item.id);
      toast(`${item.name} kiyildi!`, 'success', '✨');
      await loadAll();
    } catch (e) {
      toast((e as Error).message, 'error');
    } finally {
      setBusyId(null);
    }
  }

  const skins = catalog.filter((c) => c.kind === 'skeleton_skin');
  const balance = wallet?.balance ?? 0;
  const equippedSkinId = my.equipped['skeleton_skin'];

  const shown = tab === 'shop' ? skins : skins.filter((s) => my.owned.includes(s.id));

  return (
    <div className="page">
      <div className="page-head">
        <div className="page-title">🛒 Do'kon</div>
        <div className="page-sub">Kamera skeleti skinlari · Balans: {balance} YADRO</div>
      </div>

      <div className="tabs">
        <button className={`tab ${tab === 'shop' ? 'active' : ''}`} onClick={() => setTab('shop')}>Do'kon</button>
        <button className={`tab ${tab === 'inventory' ? 'active' : ''}`} onClick={() => setTab('inventory')}>Inventar ({my.owned.length})</button>
      </div>

      {loading ? (
        <EmptyState emoji="⏳" title="Yuklanmoqda..." />
      ) : shown.length === 0 ? (
        <EmptyState emoji="🎒" title="Inventar bo'sh" sub="Do'kondan skin sotib oling." />
      ) : (
        <div className="grid grid-auto">
          {shown.map((item) => {
            const owned = my.owned.includes(item.id);
            const equipped = equippedSkinId === item.id;
            const rarityColor = RARITY_COLORS[item.rarity] ?? '#a8988a';
            const canAfford = balance >= item.price;
            return (
              <div
                key={item.id}
                className="card hoverable"
                style={{ borderColor: rarityColor + '40', textAlign: 'center' }}
              >
                <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 8 }}>
                  <SkeletonPreview config={item.config} size={110} />
                </div>
                <div style={{ fontWeight: 800, fontSize: 14 }}>{item.name}</div>
                <div className="diff-badge" style={{ color: rarityColor, margin: '6px auto', display: 'inline-flex' }}>
                  {item.rarity}
                </div>
                <div className="tiny text-dim" style={{ minHeight: 32, marginBottom: 10 }}>{item.description}</div>

                {equipped ? (
                  <button className="btn btn-ghost btn-block btn-sm" disabled>KIYILGAN ✓</button>
                ) : owned ? (
                  <button
                    className="btn btn-primary btn-block btn-sm"
                    disabled={busyId === item.id}
                    onClick={() => handleEquip(item)}
                  >
                    {busyId === item.id ? '...' : 'KIYISH'}
                  </button>
                ) : (
                  <button
                    className="btn btn-primary btn-block btn-sm"
                    disabled={busyId === item.id || !canAfford}
                    onClick={() => handleBuy(item)}
                  >
                    {busyId === item.id ? '...' : (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        {item.price === 0 ? 'BEPUL' : <>{item.price} <CurrencyIcon size={14} /></>}
                      </span>
                    )}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="card mt-18 text-center">
        <div className="text-dim small">
          Skin kiyilgach, kamera skeleti shu rangda chiziladi. <b className="text-orange">OLOV RUHI</b> — bepul standart skin.
          Tanlangan skin boshqa qurilmada ham saqlanadi (bazadan).
        </div>
      </div>
    </div>
  );
}
