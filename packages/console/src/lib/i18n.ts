/**
 * Public Portal i18n — English / Idoma.
 *
 * `t()` falls back to English for any key missing from a translation
 * dictionary, so a partial Idoma dictionary never breaks the page —
 * untranslated sections simply render in English until a native speaker
 * supplies and verifies the wording.
 *
 * ── HOW TO ADD / CORRECT IDOMA ────────────────────────────────────────────
 * Fill entries in DICT.id below using the English values in DICT.en as the
 * source. Keep proper nouns (Benue South, Otukpo, USSD, SMS, LGA, hotline
 * numbers) unchanged. Diacritics may be used — the UI font supports them.
 */

export type Lang = 'en' | 'id';

export const LANGS: { code: Lang; label: string; short: string }[] = [
  { code: 'en', label: 'English', short: 'EN' },
  { code: 'id', label: 'Idoma', short: 'IDOMA' },
];

const EN: Record<string, string> = {
  // Top telemetry ribbon
  'ribbon.live': 'LIVE C2 TELEMETRY FEED',
  'ribbon.sector': 'BENUE STATE HOMELAND SECURITY • ZONE C OPERATIONAL SECTOR',
  'ribbon.defcon': 'DEFCON 4 • ELEVATED READINESS',
  // Header nav
  'nav.overview': 'Strategic Overview',
  'nav.lgas': '9 LGAs Matrix',
  'nav.situations': 'Critical Flashpoints',
  'nav.channels': 'Public Reporting',
  'nav.agencies': 'Security Agencies',
  'header.subtitle': 'Conflict Early Warning & Early Response System',
  'header.report': 'REPORT INCIDENT',
  'header.portal': 'C2 PORTAL',
  'header.login': 'OPERATOR LOGIN',
  // Hero
  'hero.badge': 'BENUE STATE HOMELAND SECURITY COMMAND • ZONE C SECTOR',
  'hero.title1': 'Real-Time Conflict Early Warning & Rapid Response Across',
  'hero.title2': 'Benue South',
  'hero.lead':
    'CEWERS connects community reports, local responders, and security agencies across Benue South—so early signs of conflict can be verified and acted on before lives and livelihoods are put at risk.',
  // Hotline strip
  'hot.ussdLabel': '📱 Free USSD Code',
  'hot.ussdSub': 'Any Basic Phone',
  'hot.smsLabel': '✉️ SMS Keyword',
  'hot.smsSub': 'CEW <Report>',
  'hot.voiceLabel': '📞 Emergency Voice',
  'hot.voiceSub': 'Toll-Free 24/7',
  'hot.forceLabel': '🛡️ Active Force',
  'hot.forceSub': '100% Coverage',
  // CTAs
  'cta.report': 'SUBMIT CITIZEN REPORT (ANONYMOUS)',
  'cta.explore': 'EXPLORE 9 LGAs',
  // Readiness HUD
  'hud.title': 'Zone C Force Readiness HUD',
  'hud.sub': 'Otukpo Main C2 Operations Centre',
  'hud.status': 'STATUS: SECURE',
  'hud.stat1l': 'Registered LGAs',
  'hud.stat1s': 'Ado to Otukpo',
  'hud.stat2l': 'EWI Sensor Nodes',
  'hud.stat2s': 'Live Grassroots Stream',
  'hud.stat3l': 'Avg Response Time',
  'hud.stat3s': 'QRF Dispatch Protocol',
  'hud.stat4l': 'Standard SOPs',
  'hud.stat4s': 'Automated Triggers',
  'hud.readiness': 'Critical Sector Readiness',
  'hud.readinessVal': '89.4% Operational',
  'hud.restricted': 'ACCESS RESTRICTED COMMAND CONSOLE',
  // Geography section
  'sec1.kicker': 'Geopolitical Heartland',
  'sec1.title': 'Strategic Geography of Benue State Zone C',
  'sec1.sub':
    'Benue South (Zone C) comprises the 9 Idoma and Igede speaking local governments, serving as the essential economic bridge and food security artery connecting the agricultural savannah of North-Central Nigeria to the southeastern and southern trading hubs.',
  'geo.1': 'Agricultural Food Basket',
  'geo.2': 'Interstate Transit Highway',
  'geo.3': 'River Benue & Borderlands',
  // LGAs section
  'sec2.kicker': 'Jurisdictional Matrix',
  'sec2.title': 'The 9 LGAs of Benue South',
  'sec2.sub': 'Click any Local Government Area to inspect critical flashpoints and stationed resources.',
  'sec2.note': 'Total 92 Wards Monitored 24/7',
  'lga.inspect': 'Inspect →',
  // Critical situations section
  'sec3.kicker': 'Tactical Surveillance',
  'sec3.title': 'Critical Situations & Early Warning Protocols',
  'sec3.sub':
    'How the CEWERS platform actively detects, triages, and responds to high-consequence threats across Zone C before violence occurs.',
  'sec3.sops': 'Operational SOPs:',
  // Reporting channels section
  'sec4.kicker': 'Civic Access',
  'sec4.title': '4 Ways Citizens Can Report an Incident',
  'sec4.sub':
    'Accessible to every citizen across Benue South regardless of phone type, network provider, or internet connection.',
  'ch1.title': '1. USSD Shortcode',
  'ch1.desc':
    'Dial on any feature phone with zero internet or data. Multi-language interactive menu in English, Idoma, Igede, and Hausa.',
  'ch2.title': '2. SMS Shortcode',
  'ch2.desc':
    'Send CEW <TYPE> <DETAILS> (e.g. CEW KIDNAPPING Road near Otukpo). Automated receipt & tracking reference issued immediately.',
  'ch3.title': '3. 24/7 Hotline',
  'ch3.desc':
    'Direct voice connection to the Otukpo Situation Room dispatch operators for live audio emergency coordination and ambulance routing.',
  'ch4.title': '4. Direct Web Portal',
  'ch4.desc':
    'Submit directly online with optional GPS pin and anonymity guarantee. 256-bit encrypted data protection.',
  'ch4.launch': 'Launch Web Form ↗',
  // Agencies section
  'sec5.kicker': 'Multi-Agency Integration',
  'sec5.title': 'Unified Command & Security Architecture',
  'sec5.sub':
    'Coordinated operational dispatch connecting federal, state, and grassroots defense assets into one command umbrella.',
  // Footer
  'footer.brand': 'BENUE STATE HOMELAND SECURITY (ZONE C)',
  'footer.name': 'Conflict Early Warning & Early Response System (CEWERS)',
  'footer.c2': 'C2 Situation Room →',
  'footer.rights': '© 2026 Benue State Government • All Rights Reserved',
  // LGA modal
  'modal.capital': 'Capital:',
  'modal.focus': 'Strategic Security Focus',
  'modal.profile': 'Threat Profile & Surveillance Details',
  'modal.assets': 'Stationed Assets & Infrastructure',
  // Report modal
  'report.title': 'Public Incident Submission',
  'report.sub': 'Directly relayed to Otukpo C2 Dispatch',
  'report.successTitle': 'Report Successfully Relayed',
  'report.successMsg':
    'Your incident alert has been registered and transmitted to the Zone C Command & Control Situation Room for immediate triage and dispatch.',
  'report.ref': 'Tracking Reference:',
  'report.done': 'Done',
  'report.lga': 'Local Government Area',
  'report.cat': 'Incident Category',
  'report.desc': 'Incident Description & Exact Location (Wards/Villages/Landmarks)',
  'report.phone': 'Reporter Contact Phone (Optional - Leave blank for Anonymous)',
  'report.anon': '🔒 Protected under public safety anonymity protocol.',
  'report.cancel': 'Cancel',
  'report.submit': 'Submit to Situation Room →',
  'report.submitting': 'Relaying to C2 Dispatch...',
  'report.in': 'Report in',
};

