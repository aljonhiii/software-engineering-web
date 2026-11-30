import React, { useState, useEffect, useCallback, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowUpRight, ShoppingBag, Users, Cpu, Mail } from 'lucide-react';
import { fetchAdminOverview } from '../../api/client';
import { AdminKiosk, AdminOverviewData, HourlyActivityBucket } from '../../types';
import { KioskMap } from '../../components/map/KioskMap';
import { ShoeCareStationStage } from '../../components/admin/ShoeCareStationStage';
import { HardwareHealthMatrix } from '../../components/admin/HardwareHealthMatrix';
import { HourlyActivityChart } from '../../components/admin/HourlyActivityChart';
import { PartsHealthLogCard } from '../../components/admin/PartsHealthLogCard';
import { ModulePortInspector } from '../../components/admin/ModulePortInspector';
import { getKioskParts } from '../../components/admin/hardware';
import { useAdminSocket } from '../../hooks/useAdminSocket';
import { useAdminRefresh, useAdminSearch } from '../../hooks/useAdminShell';

const EMPTY_BUCKETS: HourlyActivityBucket[] = [8, 10, 12, 14, 16, 18, 20].map((h) => ({
  label: `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'am' : 'pm'}`,
  rangeLabel: '',
  startHour: h,
  endHour: h + 2,
  orders: 0,
  revenue: 0,
}));

/** Apply a live machine:status payload (heartbeat or admin parts update) to a kiosk row. */
function mergeMachineStatus(k: AdminKiosk, p: any): AdminKiosk {
  return {
    ...k,
    status: p.status ?? k.status,
    doorLocked: p.doorLocked ?? k.doorLocked,
    currentOrderId: p.currentOrderId !== undefined ? p.currentOrderId : k.currentOrderId,
    currentActivity: p.currentActivity ?? k.currentActivity,
    lastHeartbeat: p.lastHeartbeat ?? k.lastHeartbeat,
    partsHealth: p.partsHealth ?? k.partsHealth,
    overallHealthPercent: p.overallHealthPercent ?? k.overallHealthPercent,
    disinfectantLevelPercent: p.disinfectantLevelPercent ?? k.disinfectantLevelPercent,
    deodorizerLevelPercent: p.deodorizerLevelPercent ?? k.deodorizerLevelPercent,
    waterLevelPercent: p.waterLevelPercent ?? k.waterLevelPercent,
    soapLevelPercent: p.soapLevelPercent ?? k.soapLevelPercent,
  };
}

