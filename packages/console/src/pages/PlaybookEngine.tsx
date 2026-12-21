/** Persisted SOP execution, SLA monitoring and responder dispatch. */
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Play, Send } from 'lucide-react';
import { useCompletePlaybookStep, useDispatchResponder, useIncidents, usePlaybooks, useResponders, useSops, useStartPlaybook } from '../api/hooks';
import { categoryMeta, PRIORITY_COLOR } from '../lib/format';

const SLA_THRESHOLDS = { DISPATCH_TARGET: 300, DISPATCH_MAX: 600, ON_SCENE_URBAN: 900, ON_SCENE_RURAL: 1800 };
type SlaStatus = 'OK' | 'WARNING' | 'BREACH' | 'MET';

function computeSla(incident: any, now: Date) {
  const elapsedSec = Math.max(0, Math.floor((now.getTime() - new Date(incident.occurredAt).getTime()) / 1000));
  let dispatch: SlaStatus = 'OK';
  if (incident.dispatchedAt) dispatch = 'MET';
  else if (elapsedSec > SLA_THRESHOLDS.DISPATCH_MAX) dispatch = 'BREACH';
  else if (elapsedSec > SLA_THRESHOLDS.DISPATCH_TARGET) dispatch = 'WARNING';
  let onScene: SlaStatus = 'OK';
  if (incident.onSceneAt) onScene = 'MET';
  else if (incident.dispatchedAt) {
    const elapsed = Math.floor((now.getTime() - new Date(incident.dispatchedAt).getTime()) / 1000);
    if (elapsed > SLA_THRESHOLDS.ON_SCENE_RURAL) onScene = 'BREACH';
    else if (elapsed > SLA_THRESHOLDS.ON_SCENE_URBAN) onScene = 'WARNING';
  }
  return { dispatch, onScene, elapsedSec };
}

const SLA_COLOR: Record<SlaStatus, string> = { OK: 'text-emerald-400', WARNING: 'text-amber-400', BREACH: 'text-red-400', MET: 'text-cyan-400' };
const elapsedLabel = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