/**
 * Idoma dictionary — SEED / DRAFT.
 *
 * Every landing-page key is listed with `null` so translators can fill
 * exactly what is missing. `t()` shows English whenever the value is
 * null/missing, so the Idoma mode is safe to ship at any coverage level.
 * Proper nouns and hotline numbers stay identical in both languages.
 */
const ID: Record<string, string | null> = {
  // ── Fill with verified Idoma translations ──────────────────────────────
  'ribbon.live': null,
  'ribbon.sector': null,
  'ribbon.defcon': null,
  'nav.overview': null,
  'nav.lgas': null,
  'nav.situations': null,
  'nav.channels': null,
  'nav.agencies': null,
  'header.subtitle': null,
  'header.report': null,
  'header.portal': null,
  'header.login': null,
  'hero.badge': null,
  'hero.title1': null,
  'hero.title2': 'Benue South', // proper noun — identical
  'hero.lead': null,
  'hot.ussdLabel': null,
  'hot.ussdSub': null,
  'hot.smsLabel': null,
  'hot.smsSub': 'CEW <Report>',
  'hot.voiceLabel': null,
  'hot.voiceSub': null,
  'hot.forceLabel': null,
  'hot.forceSub': null,
  'cta.report': null,
  'cta.explore': null,
  'hud.title': null,
  'hud.sub': null,
  'hud.status': null,
  'hud.stat1l': null,
  'hud.stat1s': null,
  'hud.stat2l': null,
  'hud.stat2s': null,
  'hud.stat3l': null,
  'hud.stat3s': null,
  'hud.stat4l': null,
  'hud.stat4s': null,
  'hud.readiness': null,
  'hud.readinessVal': null,
  'hud.restricted': null,
  'sec1.kicker': null,
  'sec1.title': null,
  'sec1.sub': null,
  'geo.1': null,
  'geo.2': null,
  'geo.3': null,
  'sec2.kicker': null,
  'sec2.title': null,
  'sec2.sub': null,
  'sec2.note': null,
  'lga.inspect': null,
  'sec3.kicker': null,
  'sec3.title': null,
  'sec3.sub': null,
  'sec3.sops': null,
  'sec4.kicker': null,
  'sec4.title': null,
  'sec4.sub': null,
  'ch1.title': null,
  'ch1.desc': null,
  'ch2.title': null,
  'ch2.desc': null,
  'ch3.title': null,
  'ch3.desc': null,
  'ch4.title': null,
  'ch4.desc': null,
  'ch4.launch': null,
  'sec5.kicker': null,
  'sec5.title': null,
  'sec5.sub': null,
  'footer.brand': null,
  'footer.name': null,
  'footer.c2': null,
  'footer.rights': null,
  'modal.capital': null,
  'modal.focus': null,
  'modal.profile': null,
  'modal.assets': null,
  'report.title': null,
  'report.sub': null,
  'report.successTitle': null,
  'report.successMsg': null,
  'report.ref': null,
  'report.done': null,
  'report.lga': null,
  'report.cat': null,
  'report.desc': null,
  'report.phone': null,
  'report.anon': null,
  'report.cancel': null,
  'report.submit': null,
  'report.submitting': null,
  'report.in': null,
};

const DICT: Record<Lang, Record<string, string | null>> = {
  en: EN,
  id: ID,
};

export type Translate = (key: string) => string;

export function makeT(lang: Lang): Translate {
  return (key: string): string => {
    const val = DICT[lang]?.[key];
    if (typeof val === 'string' && val.length > 0) return val;
    return EN[key] ?? key;
  };
}
