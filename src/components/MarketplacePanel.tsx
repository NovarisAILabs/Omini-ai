import React, { useMemo, useState } from 'react';
import { Box, Check, Search, ShoppingBag, X } from 'lucide-react';
import type { AssetCategory, MarketListing, TradeTransaction } from '../lib/types';
import { AssetTurntable } from './AssetTurntable';

const FILTERS: Array<'All' | AssetCategory> = ['All', 'Mechs', 'Architecture', 'Vehicles', 'Props', 'NPCs'];

interface MarketplacePanelProps {
  listings: MarketListing[];
  transactions: TradeTransaction[];
  credits: number;
  isSignedIn: boolean;
  currentUid: string | null;
  onRequestSignIn: () => void;
  onBuyListing: (listing: MarketListing) => Promise<void>;
  onCancelListing: (listing: MarketListing) => Promise<void>;
  onSpawnListing: (listing: MarketListing) => void;
  onClose: () => void;
}

export const MarketplacePanel: React.FC<MarketplacePanelProps> = ({
  listings,
  transactions,
  credits,
  isSignedIn,
  currentUid,
  onRequestSignIn,
  onBuyListing,
  onCancelListing,
  onSpawnListing,
  onClose,
}) => {
  const [filter, setFilter] = useState<'All' | AssetCategory>('All');
  const [search, setSearch] = useState('');
  const [inspecting, setInspecting] = useState<MarketListing | null>(null);
  const [showLedger, setShowLedger] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const visibleListings = useMemo(() => {
    const q = search.trim().toLowerCase();
    return listings.filter((l) => {
      if (filter !== 'All' && l.category !== filter) return false;
      if (q && !l.title.toLowerCase().includes(q) && !l.description.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [listings, filter, search]);

  const handleBuy = async (listing: MarketListing) => {
    if (!isSignedIn) {
      onRequestSignIn();
      return;
    }
    setBusyId(listing.listingId);
    setFeedback(null);
    try {
      await onBuyListing(listing);
      setFeedback({ kind: 'ok', text: `Purchased "${listing.title}" and added it to your library.` });
      setInspecting(null);
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Transaction failed.' });
    } finally {
      setBusyId(null);
    }
  };

  const handleCancel = async (listing: MarketListing) => {
    setBusyId(listing.listingId);
    setFeedback(null);
    try {
      await onCancelListing(listing);
      setFeedback({ kind: 'ok', text: `Removed "${listing.title}" from the marketplace.` });
      setInspecting(null);
    } catch (err) {
      setFeedback({ kind: 'err', text: err instanceof Error ? err.message : 'Could not cancel listing.' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="fixed inset-x-0 bottom-0 top-14 z-30 flex items-center justify-center bg-black/65 p-4 md:p-8">
      <div className="flex max-h-full w-full max-w-6xl flex-col overflow-hidden rounded-xl border border-white/10 bg-[#101318] shadow-2xl">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-white/8 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-white">Asset Marketplace</h2>
            <p className="text-xs text-slate-400">Trade custom 3D creations in real time with atomic ledger settlement.</p>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-white/10 bg-[#090B0E] px-3.5 py-1.5 text-xs">
              <span className="text-slate-400">Balance: </span>
              <span className="font-mono font-semibold text-[#F2B854] tabular-nums">
                {isSignedIn ? `${credits.toLocaleString()} CR` : 'Sign in'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setShowLedger((v) => !v)}
              className="whitespace-nowrap rounded-lg border border-white/12 bg-[#161B23] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-white/25"
            >
              {showLedger ? 'Browse Listings' : 'Trade Ledger'}
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Marketplace"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:border-white/25 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {feedback && (
            <div
              className={`mb-4 flex items-center gap-2 rounded-lg border px-4 py-2.5 text-xs ${
                feedback.kind === 'ok'
                  ? 'border-[#D99B38]/40 bg-[#D99B38]/12 text-[#F5C976]'
                  : 'border-red-500/35 bg-red-500/12 text-red-200'
              }`}
            >
              {feedback.kind === 'ok' && <Check className="h-4 w-4 shrink-0" />}
              {feedback.text}
            </div>
          )}

          {showLedger ? (
            <div>
              <h3 className="mb-3 font-display text-sm font-semibold text-white">Verified Transactions</h3>
              {transactions.length === 0 ? (
                <p className="rounded-lg border border-white/8 bg-[#0B0E14] px-4 py-6 text-xs text-slate-400">
                  {isSignedIn ? 'No completed trades yet.' : 'Sign in to view your marketplace receipts.'}
                </p>
              ) : (
                <div className="overflow-x-auto rounded-lg border border-white/8">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-white/8 bg-[#151921] text-slate-400">
                      <tr>
                        <th className="px-4 py-2.5 font-medium">Asset</th>
                        <th className="px-4 py-2.5 font-medium">Type</th>
                        <th className="px-4 py-2.5 text-right font-medium">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/6">
                      {transactions.map((tx) => {
                        const isBuyer = tx.buyerId === currentUid;
                        return (
                          <tr key={tx.txId} className="bg-[#0E1117]">
                            <td className="px-4 py-3 font-medium text-white">{tx.assetTitle}</td>
                            <td className="px-4 py-3 text-slate-300">{isBuyer ? 'Purchased' : 'Sold'}</td>
                            <td className={`px-4 py-3 text-right font-mono tabular-nums ${isBuyer ? 'text-slate-200' : 'text-emerald-300'}`}>
                              {isBuyer ? '-' : '+'}{tx.priceCredits.toLocaleString()} CR
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          ) : (
            <>
              {/* Filters + Search */}
              <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1 rounded-lg bg-[#090B0E] p-1">
                  {FILTERS.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setFilter(cat)}
                      className={`whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors ${
                        filter === cat ? 'bg-[#1D222B] text-[#F2B854]' : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search 3D assets…"
                    className="w-full rounded-lg border border-white/10 bg-[#090B0E] py-1.5 pl-9 pr-3 text-xs text-white placeholder-slate-500 focus:border-[#D99B38] focus:outline-none"
                  />
                </div>
              </div>

              {/* Grid */}
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                {visibleListings.map((item) => {
                  const isMine = currentUid && item.sellerId === currentUid;
                  return (
                    <div
                      key={item.listingId}
                      className="flex flex-col overflow-hidden rounded-xl border border-white/8 bg-[#141820] transition-colors hover:border-white/20"
                    >
                      <button
                        type="button"
                        onClick={() => setInspecting(item)}
                        className="relative aspect-[4/3] w-full overflow-hidden bg-[#0B0E14] text-left"
                      >
                        {item.thumbnailUrl ? (
                          <img
                            src={item.thumbnailUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover transition-transform duration-300 hover:scale-[1.03]"
                          />
                        ) : (
                          <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#1C212C] to-[#0B0E14]">
                            <Box className="h-8 w-8 text-[#D99B38]/80" />
                            <span className="mt-2 text-[11px] text-slate-400">3D Preview</span>
                          </div>
                        )}
                      </button>
                      <div className="flex flex-1 flex-col p-4">
                        <p className="text-[11px] text-slate-400">
                          {item.category} · {item.sellerName}
                        </p>
                        <h3 className="mt-1 font-display text-sm font-semibold text-white">{item.title}</h3>
                        <p className="mt-1 line-clamp-2 flex-1 text-xs leading-relaxed text-slate-400">
                          {item.description}
                        </p>
                        <div className="mt-4 flex items-center justify-between gap-2 border-t border-white/6 pt-3">
                          <span className="font-mono text-sm font-semibold text-[#F2B854] tabular-nums">
                            {item.priceCredits} CR
                          </span>
                          {isMine ? (
                            <button
                              type="button"
                              disabled={busyId === item.listingId}
                              onClick={() => handleCancel(item)}
                              className="whitespace-nowrap rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-red-400/50 hover:text-red-200"
                            >
                              Delist
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={busyId === item.listingId}
                              onClick={() => handleBuy(item)}
                              className="inline-flex items-center gap-1 whitespace-nowrap rounded-lg bg-[#D99B38] px-3 py-1.5 text-xs font-semibold text-[#0B0D11] hover:bg-[#E5AA4B] disabled:opacity-60"
                            >
                              <ShoppingBag className="h-3 w-3" />
                              {busyId === item.listingId ? 'Buying…' : 'Buy'}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              {visibleListings.length === 0 && (
                <p className="py-12 text-center text-sm text-slate-400">
                  No marketplace assets match your search.
                </p>
              )}
            </>
          )}
        </div>
      </div>

      {/* Live 3D Asset Inspector Modal */}
      {inspecting && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4">
          <div className="w-full max-w-xl overflow-hidden rounded-xl border border-white/12 bg-[#12161D] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/8 px-5 py-3.5">
              <div>
                <h3 className="font-display text-base font-semibold text-white">{inspecting.title}</h3>
                <p className="text-xs text-slate-400">
                  {inspecting.category} · {inspecting.sellerName} · {inspecting.parts.length} parts
                </p>
              </div>
              <button
                type="button"
                onClick={() => setInspecting(null)}
                aria-label="Close inspector"
                className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 text-slate-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5">
              <AssetTurntable parts={inspecting.parts} className="h-72 w-full border border-white/8" />
              <p className="mt-4 text-xs leading-relaxed text-slate-300">{inspecting.description}</p>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono text-base font-semibold text-[#F2B854] tabular-nums">
                  {inspecting.priceCredits} CR
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onSpawnListing(inspecting);
                      setInspecting(null);
                      onClose();
                    }}
                    className="whitespace-nowrap rounded-lg border border-white/15 bg-[#191E28] px-3.5 py-2 text-xs font-medium text-white hover:border-white/30"
                  >
                    Preview in World
                  </button>
                  <button
                    type="button"
                    disabled={busyId === inspecting.listingId}
                    onClick={() => handleBuy(inspecting)}
                    className="whitespace-nowrap rounded-lg bg-[#D99B38] px-4 py-2 text-xs font-semibold text-[#0B0D11] hover:bg-[#E5AA4B]"
                  >
                    {busyId === inspecting.listingId ? 'Purchasing…' : 'Purchase Asset'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
