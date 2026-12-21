import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  type LucideIcon,
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleHelp,
  Clock3,
  Globe2,
  Headphones,
  Landmark,
  LockKeyhole,
  MapPin,
  Menu,
  MessageSquareText,
  Phone,
  Radio,
  Route,
  Scale,
  Send,
  ShieldCheck,
  Smartphone,
  Users,
  Waves,
  Wheat,
  X,
} from 'lucide-react';
import { useAuthStore } from '../store/auth';
import { LANGS, makeT, type Lang } from '../lib/i18n';
import { useLgas, useWards } from '../api/hooks';
import type { Lga } from '@cewers/shared';
import './PublicPortal.css';

interface LgaEditorial {
  code: string;
  focus: string;
  threatDescription: string;
}
type LgaView = Lga & LgaEditorial;

const ZONE_C_LGAS: LgaEditorial[] = [
  { code: 'AGATU', focus: 'Riverine borderlands and grazing corridors', threatDescription: 'Community reporting and early mediation support coordinated monitoring across riverine communities and grazing corridors.' },
  { code: 'APA', focus: 'Forest transit routes and border surveillance', threatDescription: 'Community reports help operators verify suspicious movement and coordinate local response along border routes.' },
  { code: 'OTUKPO', focus: 'Central coordination and commercial routes', threatDescription: 'The regional coordination function connects incident verification, agency dispatch and emergency support across Benue South.' },
  { code: 'OGBADIBO', focus: 'Interstate highways and boundary gateways', threatDescription: 'Reports from transport corridors and boundary communities support patrol coordination and incident verification.' },
  { code: 'OKPOKWU', focus: 'Farming communities and mediation', threatDescription: 'Community focal points help surface land-use disputes and communal tensions for early mediation.' },
  { code: 'ADO', focus: 'Southern frontier and cross-border buffer', threatDescription: 'Local observers report encroachment, communal tension and unusual movement across border communities.' },
  { code: 'OJU', focus: 'Agrarian communities and local peace networks', threatDescription: 'Traditional peace structures and community observers share reports for verification and coordinated local response.' },
  { code: 'OBI', focus: 'Settlement-level early warning', threatDescription: 'Community volunteers report crop encroachment and other early indicators through accessible reporting channels.' },
  { code: 'OHIMINI', focus: 'Inland peace corridors and grassroots liaison', threatDescription: 'Local early-warning links connect Ohimini communities with coordination teams across Benue South.' },
];

type Icon = LucideIcon;

const CRITICAL_SITUATIONS: { icon: Icon; title: string; badge: string; desc: string; actions: string[] }[] = [
  { icon: Wheat, title: 'Crop encroachment and grazing disputes', badge: 'Prevention', desc: 'Community reports and field verification help identify unscheduled cattle movement before farmland damage escalates into violence.', actions: ['Agro-Ranger alerts', 'Traditional leader mediation', 'Buffer-zone monitoring'] },
  { icon: ShieldCheck, title: 'Armed movement and forest surveillance', badge: 'Priority response', desc: 'Early indicators from border communities are verified and routed to the appropriate security agencies for coordinated action.', actions: ['Joint agency dispatch', 'Rapid community verification', 'Escalation protocols'] },
  { icon: Route, title: 'Highway and transit safety', badge: 'Transport corridors', desc: 'Reports along the Otukpa–Otukpo–Aliade corridor support patrol coordination and faster assistance for travellers.', actions: ['Patrol coordination', 'USSD and SMS distress reports', 'Medical evacuation links'] },
  { icon: Waves, title: 'River Benue and riverine communities', badge: 'Waterways', desc: 'Local observer networks help identify water-borne incursions and suspicious transport around ferry crossings and fishing settlements.', actions: ['Boat dispatch coordination', 'River ward observers', 'Navigation monitoring'] },
  { icon: Scale, title: 'Communal boundary disputes', badge: 'Peacebuilding', desc: 'Community focal points bring land, chieftaincy, and market disputes into structured mediation before positions harden.', actions: ['Early sentiment reporting', 'Council arbitration', 'Neutral demarcation'] },
  { icon: Radio, title: 'Rumour verification', badge: 'Trusted information', desc: 'Reports of inflammatory or fabricated alerts are checked before verified updates are shared through community channels.', actions: ['Source verification', 'Verified SMS updates', 'Local radio coordination'] },
];

