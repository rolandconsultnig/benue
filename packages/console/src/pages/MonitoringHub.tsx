/** Monitoring launcher backed by the persisted sensor registry. */
import { useState } from 'react';
import { MonitorUp } from 'lucide-react';
import { useSensors } from '../api/hooks';
import { MONITOR_SYSTEMS, MONITOR_SYSTEM_IDS, launchMonitorWindow, type MonitorSystemId } from '../lib/monitor';

export default function MonitoringHub() {
  const [active, setActive] = useState<MonitorSystemId>('drone');
  const { data: sensors, isLoading, isError } = useSensors();
  const launch = (id: MonitorSystemId) => {
    setActive(id);
    launchMonitorWindow(id);
  };
  const online = sensors?.filter((sensor) => sensor.status === 'ONLINE').length ?? 0;
  const degraded = sensors?.filter((sensor) => sensor.status === 'DEGRADED').length ?? 0;

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-wide text-slate-100">Monitoring Systems</h1>
          <p className="text-xs text-slate-500 mt-1 uppercase tracking-wider font-mono">Persisted sensor registry · Benue South · Zone C</p>
        </div>
        <div className="text-[10px] font-mono text-slate-400">
          {isLoading ? 'LOADING REGISTRY' : isError ? 'REGISTRY UNAVAILABLE' : `${online} ONLINE · ${degraded} DEGRADED · ${sensors?.length ?? 0} REGISTERED`}
        </div>
      </div>

      <div className="glass-card p-2">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          {MONITOR_SYSTEM_IDS.map((id) => {
            const sys = MONITOR_SYSTEMS[id];
            const isActive = active === id;
            return (
              <button key={id} onClick={() => launch(id)} className={`group relative flex flex-col items-center gap-2 rounded-lg px-3 py-4 transition-all border ${isActive ? 'bg-slate-800/70' : 'bg-slate-900/40 hover:bg-slate-800/50 border-transparent'}`} style={isActive ? { borderColor: sys.color + '66' } : undefined}>
                <span className="text-2xl" aria-hidden="true">{sys.icon}</span>
                <span className="text-[10px] font-bold tracking-[0.12em] font-mono uppercase" style={{ color: isActive ? sys.color : '#94A3B8' }}>{sys.short}</span>
                <span className="text-[8px] font-mono text-slate-600">{sys.code}</span>
              </button>
            );
          })}
        </div>
        <p className="text-center text-[9px] text-slate-600 font-mono tracking-wider mt-2">OPEN A SYSTEM IN A DEDICATED WALL DISPLAY</p>
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {MONITOR_SYSTEM_IDS.map((id) => {
          const sys = MONITOR_SYSTEMS[id];
          const nodes = sensors?.filter((sensor) => sensor.type === id.toUpperCase()) ?? [];
          const nodeOnline = nodes.filter((node) => node.status === 'ONLINE').length;
          return (
            <div key={id} className="glass-card-hover p-4 flex flex-col gap-3">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg flex items-center justify-center text-xl border" style={{ borderColor: sys.color + '44', background: sys.color + '12' }}>{sys.icon}</div>
                  <div>
                    <div className="text-sm font-bold text-slate-100 tracking-wide">{sys.label}</div>
                    <div className="text-[9px] font-mono text-slate-500 tracking-wider">{sys.code} · {nodes.length} REGISTERED</div>
                  </div>
                </div>
                <span className={`text-[8px] font-mono ${nodeOnline ? 'text-emerald-400' : 'text-slate-500'}`}>{nodeOnline} ONLINE</span>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed flex-1">{sys.desc}</p>
              <div className="flex items-center justify-between gap-2">
                <span className="text-[8px] font-mono text-slate-500 border border-slate-700 bg-slate-800/60 rounded px-1.5 py-0.5 tracking-wider">HEARTBEAT + EVENT API</span>
                <button onClick={() => launch(id)} className="text-[10px] font-semibold font-mono px-3 py-1.5 rounded-md transition-all" style={{ color: sys.color, border: `1px solid ${sys.color}55`, background: sys.color + '10' }}>LAUNCH DISPLAY →</button>
              </div>
            </div>
          );
        })}

        <div className="glass-card-hover p-4 flex flex-col gap-3 border-orange-500/30">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg flex items-center justify-center border border-orange-500/40 bg-orange-500/10 text-orange-400"><MonitorUp size={20} /></div>
            <div>
              <div className="text-sm font-bold text-slate-100 tracking-wide">C2 VIDEO WALL</div>
              <div className="text-[9px] font-mono text-slate-500 tracking-wider">SR-01 · OPERATIONS DISPLAY</div>
            </div>
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed flex-1">District operational map, incident tracks, alerts and responder posture from the live operations API.</p>
          <div className="flex items-center justify-end">
            <button onClick={() => launchMonitorWindow()} className="text-[10px] font-semibold font-mono px-3 py-1.5 rounded-md text-orange-400 border border-orange-500/55 bg-orange-500/10 transition-all">LAUNCH C2 WALL →</button>
          </div>
        </div>
      </div>
    </div>
  );
}