export default function PlaybookEngine() {
  const navigate = useNavigate();
  const [now, setNow] = useState(new Date());
  const [selectedIncident, setSelectedIncident] = useState<string | null>(null);
  const [selectedResponder, setSelectedResponder] = useState('');
  const [stepNote, setStepNote] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionMessage, setActionMessage] = useState('');
  const { data: incidentsData } = useIncidents({ pageSize: 200 });
  const { data: sops } = useSops();
  const { data: responders } = useResponders();
  const { data: executions } = usePlaybooks(selectedIncident ?? undefined);
  const startPlaybook = useStartPlaybook();
  const completeStep = useCompletePlaybookStep();
  const dispatch = useDispatchResponder();

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    setSelectedResponder('');
    setStepNote('');
    setActionError('');
    setActionMessage('');
  }, [selectedIncident]);

  const activeIncidents = useMemo(() => (incidentsData?.items ?? []).filter((incident) => !['CLOSED', 'DISMISSED'].includes(incident.status)), [incidentsData]);
  const board = useMemo(() => activeIncidents.map((incident) => ({ ...incident, sla: computeSla(incident, now) })), [activeIncidents, now]);
  const selected = board.find((incident) => incident.id === selectedIncident);
  const selectedSops = useMemo(() => selected ? ((sops as any[]) ?? []).filter((sop) => sop.triggers?.includes(selected.category)) : [], [selected, sops]);
  const availableResponders = useMemo(() => selected ? (responders ?? []).filter((responder) => responder.lgaId === selected.lgaId && responder.status === 'AVAILABLE' && !responder.currentIncidentId) : [], [selected, responders]);
  const stats = {
    breaches: board.filter((incident) => incident.sla.dispatch === 'BREACH' || incident.sla.onScene === 'BREACH').length,
    warnings: board.filter((incident) => incident.sla.dispatch === 'WARNING' || incident.sla.onScene === 'WARNING').length,
  };

  const runAction = async (action: () => Promise<unknown>, message: string) => {
    setActionError('');
    setActionMessage('');
    try {
      await action();
      setActionMessage(message);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'The operation failed');
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden bg-[#070B12] p-4 md:p-6 space-y-4">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 pb-3 border-b border-slate-800">
        <div>
          <h1 className="text-xl font-bold uppercase tracking-wider text-white font-mono">SOP Playbook Automation & Orchestration</h1>
          <p className="text-xs text-slate-400 mt-1">Database-backed execution records, SLA monitoring and responder dispatch</p>
        </div>
        <div className="flex gap-3 font-mono text-center">
          <div className="glass-card px-3 py-1.5 border-slate-800"><div className="text-xs text-cyan-400">{board.length}</div><div className="text-[9px] text-slate-500">ACTIVE</div></div>
          <div className="glass-card px-3 py-1.5 border-slate-800"><div className="text-xs text-amber-400">{stats.warnings}</div><div className="text-[9px] text-slate-500">WARNING</div></div>
          <div className="glass-card px-3 py-1.5 border-red-500/40"><div className="text-xs text-red-400">{stats.breaches}</div><div className="text-[9px] text-red-400">BREACH</div></div>
        </div>
      </div>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_500px] gap-4 min-h-0 overflow-hidden">
        <section className="glass-card p-4 border-slate-800 bg-slate-900/80 flex flex-col min-h-0">
          <div className="flex justify-between pb-2 mb-3 border-b border-slate-800">
            <h2 className="text-xs font-mono font-bold uppercase text-slate-200">Active Response SLA Board</h2>
            <span className="text-[10px] font-mono text-slate-500">{board.length} INCIDENTS</span>
          </div>
          <div className="overflow-y-auto space-y-2 pr-1">
            {board.map((incident) => {
              const category = categoryMeta(incident.category as any);
              return (
                <button key={incident.id} onClick={() => setSelectedIncident(incident.id)} className={`w-full text-left p-3 rounded-lg border transition-colors ${selectedIncident === incident.id ? 'border-orange-500/80 bg-orange-500/10' : 'border-slate-800 bg-slate-950/50 hover:border-slate-700'}`}>
                  <div className="flex justify-between gap-2">
                    <span className="text-xs text-slate-200 truncate">{category.icon} {category.label} <span className="font-mono text-[10px] text-slate-500">{incident.reference}</span></span>
                    <span className="text-[10px] font-mono font-bold" style={{ color: PRIORITY_COLOR[incident.priority] }}>{incident.priority}</span>
                  </div>
                  <div className="flex justify-between text-[10px] font-mono mt-3 pt-2 border-t border-slate-800/60">
                    <span>Dispatch <b className={SLA_COLOR[incident.sla.dispatch]}>{incident.sla.dispatch}</b></span>
                    <span>On-scene <b className={SLA_COLOR[incident.sla.onScene]}>{incident.sla.onScene}</b></span>
                    <span className="text-slate-400">{elapsedLabel(incident.sla.elapsedSec)}</span>
                  </div>
                </button>
              );
            })}
            {board.length === 0 && <div className="py-16 text-center text-xs font-mono text-slate-500">NO ACTIVE RESPONSE TARGETS</div>}
          </div>
        </section>

        <section className="min-h-0 overflow-y-auto space-y-3">
          {!selected ? (
            <div className="glass-card h-full flex items-center justify-center p-8 text-center text-slate-500 font-mono text-xs border-slate-800">SELECT AN INCIDENT TO START OR CONTINUE A PLAYBOOK</div>
          ) : (
            <>
              <div className="glass-card p-4 border-slate-800 bg-slate-900/80">
                <div className="flex justify-between gap-3 pb-2 border-b border-slate-800">
                  <h2 className="text-xs font-mono font-bold text-slate-200">{selected.reference}</h2>
                  <button onClick={() => navigate(`/incidents/${selected.id}`)} className="text-[11px] font-mono text-orange-400 hover:underline">Open incident →</button>
                </div>
                <p className="text-xs text-slate-300 mt-3">{selected.description}</p>
              </div>

              {(actionError || actionMessage) && (
                <div role="status" className={`p-3 rounded border text-xs ${actionError ? 'border-red-800 bg-red-950/30 text-red-300' : 'border-emerald-800 bg-emerald-950/30 text-emerald-300'}`}>{actionError || actionMessage}</div>
              )}

              {selectedSops.map((sop: any) => {
                const execution = executions?.find((item) => item.sopCode === sop.code);
                return (
                  <article key={sop.code} className="glass-card p-4 border-slate-800 bg-slate-900/80">
                    <div className="flex justify-between items-start gap-3">
                      <div>
                        <h3 className="font-bold text-xs text-orange-400 font-mono">{sop.code}: {sop.title}</h3>
                        <p className="text-[10px] text-slate-500 font-mono mt-1">Lead: {sop.leadAgency} · {sop.defaultTier.replace(/_/g, ' ')}</p>
                      </div>
                      {!execution && (
                        <button disabled={startPlaybook.isPending} onClick={() => runAction(() => startPlaybook.mutateAsync({ incidentId: selected.id, sopCode: sop.code }), `${sop.code} started and saved.`)} className="btn-primary px-3 py-1.5 text-[10px] whitespace-nowrap"><Play size={12} /> Start</button>
                      )}
                      {execution && <span className={`text-[10px] font-mono ${execution.status === 'COMPLETED' ? 'text-emerald-400' : 'text-cyan-400'}`}>{execution.status}</span>}
                    </div>

                    {execution ? (
                      <div className="mt-4 space-y-2">
                        {sop.steps.map((step: string, index: number) => {
                          const state = execution.stepStates.find((item) => item.index === index);
                          const done = Boolean(state?.completedAt);
                          const current = execution.status === 'ACTIVE' && execution.currentStep === index;
                          return (
                            <div key={index} className={`p-2 rounded border ${done ? 'border-emerald-900 bg-emerald-950/20' : current ? 'border-orange-800 bg-orange-950/20' : 'border-slate-800 bg-slate-950/40'}`}>
                              <div className="flex items-start gap-2">
                                <span className={`w-5 h-5 rounded-full flex items-center justify-center text-[10px] shrink-0 ${done ? 'bg-emerald-900 text-emerald-300' : 'bg-slate-800 text-slate-400'}`}>{done ? <Check size={12} /> : index + 1}</span>
                                <div className="flex-1">
                                  <p className="text-xs text-slate-300">{step}</p>
                                  {done && <p className="text-[9px] font-mono text-slate-500 mt-1">{state?.completedBy} · {new Date(state!.completedAt!).toLocaleString()}</p>}
                                </div>
                                {current && <button disabled={completeStep.isPending} onClick={() => runAction(async () => { await completeStep.mutateAsync({ id: execution.id, stepIndex: index, note: stepNote }); setStepNote(''); }, `Step ${index + 1} saved.`)} className="text-[10px] px-2 py-1 rounded bg-orange-600 hover:bg-orange-500 text-white disabled:opacity-50">Complete</button>}
                              </div>
                            </div>
                          );
                        })}
                        {execution.status === 'ACTIVE' && <input value={stepNote} onChange={(event) => setStepNote(event.target.value)} placeholder="Optional note for the next completed step" className="w-full bg-slate-950 border border-slate-700 rounded px-3 py-2 text-xs text-slate-200" />}
                        <p className="text-[9px] font-mono text-slate-500">Started by {execution.startedByName} · {new Date(execution.startedAt).toLocaleString()}</p>
                      </div>
                    ) : <p className="text-[11px] text-slate-500 mt-3">Start this playbook to create its persisted execution checklist.</p>}
                  </article>
                );
              })}

              <div className="glass-card p-4 border-slate-800 bg-slate-900/80">
                <h3 className="text-xs font-mono font-bold text-slate-200 mb-3">Ready Responders ({availableResponders.length})</h3>
                <div className="flex gap-2">
                  <select aria-label="Responder to dispatch" value={selectedResponder} onChange={(event) => setSelectedResponder(event.target.value)} className="flex-1 min-w-0 bg-slate-950 border border-slate-700 rounded px-2 py-2 text-xs text-slate-200">
                    <option value="">Select an available unit</option>
                    {availableResponders.map((responder) => <option key={responder.id} value={responder.id}>{responder.callsign} · {responder.agency}</option>)}
                  </select>
                  <button disabled={!selectedResponder || dispatch.isPending || ['DISPATCHED', 'ON_SCENE', 'RESOLVED'].includes(selected.status)} onClick={() => runAction(() => dispatch.mutateAsync({ incidentId: selected.id, responderId: selectedResponder }), 'Responder dispatched and incident timeline updated.')} className="btn-primary px-3 py-2 text-xs"><Send size={13} /> Dispatch</button>
                </div>
                {availableResponders.length === 0 && <p className="text-[10px] text-amber-400 mt-2">No available responders in this LGA.</p>}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