const LANG_STORAGE_KEY = 'cewers_portal_lang';
const API_BASE = import.meta.env.VITE_API_URL || '';

function Brand({ light = false }: { light?: boolean }) {
  return (
    <Link to="/" className="portal-brand" aria-label="CEWERS home">
      <span className="portal-brand-mark"><ShieldCheck size={23} strokeWidth={1.8} /></span>
      <span>
        <span className={`portal-brand-name ${light ? 'text-white' : ''}`}>CEWERS</span>
        <span className={`portal-brand-subtitle ${light ? 'text-white/60' : ''}`}>Benue South · Zone C</span>
      </span>
    </Link>
  );
}

export default function PublicPortal() {
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const { data: lgas, isLoading: lgasLoading, isError: lgasError } = useLgas();
  const zoneCLgas = useMemo<LgaView[]>(() => (lgas ?? []).flatMap((lga) => {
    const editorial = ZONE_C_LGAS.find((item) => item.code === lga.code);
    return editorial ? [{ ...lga, ...editorial }] : [];
  }), [lgas]);
  const [selectedLga, setSelectedLga] = useState<LgaView | null>(null);
  const [reportModalOpen, setReportModalOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [reportSuccess, setReportSuccess] = useState<string | null>(null);
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [reportError, setReportError] = useState('');
  const [category, setCategory] = useState('SUSPICIOUS_GATHERING');
  const [description, setDescription] = useState('');
  const [lgaCode, setLgaCode] = useState('OTUKPO');
  const [wardId, setWardId] = useState('');
  const { data: wards, isLoading: wardsLoading } = useWards(lgaCode);
  const [phone, setPhone] = useState('');
  const [lang, setLang] = useState<Lang>(() => localStorage.getItem(LANG_STORAGE_KEY) === 'id' ? 'id' : 'en');

  useEffect(() => {
    localStorage.setItem(LANG_STORAGE_KEY, lang);
    document.documentElement.lang = lang === 'id' ? 'idom' : 'en';
  }, [lang]);

  useEffect(() => {
    const modalOpen = Boolean(selectedLga || reportModalOpen || mobileMenuOpen);
    if (!modalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSelectedLga(null);
        setReportModalOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [selectedLga, reportModalOpen, mobileMenuOpen]);

  const t = useMemo(() => makeT(lang), [lang]);

  const openReport = (code?: string) => {
    if (code) setLgaCode(code);
    setWardId('');
    setSelectedLga(null);
    setMobileMenuOpen(false);
    setReportModalOpen(true);
  };

  const handleCitizenSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReportSubmitting(true);
    setReportError('');
    try {
      const lga = zoneCLgas.find((item) => item.code === lgaCode);
      if (!lga || !wardId) throw new Error('Select the LGA and ward where the incident occurred.');
      const res = await fetch(`${API_BASE}/api/channels/public/incident`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          category,
          description: description.trim(),
          lgaId: lga.id,
          wardId,
          reporterPhone: phone || undefined,
        }),
      });
      if (!res.ok) throw new Error('We could not send your report. Please call 112 for immediate assistance.');
      const data = await res.json();
      setReportSuccess(data.reference);
      setDescription('');
      setWardId('');
      setPhone('');
    } catch (err: any) {
      setReportError(err.message || 'We could not reach the incident desk. Please call 112.');
    } finally {
      setReportSubmitting(false);
    }
  };

  const closeReport = () => {
    setReportModalOpen(false);
    setReportSuccess(null);
    setReportError('');
  };

  return (
    <div className="portal-page">
      <a href="#main-content" className="skip-link">Skip to main content</a>

      <div className="portal-notice">
        <div className="portal-container flex items-center justify-between gap-4">
          <span>Benue State Government · Public safety service</span>
          <a href="tel:112"><Phone size={13} /> Emergencies: call 112</a>
        </div>
      </div>

      <header className="portal-header">
        <div className="portal-container portal-header-inner">
          <Brand />
          <nav className="portal-nav" aria-label="Main navigation">
            <a href="#zone-c">About</a>
            <a href="#lgas">Local areas</a>
            <a href="#situations">What we monitor</a>
            <a href="#channels">Ways to report</a>
          </nav>
          <div className="portal-header-actions">
            <div className="portal-language" role="group" aria-label="Language">
              {LANGS.map((item) => (
                <button key={item.code} onClick={() => setLang(item.code)} aria-pressed={lang === item.code} title={item.label}>
                  {item.short}
                </button>
              ))}
            </div>
            <Link to={isAuthenticated ? '/app' : '/login'} className="portal-login">
              {isAuthenticated ? 'Open console' : 'Operator sign in'} <ArrowRight size={15} />
            </Link>
            <button onClick={() => openReport()} className="portal-report-button"><AlertTriangle size={16} /> Report an incident</button>
            <button className="portal-menu-button" onClick={() => setMobileMenuOpen(!mobileMenuOpen)} aria-expanded={mobileMenuOpen} aria-label="Toggle navigation">
              {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
            </button>
          </div>
        </div>
        {mobileMenuOpen && (
          <nav className="portal-mobile-nav" aria-label="Mobile navigation">
            <a href="#zone-c" onClick={() => setMobileMenuOpen(false)}>About CEWERS</a>
            <a href="#lgas" onClick={() => setMobileMenuOpen(false)}>Local government areas</a>
            <a href="#situations" onClick={() => setMobileMenuOpen(false)}>What we monitor</a>
            <a href="#channels" onClick={() => setMobileMenuOpen(false)}>Ways to report</a>
            <Link to={isAuthenticated ? '/app' : '/login'}>{isAuthenticated ? 'Open operations console' : 'Operator sign in'}</Link>
            <button onClick={() => openReport()}>Report an incident <ArrowRight size={16} /></button>
          </nav>
        )}
      </header>

      <main id="main-content">
        <section className="portal-hero">
          <div className="portal-container portal-hero-grid">
            <div className="portal-hero-copy">
              <div className="portal-location"><MapPin size={15} /> Serving all nine LGAs of Benue South</div>
              <h1>Early warning.<br />A coordinated response<br /><em>for Benue South.</em></h1>
              <p>{t('hero.lead')}</p>
              <div className="portal-hero-actions">
                <button onClick={() => openReport()} className="portal-primary-action">Report an incident <ArrowRight size={18} /></button>
                <a href="#channels" className="portal-text-action">See how reporting works <ChevronRight size={17} /></a>
              </div>
              <div className="portal-assurance"><LockKeyhole size={15} /><span>Anonymous reports are accepted. You do not need internet access to report by USSD.</span></div>
            </div>

            <aside className="portal-help-panel" aria-label="Immediate help">
              <div className="portal-help-heading">
                <span className="portal-help-icon"><Headphones size={23} /></span>
                <div><span>Need help right now?</span><h2>Talk to the incident desk.</h2></div>
              </div>
              <a href="tel:112" className="portal-emergency-number"><span>Emergency hotline</span><strong>112</strong><span>Free to call · available 24/7</span></a>
              <div className="portal-help-methods">
                <button onClick={() => openReport()}><Send size={18} /><span><strong>Report online</strong><small>Send details securely to the response team</small></span><ChevronRight size={17} /></button>
                <div><Smartphone size={18} /><span><strong>Dial *937*100#</strong><small>Works on basic phones without mobile data</small></span></div>
                <div><MessageSquareText size={18} /><span><strong>Text 20379</strong><small>Start your message with CEW</small></span></div>
              </div>
              <p><ShieldCheck size={14} /> Reports are reviewed by trained operators.</p>
            </aside>
          </div>
        </section>

        <section className="portal-service-strip" aria-label="Service coverage">
          <div className="portal-container">
            <div><strong>{lgas?.length ?? '—'}</strong><span>Local Government Areas</span></div>
            <div><strong>{lgas ? lgas.reduce((sum, lga) => sum + lga.wardCount, 0) : '—'}</strong><span>wards covered</span></div>
            <div><strong>24/7</strong><span>incident desk coverage</span></div>
            <div><strong>{LANGS.length}</strong><span>reporting languages</span></div>
          </div>
        </section>

        <section id="zone-c" className="portal-section portal-about">
          <div className="portal-container portal-section-grid">
            <div>
              <span className="portal-section-label">Why CEWERS exists</span>
              <h2>Local knowledge, connected to a coordinated response.</h2>
            </div>
            <div className="portal-about-content">
              <p className="portal-lead">{t('sec1.sub')}</p>
              <div className="portal-about-rows">
                <div><Wheat size={22} /><span><strong>Protect farming communities</strong><p>Early reports help prevent disputes over crops, grazing routes, and land from escalating.</p></span></div>
                <div><Route size={22} /><span><strong>Keep vital routes safer</strong><p>Verified information supports patrols and assistance along major roads and river crossings.</p></span></div>
                <div><Users size={22} /><span><strong>Put communities at the centre</strong><p>Local observers, traditional leaders, responders, and agencies work from the same verified picture.</p></span></div>
              </div>
            </div>
          </div>
        </section>

        <section id="lgas" className="portal-section portal-lgas">
          <div className="portal-container">
            <div className="portal-section-heading">
              <div><span className="portal-section-label">Coverage near you</span><h2>Find your Local Government Area</h2></div>
              <p>Select an area to see its local focus and response resources.</p>
            </div>
            <div className="portal-lga-list">
              {zoneCLgas.map((lga) => (
                <button key={lga.code} onClick={() => setSelectedLga(lga)} className="portal-lga-item">
                  <span className="portal-lga-top"><span className={`portal-status-dot ${lga.currentAlertLevel.toLowerCase()}`} />{lga.currentAlertLevel === 'GREEN' ? 'Routine monitoring' : lga.currentAlertLevel === 'YELLOW' ? 'Active monitoring' : 'Priority attention'}</span>
                  <strong>{lga.name}</strong>
                  <span className="portal-lga-capital">{lga.capital} · {lga.wardCount} wards</span>
                  <span className="portal-lga-focus">{lga.focus}</span>
                  <span className="portal-lga-link">View local profile <ArrowRight size={15} /></span>
                </button>
              ))}
              {lgasLoading && <p>Loading local area information…</p>}
              {lgasError && <p>Local area information is temporarily unavailable. You can still call 112 for help.</p>}
            </div>
          </div>
        </section>

        <section id="situations" className="portal-section portal-situations">
          <div className="portal-container">
            <div className="portal-section-heading portal-section-heading-dark">
              <div><span className="portal-section-label">From signal to action</span><h2>What we help communities monitor</h2></div>
              <p>Reports are assessed by people, verified where possible, and routed to the right response partners.</p>
            </div>
            <div className="portal-situation-list">
              {CRITICAL_SITUATIONS.map((situation) => {
                const SituationIcon = situation.icon;
                return (
                  <article key={situation.title} className="portal-situation-item">
                    <div className="portal-situation-title"><SituationIcon size={22} /><span>{situation.badge}</span></div>
                    <h3>{situation.title}</h3>
                    <p>{situation.desc}</p>
                    <ul>{situation.actions.map((action) => <li key={action}><Check size={14} />{action}</li>)}</ul>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        <section id="channels" className="portal-section portal-channels">
          <div className="portal-container">
            <div className="portal-section-heading">
              <div><span className="portal-section-label">Choose what works for you</span><h2>Four simple ways to report</h2></div>
              <p>You can ask for help with a smartphone, a basic phone, or no internet connection.</p>
            </div>
            <div className="portal-channel-list">
              <div><Smartphone size={25} /><span>USSD</span><h3>*937*100#</h3><p>Dial the code and follow the menu. No mobile data required.</p></div>
              <div><MessageSquareText size={25} /><span>SMS</span><h3>20379</h3><p>Text CEW, the incident type, location, and what you observed.</p></div>
              <div><Phone size={25} /><span>Phone</span><h3>112</h3><p>Speak directly with the incident desk at any time, day or night.</p></div>
              <div><Globe2 size={25} /><span>Online</span><h3>Secure form</h3><p>Send a detailed report online, with the option to remain anonymous.</p><button onClick={() => openReport()}>Open reporting form <ArrowRight size={15} /></button></div>
            </div>
            <div className="portal-report-guidance"><CircleHelp size={20} /><p><strong>Not sure what to include?</strong> Tell us where it happened, when you saw it, and what is happening now. Do not put yourself in danger to gather information.</p></div>
          </div>
        </section>

        <section className="portal-partners" id="architecture">
          <div className="portal-container portal-partners-inner">
            <div><Landmark size={25} /><span><strong>One coordinated network</strong><p>Response partners share verified information and clear handovers.</p></span></div>
            <ul><li>Nigeria Police Force</li><li>Operation Whirl Stroke</li><li>NSCDC Agro-Rangers</li><li>Benue SEMA</li><li>Community Watch</li></ul>
          </div>
        </section>

        <section className="portal-closing">
          <div className="portal-container portal-closing-inner">
            <div><span>Your report can help protect someone else.</span><h2>See something? Say something.</h2></div>
            <button onClick={() => openReport()}>Report an incident <ArrowRight size={18} /></button>
          </div>
        </section>
      </main>

      <footer className="portal-footer">
        <div className="portal-container portal-footer-grid">
          <div><Brand light /><p>Conflict Early Warning and Early Response System.<br />Serving communities across Benue South.</p></div>
          <div><strong>Public information</strong><a href="#zone-c">About CEWERS</a><a href="#lgas">Local areas</a><a href="#channels">Ways to report</a></div>
          <div><strong>Get help</strong><a href="tel:112">Emergency: 112</a><button onClick={() => openReport()}>Report online</button><Link to="/login">Operator sign in</Link></div>
        </div>
        <div className="portal-container portal-footer-bottom"><span>© 2026 Benue State Government</span><span><Clock3 size={13} /> Incident desk available 24 hours</span></div>
      </footer>

      {selectedLga && (
        <div className="portal-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setSelectedLga(null); }}>
          <section className="portal-modal" role="dialog" aria-modal="true" aria-labelledby="lga-modal-title">
            <div className="portal-modal-header"><div><span>Local area profile</span><h2 id="lga-modal-title">{selectedLga.name} LGA</h2></div><button onClick={() => setSelectedLga(null)} aria-label="Close local area profile"><X size={20} /></button></div>
            <div className="portal-modal-body">
              <div className="portal-lga-facts"><div><span>Administrative centre</span><strong>{selectedLga.capital}</strong></div><div><span>Wards</span><strong>{selectedLga.wardCount}</strong></div><div><span>Estimated population</span><strong>{selectedLga.populationEstimate?.toLocaleString() ?? 'Not available'}</strong></div></div>
              <div><span className="portal-field-label">Local response focus</span><p className="portal-focus-text">{selectedLga.focus}</p></div>
              <div><span className="portal-field-label">Area overview</span><p>{selectedLga.threatDescription}</p></div>
              <div><span className="portal-field-label">Current operational picture</span><ul className="portal-asset-list"><li><Radio size={14} />Alert level: {selectedLga.currentAlertLevel}</li><li><AlertTriangle size={14} />Open incidents: {selectedLga.openIncidentCount}</li></ul></div>
            </div>
            <div className="portal-modal-footer"><button className="portal-secondary-button" onClick={() => setSelectedLga(null)}>Close</button><button className="portal-primary-action" onClick={() => openReport(selectedLga.code)}>Report in {selectedLga.name} <ArrowRight size={16} /></button></div>
          </section>
        </div>
      )}

      {reportModalOpen && (
        <div className="portal-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) closeReport(); }}>
          <section className="portal-modal" role="dialog" aria-modal="true" aria-labelledby="report-modal-title">
            <div className="portal-modal-header"><div><span>Public incident report</span><h2 id="report-modal-title">Tell the response team what happened</h2></div><button onClick={closeReport} aria-label="Close incident report"><X size={20} /></button></div>
            {reportSuccess ? (
              <div className="portal-success"><CheckCircle2 size={42} /><h3>Your report has been sent</h3><p>The incident desk will review the information and begin the appropriate verification and response process.</p><div><span>Your tracking reference</span><strong>{reportSuccess}</strong></div><button className="portal-primary-action" onClick={closeReport}>Done</button></div>
            ) : (
              <form onSubmit={handleCitizenSubmit}>
                <div className="portal-modal-body portal-form">
                  {reportError && <div className="portal-form-error" role="alert"><AlertTriangle size={17} />{reportError}</div>}
                  <div className="portal-form-grid">
                    <label>Local Government Area<select value={lgaCode} onChange={(e) => { setLgaCode(e.target.value); setWardId(''); }} required>{zoneCLgas.map((lga) => <option key={lga.code} value={lga.code}>{lga.name} LGA</option>)}</select></label>
                    <label>Ward<select value={wardId} onChange={(e) => setWardId(e.target.value)} required disabled={wardsLoading || !wards?.length}><option value="">{wardsLoading ? 'Loading wards…' : 'Select ward'}</option>{wards?.map((ward) => <option key={ward.id} value={ward.id}>{ward.name}</option>)}</select></label>
                    <label>What are you reporting?<select value={category} onChange={(e) => setCategory(e.target.value)} required><option value="SUSPICIOUS_GATHERING">Suspicious gathering or movement</option><option value="ARMED_GROUP_MOVEMENT">Armed group movement</option><option value="CROP_DESTRUCTION">Crop destruction or grazing</option><option value="ATTACK_IN_PROGRESS">Attack in progress</option><option value="KIDNAPPING">Kidnapping or abduction</option><option value="HIGHWAY_ROBBERY">Highway robbery</option><option value="LAND_BOUNDARY_DISPUTE">Boundary or land dispute</option><option value="WEAPON_SIGHTING">Illegal weapon sighting</option><option value="RUMOUR_VERIFICATION">Rumour verification</option></select></label>
                  </div>
                  <label>What happened, and where?<textarea rows={5} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Include the village or landmark, time observed, and what you saw. Do not approach danger to gather details." required /></label>
                  <label>Phone number <span>(optional)</span><input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="For example, +234 800 000 0000" /><small><LockKeyhole size={13} /> Leave this blank to remain anonymous.</small></label>
                  <p className="portal-form-help"><AlertTriangle size={15} /> If someone is in immediate danger, call 112 instead of waiting for an online response.</p>
                </div>
                <div className="portal-modal-footer"><button type="button" className="portal-secondary-button" onClick={closeReport}>Cancel</button><button type="submit" className="portal-primary-action" disabled={reportSubmitting}>{reportSubmitting ? 'Sending report…' : 'Send secure report'} {!reportSubmitting && <ArrowRight size={16} />}</button></div>
              </form>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
