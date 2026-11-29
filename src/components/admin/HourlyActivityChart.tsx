import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import type { HourlyActivityBucket } from '../../types';

interface Props {
  buckets: HourlyActivityBucket[];
  totalOrders: number;
  totalRevenue: number;
  /** true when any part on the selected kiosk is below 70% */
  needsAttention: boolean;
}

const peso = (n: number) =>
  `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

/** "Extraction rate by hour" style card: cleaning cycles per 2-hour window. */
export const HourlyActivityChart: React.FC<Props> = ({ buckets, totalOrders, totalRevenue, needsAttention }) => {
  const max = Math.max(1, ...buckets.map((b) => b.orders));
  const peakIndex = buckets.reduce((best, b, i) => (b.orders > buckets[best].orders ? i : best), 0);
  const firstActive = buckets.findIndex((b) => b.orders > 0);
  const average = totalOrders > 0 ? totalRevenue / totalOrders : 0;

  return (
    <div className="flex h-full flex-col rounded-[24px] bg-white/80 p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="font-display text-[26px] font-semibold leading-tight tracking-tight text-[#111827] sm:text-[30px]">
            Cleaning cycles by period
          </h2>
          <p className="mt-1 text-xs text-[#6B7280]">
            Paid orders per 2-hour window across the fleet, to plan refills and maintenance around peak hours
          </p>
        </div>
        <span className="inline-flex items-center gap-2 rounded-xl bg-white px-3 py-1.5 text-xs font-medium text-[#374151] shadow-sm">
          <span className={`h-2.5 w-2.5 rounded-[4px] ${needsAttention ? 'bg-amber-500' : 'bg-[#5B6CF0]'}`} />
          {needsAttention ? 'Attention needed' : 'System nominal'}
        </span>
      </div>

      <div className="mt-6 grid flex-1 gap-6 sm:grid-cols-[150px_minmax(0,1fr)]">
        <div className="flex flex-col justify-end gap-3 sm:pb-8">
          <div>
            <p className="font-display text-5xl font-semibold leading-none tracking-tight text-[#111827]">
              {totalOrders}
              <span className="ml-1 text-lg font-medium">orders</span>
            </p>
            <p className="mt-1 text-xs text-[#6B7280]">{peso(totalRevenue)} revenue</p>
            <p className="text-[11px] text-[#9CA3AF]">avg {peso(Math.round(average))} per order</p>
          </div>
          <Link
            to="/admin/kiosks"
            className="inline-flex w-fit items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-xs font-medium text-[#111827] shadow-sm transition hover:shadow"
          >
            Manage Kiosks
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="flex h-[250px] gap-2 sm:gap-3" role="list" aria-label="Cleaning cycles per period">
          {buckets.map((b, i) => {
            // Leave headroom above the tallest bar for its value label
            const height = Math.max(4, (b.orders / max) * 82);
            const isPeak = i === peakIndex && b.orders > 0;
            const isFirst = i === firstActive && !isPeak;
            return (
              <div
                key={b.label}
                role="listitem"
                className="flex h-full min-w-0 flex-1 flex-col items-center"
                title={`${b.rangeLabel}: ${b.orders} orders, ${peso(b.revenue)}`}
              >
                <div className="relative w-full flex-1">
                  <div
                    className={`absolute inset-x-0 bottom-0 rounded-t-[6px] border-t-[3px] ${
                      isPeak
                        ? 'border-amber-500 bg-gradient-to-b from-[#F7E2C2] to-[#F5EFE6]/30'
                        : isFirst
                        ? 'border-[#5B6CF0] bg-gradient-to-b from-[#D9DDFB] to-[#EEF0FB]/30'
                        : 'border-white bg-gradient-to-b from-white to-white/25'
                    }`}
                    style={{ height: `${height}%` }}
                  >
                    <span className="absolute -top-7 left-1/2 -translate-x-1/2 text-sm font-semibold tabular-nums text-[#111827]">
                      {b.orders}
                    </span>
                  </div>
                </div>
                <span className="mt-2 text-[11px] text-[#9CA3AF]">{b.label}</span>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