export const AdminOverviewPage: React.FC = () => {
  const navigate = useNavigate();
  const [data, setData] = useState<AdminOverviewData | null>(null);
  const [selectedKioskId, setSelectedKioskId] = useState<string | null>(null);
  const [selectedPartKey, setSelectedPartKey] = useState<string | null>('disinfectantReservoir');
  // Part the machine stage is zoomed into (null = full machine)
  const [focusedPartKey, setFocusedPartKey] = useState<string | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetchAdminOverview();
      if (res.success && res.overview) {
        const kiosks = res.overview.kiosks;
        setData(res.overview);
        setSelectedKioskId((prev) => {
          if (prev && kiosks.some((k) => k.id === prev)) return prev;
          const firstWithCoords = kiosks.find((k) => k.hasValidCoordinates);
          return firstWithCoords?.id || kiosks[0]?.id || null;
        });
      }
    } catch (err: any) {
      setError(err.message || 'Could not load overview telemetry.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadOverview();
    return () => {
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
    };
  }, [loadOverview]);

  useAdminRefresh(loadOverview);

  /** Pin, matrix column or log row: select + zoom; the same part again zooms back out. */
  const handlePartClick = useCallback((key: string) => {
    setSelectedPartKey(key);
    setFocusedPartKey((current) => (current === key ? null : key));
  }, []);

  const resetZoom = useCallback(() => setFocusedPartKey(null), []);

  /** Switching kiosks (selector, map or search) always returns to the full machine. */
  const selectKiosk = useCallback((id: string) => {
    setSelectedKioskId(id);
    setFocusedPartKey(null);
  }, []);

  // Live updates: heartbeats patch the kiosk in place; new orders refresh totals (debounced)
  useAdminSocket({
    onMachineStatus: (payload) => {
      if (!payload?.id) return;
      setData((prev) =>
        prev ? { ...prev, kiosks: prev.kiosks.map((k) => (k.id === payload.id ? mergeMachineStatus(k, payload) : k)) } : prev
      );
    },
    onTransaction: () => {
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
      reloadTimer.current = setTimeout(() => {
        fetchAdminOverview()
          .then((res) => {
            if (res.success && res.overview) setData(res.overview);
          })
          .catch(() => {});
      }, 1200);
    },
  });

  // Header search: match a part, then a kiosk, else hand over to the Kiosks page
  useAdminSearch((query) => {
    const q = query.trim().toLowerCase();
    if (!q || !data) return;
    const kiosk = data.kiosks.find((k) => k.id === selectedKioskId) ?? data.kiosks[0];
    const part = getKioskParts(kiosk).find(
      (p) => p.name.toLowerCase().includes(q) || p.shortCode.toLowerCase() === q || p.key.toLowerCase().includes(q)
    );
    if (part) {
      setSelectedPartKey(part.key);
      setFocusedPartKey(part.key);
      return;
    }
    const match = data.kiosks.find((k) => k.id.toLowerCase().includes(q) || k.name.toLowerCase().includes(q));
    if (match) {
      selectKiosk(match.id);
      return;
    }
    navigate(`/admin/kiosks?q=${encodeURIComponent(query.trim())}`);
  });

  if (loading && !data) {
    return (
      <div className="flex h-72 items-center justify-center rounded-[24px] bg-white/70 text-xs text-neutral-500">
        Loading overview...
      </div>
    );
  }

  const kiosks = data?.kiosks || [];
  const selectedKiosk = kiosks.find((k) => k.id === selectedKioskId) ?? kiosks[0] ?? null;
  const needsAttention = getKioskParts(selectedKiosk).some((p) => p.healthPercent < 70);

  const updateKiosk = (updated: AdminKiosk) =>
    setData((prev) => (prev ? { ...prev, kiosks: prev.kiosks.map((k) => (k.id === updated.id ? { ...k, ...updated } : k)) } : prev));

  const totalUsers = data?.totalBuyers ?? 0;
  const totalOrders = data?.totalOrders ?? 0;
  const totalKiosks = data?.totalKiosks ?? 0;
  const pendingInquiries = data?.pendingInquiriesCount ?? 0;

  return (
    <div className="space-y-4">
      {error && (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700">{error}</div>
      )}

      {/* Bento: hardware hero + matrix | activity chart + parts log + inspector */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,42fr)_minmax(0,58fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <ShoeCareStationStage
            kiosks={kiosks}
            kiosk={selectedKiosk}
            onSelectKiosk={selectKiosk}
            selectedPartKey={selectedPartKey}
            focusedPartKey={focusedPartKey}
            onPartClick={handlePartClick}
            onResetZoom={resetZoom}
          />
          <HardwareHealthMatrix kiosk={selectedKiosk} selectedPartKey={selectedPartKey} onSelectPart={handlePartClick} />
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <HourlyActivityChart
            buckets={data?.hourlyActivity?.length ? data.hourlyActivity : EMPTY_BUCKETS}
            totalOrders={totalOrders}
            totalRevenue={data?.totalRevenue ?? 0}
            needsAttention={needsAttention}
          />
          <div className="grid flex-1 gap-4 lg:grid-cols-2">
            <PartsHealthLogCard kiosk={selectedKiosk} selectedPartKey={selectedPartKey} onSelectPart={handlePartClick} />
            <ModulePortInspector kiosk={selectedKiosk} selectedPartKey={selectedPartKey} onKioskUpdated={updateKiosk} />
          </div>
        </div>
      </div>

      {/* Customer Inquiries Banner if pending */}
      {Boolean(pendingInquiries > 0) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[20px] border border-amber-200 bg-amber-50/90 p-4 text-xs text-amber-950">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="h-4 w-4 shrink-0 text-amber-700" />
            <span>
              You have <strong>{pendingInquiries} new customer order inquiries</strong> from Zamboanga City residents.
            </span>
          </div>
          <Link to="/admin/inquiries" className="inline-flex items-center gap-1 font-semibold text-amber-900 hover:underline">
            Review Inquiries &rarr;
          </Link>
        </div>
      )}

      {/* Primary Metrics */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          { label: 'Total Users', value: totalUsers, sub: 'Registered accounts', Icon: Users },
          { label: 'Total Kiosk Orders', value: totalOrders, sub: 'Completed cleaning cycles', Icon: ShoppingBag },
          { label: 'Kiosks', value: totalKiosks, sub: 'Zamboanga City machines', Icon: Cpu },
          { label: 'Customer Inquiries', value: pendingInquiries, sub: 'Pending service requests', Icon: Mail },
        ].map(({ label, value, sub, Icon }) => (
          <div key={label} className="rounded-[24px] bg-white p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-[#6B7280]">{label}</span>
              <Icon className="h-4 w-4 text-[#9CA3AF]" />
            </div>
            <p className="font-display mt-2 text-3xl font-semibold text-[#111827]">{value}</p>
            <p className="mt-1 text-xs text-[#9CA3AF]">{sub}</p>
          </div>
        ))}
      </div>

      {/* Interactive Zamboanga Map (Full Width) — selecting a pin also drives the bento above */}
      <div className="rounded-[24px] bg-white p-5">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="font-display text-base font-semibold text-[#111827]">Zamboanga City Kiosks</h2>
            <p className="text-[11px] text-[#9CA3AF]">
              GPS locations across malls and commercial centers · select a pin to inspect its hardware
            </p>
          </div>
          <Link to="/admin/kiosks" className="inline-flex items-center gap-1 text-xs font-medium text-[#4B5563] hover:text-[#111827]">
            View all
            <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <KioskMap
          kiosks={kiosks.map((k) => ({
            ...k,
            ownerName: k.owner ? k.owner.fullName : 'Unassigned',
          }))}
          selectedKioskId={selectedKioskId}
          onSelectKiosk={(item) => selectKiosk(item.id)}
          heightClass="h-[480px]"
        />
      </div>
    </div>
  );
};
