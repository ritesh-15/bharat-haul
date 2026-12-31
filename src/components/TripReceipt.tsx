import React from 'react';
import { Award, CheckCircle2, FileText, Truck, Wrench } from 'lucide-react';
import { formatINR, xpRequiredForLevel } from '../data/cargo';
import { useGameStore } from '../store/useGameStore';

export const TripReceipt: React.FC = () => {
  const receipt = useGameStore((s) => s.lastReceipt);
  const progress = useGameStore((s) => s.progress);
  const setScreen = useGameStore((s) => s.setScreen);
  const exitToMenu = useGameStore((s) => s.exitToMenu);

  if (!receipt) return null;

  const xpReq = xpRequiredForLevel(progress.level);
  const xpPct = Math.min(100, Math.round((progress.xp / xpReq) * 100));
  const fineEvents = receipt.challans.filter((c) => c.severity === 'fine');

  const mins = Math.floor(receipt.elapsedSec / 60);
  const secs = String(Math.round(receipt.elapsedSec % 60)).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/88 backdrop-blur-md flex items-center justify-center p-4 overflow-y-auto">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-amber-500/40 shadow-2xl overflow-hidden my-auto">
        <div className="highway-stripe h-2 w-full" />

        <div className="p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/20 border border-emerald-400/50 flex items-center justify-center">
                <CheckCircle2 className="w-6 h-6 text-emerald-400" />
              </div>
              <div>
                <div className="text-[10px] font-mono uppercase tracking-widest text-amber-400">
                  Bharat Haul • Consignment Invoice
                </div>
                <h2 className="font-display font-bold text-2xl text-white leading-tight">
                  Delivery Completed!
                </h2>
              </div>
            </div>
            <div className="text-right">
              <span className="text-[10px] font-mono uppercase text-slate-400">Time</span>
              <div className="font-mono font-bold text-slate-100">{mins}:{secs}</div>
            </div>
          </div>

          <div className="rounded-xl bg-slate-950/70 border border-slate-800 p-3 mb-4 flex items-center justify-between gap-2 text-xs">
            <div>
              <div className="font-semibold text-white">{receipt.contractTitle}</div>
              <div className="text-slate-400">{receipt.routeName} • {receipt.truckName}</div>
            </div>
            <span className="px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 font-mono font-bold text-[11px]">
              {receipt.parkingGrade} Park
            </span>
          </div>

          {/* Itemized Ledger */}
          <div className="space-y-1.5 text-sm border-y border-slate-800 py-3 mb-4 font-mono">
            <div className="flex justify-between text-slate-200">
              <span>Base Freight Payout</span>
              <span className="text-emerald-400">+{formatINR(receipt.basePayout)}</span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>On-Time Delivery Bonus</span>
              <span className={receipt.onTimeBonus > 0 ? 'text-emerald-400' : 'text-slate-500'}>
                +{formatINR(receipt.onTimeBonus)}
              </span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Zero-Challan Safe Driving Bonus</span>
              <span className={receipt.zeroChallanBonus > 0 ? 'text-emerald-400' : 'text-slate-500'}>
                +{formatINR(receipt.zeroChallanBonus)}
              </span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Precision Parking Bonus ({receipt.parkingGrade})</span>
              <span className="text-emerald-400">+{formatINR(receipt.precisionParkingBonus)}</span>
            </div>

            <div className="border-t border-slate-800/80 my-1.5" />

            <div className="flex justify-between text-slate-300">
              <span>E-Challans / Traffic Fines ({fineEvents.length})</span>
              <span className={receipt.finesDeduction > 0 ? 'text-red-400' : 'text-slate-500'}>
                −{formatINR(receipt.finesDeduction)}
              </span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>Cargo Damage ({100 - receipt.cargoHealthFinal}% loss)</span>
              <span className={receipt.cargoDamageDeduction > 0 ? 'text-red-400' : 'text-slate-500'}>
                −{formatINR(receipt.cargoDamageDeduction)}
              </span>
            </div>
            <div className="flex justify-between text-slate-300">
              <span>FASTag Highway Tolls</span>
              <span className={receipt.tollDeduction > 0 ? 'text-amber-300' : 'text-slate-500'}>
                −{formatINR(receipt.tollDeduction)}
              </span>
            </div>
          </div>

          {/* Net Payout */}
          <div className="flex items-center justify-between bg-slate-950/80 rounded-xl px-4 py-3 mb-4 border border-amber-500/30">
            <div>
              <div className="text-[10px] font-mono uppercase text-slate-400">Net Cash Earned</div>
              <div className="font-mono text-xs text-amber-300/90">Wallet: {formatINR(progress.cash)}</div>
            </div>
            <div className={`font-display font-bold text-3xl ${receipt.netCashEarned >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
              {receipt.netCashEarned >= 0 ? '+' : ''}
              {formatINR(receipt.netCashEarned)}
            </div>
          </div>

          {/* Driver XP & Level Bar */}
          <div className="mb-4">
            <div className="flex items-center justify-between text-xs mb-1">
              <span className="flex items-center gap-1.5 font-semibold text-amber-300">
                <Award className="w-4 h-4" />
                Driver Level {progress.level}
                {receipt.leveledUp && (
                  <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[10px] font-bold">
                    LEVEL UP!
                  </span>
                )}
              </span>
              <span className="font-mono text-slate-400">
                +{receipt.xpEarned + receipt.safeXpBonus} XP ({progress.xp}/{xpReq})
              </span>
            </div>
            <div className="h-2 bg-slate-800 rounded-full overflow-hidden">
              <div className="h-full bg-gradient-to-r from-amber-500 to-orange-400 transition-all" style={{ width: `${xpPct}%` }} />
            </div>
          </div>

          {/* Challan Breakdown List if any */}
          {fineEvents.length > 0 && (
            <div className="mb-4 max-h-24 overflow-y-auto rounded-lg bg-red-950/35 border border-red-500/25 p-2 text-[11px] font-mono text-red-200 space-y-1">
              <div className="flex items-center gap-1 font-bold text-red-300 mb-1">
                <FileText className="w-3.5 h-3.5" /> Issued E-Challans:
              </div>
              {fineEvents.map((ev) => (
                <div key={ev.id} className="flex justify-between gap-2">
                  <span className="truncate">{ev.reason}</span>
                  <span>−{formatINR(ev.amount)}</span>
                </div>
              ))}
            </div>
          )}

          {/* Action Buttons */}
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setScreen('freight')}
              className="py-2.5 px-4 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-display font-bold text-lg flex items-center justify-center gap-2 transition-colors"
            >
              <Truck className="w-5 h-5" />
              Next Contract
            </button>
            <button
              type="button"
              onClick={() => setScreen('garage')}
              className="py-2.5 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 text-slate-100 font-display font-bold text-lg flex items-center justify-center gap-2 transition-colors"
            >
              <Wrench className="w-5 h-5" />
              Return to Garage
            </button>
          </div>
          <button
            type="button"
            onClick={exitToMenu}
            className="w-full mt-2 py-1.5 text-xs text-slate-400 hover:text-slate-200 transition-colors"
          >
            Back to Career Dashboard
          </button>
        </div>
      </div>
    </div>
  );
};
