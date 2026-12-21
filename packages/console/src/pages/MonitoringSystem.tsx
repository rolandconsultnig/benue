/** Database-backed sensor registry and event monitor. No browser-generated telemetry. */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Radio, RefreshCw, TriangleAlert } from 'lucide-react';
import { useSensors } from '../api/hooks';
import { MONITOR_SYSTEMS, type MonitorSystemId } from '../lib/monitor';
import { timeAgo } from '../lib/format';
import type { SensorNode, SensorStatus } from '@cewers/shared';

const STATUS_COLOR: Record<SensorStatus, string> = {
  ONLINE: '#34D399',
  DEGRADED: '#FBBF24',
  OFFLINE: '#94A3B8',
  MAINTENANCE: '#60A5FA',
};

function StatusBadge({ status }: { status: SensorStatus }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-[10px] font-mono font-bold" style={{ color: STATUS_COLOR[status] }}>
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: STATUS_COLOR[status] }} />
      {status}
    </span>
  );
}

function NodeDetails({ node, color }: { node: SensorNode; color: string }) {
  const latestReading = node.events.find((event) => event.reading)?.reading;
  return (
    <div className="flex-1 min-h-0 grid grid-rows-[auto_1fr] gap-4">
      <section className="glass-card p-5 border-slate-800 bg-slate-900/70">
        <div className="flex flex-wrap justify-between gap-4">
          <div>
            <div className="text-[10px] font-mono text-slate-500">{node.externalId}</div>
            <h2 className="text-xl font-semibold text-slate-100 mt-1">{node.name}</h2>
            <p className="text-xs text-slate-400 mt-2">
              {node.lgaName} LGA{node.wardName ? ` · ${node.wardName} ward` : ''}
              {node.geo ? ` · ${node.geo.lat.toFixed(5)}, ${node.geo.lng.toFixed(5)}` : ''}
            </p>
          </div>
          <StatusBadge status={node.status} />
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-5">
          <Telemetry label="Last heartbeat" value={node.lastHeartbeatAt ? timeAgo(node.lastHeartbeatAt) : 'Never received'} />
          <Telemetry label="Last reading" value={node.lastReadingAt ? timeAgo(node.lastReadingAt) : 'No reading'} />
          <Telemetry label="Recorded events" value={String(node.events.length)} />
          <Telemetry label="Sensor class" value={node.type} />
        </div>
        {latestReading && (
          <div className="mt-4 pt-4 border-t border-slate-800">
            <div className="text-[10px] uppercase tracking-wider text-slate-500 font-mono mb-2">Latest reported reading</div>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {Object.entries(latestReading).slice(0, 8).map(([key, value]) => (
                <div key={key} className="rounded bg-slate-950/60 border border-slate-800 px-3 py-2">
                  <div className="text-[9px] font-mono uppercase text-slate-500">{key.replace(/_/g, ' ')}</div>
                  <div className="text-xs text-slate-200 mt-1 break-words">{typeof value === 'object' ? JSON.stringify(value) : String(value)}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      <section className="glass-card border-slate-800 bg-slate-900/70 min-h-0 flex flex-col">
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <h3 className="text-xs font-mono uppercase tracking-wider text-slate-200">Persisted event log</h3>
          <span className="text-[10px] font-mono text-slate-500">Newest first</span>
        </div>
        <div className="overflow-y-auto p-3 space-y-2">
          {node.events.map((event) => (
            <article key={event.id} className="p-3 rounded border border-slate-800 bg-slate-950/50">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <span className={`text-[9px] font-mono font-bold ${event.severity === 'CRITICAL' ? 'text-red-400' : event.severity === 'WARNING' ? 'text-amber-400' : 'text-cyan-400'}`}>
                    {event.severity} · {event.eventType.replace(/_/g, ' ')}
                  </span>
                  <p className="text-sm text-slate-200 mt-1">{event.summary}</p>
                </div>
                <time className="text-[10px] font-mono text-slate-500 whitespace-nowrap">{new Date(event.observedAt).toLocaleString()}</time>
              </div>
            </article>
          ))}
          {node.events.length === 0 && (
            <div className="h-full min-h-40 flex flex-col items-center justify-center text-center text-slate-500">
              <Radio size={24} style={{ color }} />
              <p className="text-sm mt-3">No events have been recorded for this node.</p>
              <p className="text-xs mt-1">Events appear after a registered sensor submits a reading.</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}

function Telemetry({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded bg-slate-950/60 border border-slate-800 px-3 py-2">
      <div className="text-[9px] font-mono uppercase text-slate-500">{label}</div>
      <div className="text-xs text-slate-200 mt-1">{value}</div>
    </div>
  );
}

export default function MonitoringSystem() {
  const { systemId } = useParams();
  const navigate = useNavigate();
  const id = (systemId && systemId in MONITOR_SYSTEMS ? systemId : 'drone') as MonitorSystemId;
  const system = MONITOR_SYSTEMS[id];
  const { data: nodes, isLoading, isError, error, dataUpdatedAt, refetch, isFetching } = useSensors(id.toUpperCase());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = useMemo(() => nodes?.find((node) => node.id === selectedId) ?? nodes?.[0], [nodes, selectedId]);

  useEffect(() => {
    if (nodes?.length && !nodes.some((node) => node.id === selectedId)) setSelectedId(nodes[0].id);
  }, [nodes, selectedId]);

  return (
    <div className="h-screen bg-[#070B12] text-slate-100 flex flex-col overflow-hidden">
      <header className="px-5 py-4 border-b border-slate-800 bg-slate-950/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button onClick={() => navigate('/systems')} className="p-2 rounded border border-slate-700 text-slate-400 hover:text-white hover:border-slate-500" aria-label="Back to monitoring systems">
            <ArrowLeft size={17} />
          </button>
          <span className="text-2xl" aria-hidden="true">{system.icon}</span>
          <div>
            <h1 className="font-mono font-bold tracking-wider" style={{ color: system.color }}>{system.label}</h1>
            <p className="text-[10px] text-slate-500 font-mono mt-1">{system.code} · DATABASE-BACKED SENSOR REGISTRY</p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-[10px] font-mono text-slate-500">
            {dataUpdatedAt ? `Updated ${new Date(dataUpdatedAt).toLocaleTimeString()}` : 'Awaiting registry data'}
          </span>
          <button onClick={() => refetch()} className="btn-secondary px-3 py-2 text-xs" disabled={isFetching}>
            <RefreshCw size={14} className={isFetching ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
      </header>

      <main className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4 p-4 overflow-y-auto lg:overflow-hidden">
        <aside className="glass-card border-slate-800 bg-slate-900/70 min-h-0 flex flex-col">
          <div className="p-4 border-b border-slate-800 text-xs font-mono uppercase text-slate-300">
            Registered nodes <span className="text-slate-500">({nodes?.length ?? 0})</span>
          </div>
          <div className="p-2 space-y-2 overflow-y-auto">
            {nodes?.map((node) => (
              <button key={node.id} onClick={() => setSelectedId(node.id)} className={`w-full text-left p-3 rounded border transition-colors ${selected?.id === node.id ? 'border-slate-500 bg-slate-800/70' : 'border-slate-800 bg-slate-950/40 hover:border-slate-700'}`}>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-200 truncate">{node.name}</span>
                  <StatusBadge status={node.status} />
                </div>
                <div className="text-[10px] font-mono text-slate-500 mt-2">{node.externalId} · {node.lgaName}</div>
              </button>
            ))}
            {!isLoading && !isError && nodes?.length === 0 && (
              <div className="p-6 text-center text-xs text-slate-500">No {system.short.toLowerCase()} nodes are registered.</div>
            )}
          </div>
        </aside>

        {isLoading && <div className="glass-card border-slate-800 flex items-center justify-center text-slate-400">Loading sensor registry…</div>}
        {isError && (
          <div className="glass-card border-red-900 flex flex-col items-center justify-center text-center p-8">
            <TriangleAlert className="text-red-400" />
            <p className="text-red-300 mt-3">Unable to load sensor data</p>
            <p className="text-xs text-slate-500 mt-2">{error instanceof Error ? error.message : 'API request failed'}</p>
          </div>
        )}
        {!isLoading && !isError && selected && <NodeDetails node={selected} color={system.color} />}
        {!isLoading && !isError && !selected && (
          <div className="glass-card border-slate-800 flex items-center justify-center text-slate-500 text-sm">Select a registered sensor node to inspect its persisted events.</div>
        )}
      </main>
    </div>
  );
}
