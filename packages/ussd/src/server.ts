/** Authenticated CEWERS USSD/SMS/Voice gateway for Africa's Talking. */
import express, { type NextFunction, type Request, type Response } from 'express';
import { timingSafeEqual } from 'crypto';
import africastalking from 'africastalking';
import { IncidentCategory, Channel, BENUE_SOUTH_LGAS, type CreateIncidentDto, type Incident } from '@cewers/shared';
import { handleUssd } from './menus.js';
import { parseSms, smsReportToDto, buildHelpReply } from './sms.js';
import { createSessionStore } from './session-store.js';

const isProduction = process.env.NODE_ENV === 'production';
const requiredInProduction = ['CHANNEL_API_KEY', 'GATEWAY_CALLBACK_TOKEN', 'REDIS_URL', 'API_BASE_URL', 'AT_USERNAME', 'AT_API_KEY'];
if (isProduction) {
  const missing = requiredInProduction.filter((key) => !process.env[key]);
  if (missing.length) throw new Error(`Missing production gateway configuration: ${missing.join(', ')}`);
  if ((process.env.API_BASE_URL || '').includes('localhost')) throw new Error('API_BASE_URL must not use localhost in production');
}

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', process.env.TRUST_PROXY === 'true' ? 1 : false);
app.use(express.urlencoded({ extended: true, limit: '32kb' }));
app.use(express.json({ limit: '32kb' }));

const PORT = parseInt(process.env.USSD_PORT || '4001', 10);
const API_BASE = process.env.API_BASE_URL || process.env.AT_CALLBACK_BASE_URL || 'http://localhost:4000';
const sessionStore = await createSessionStore();
const atClient = process.env.AT_USERNAME && process.env.AT_API_KEY
  ? africastalking({ username: process.env.AT_USERNAME, apiKey: process.env.AT_API_KEY })
  : null;
const atSms = atClient?.SMS;

const callbackWindows = new Map<string, { startsAt: number; count: number }>();
function callbackRateLimit(req: Request, res: Response, next: NextFunction) {
  const now = Date.now();
  const current = callbackWindows.get(req.ip || 'unknown');
  if (!current || now - current.startsAt >= 60_000) {
    callbackWindows.set(req.ip || 'unknown', { startsAt: now, count: 1 });
    return next();
  }
  current.count++;
  if (current.count > 120) return res.status(429).json({ status: 'error', message: 'Too many requests' });
  if (callbackWindows.size > 10_000) callbackWindows.clear();
  next();
}

function authenticateCallback(req: Request, res: Response, next: NextFunction) {
  const expected = process.env.GATEWAY_CALLBACK_TOKEN;
  // Local development may omit the token; production startup rejects that configuration.
  if (!expected && !isProduction) return next();
  const receivedValue = req.get('x-callback-token') || (typeof req.query.token === 'string' ? req.query.token : '');
  const received = Buffer.from(receivedValue);
  const expectedBuffer = Buffer.from(expected || '');
  if (received.length !== expectedBuffer.length || !timingSafeEqual(received, expectedBuffer)) {
    return res.status(401).json({ status: 'error', message: 'Invalid callback token' });
  }
  next();
}

async function submitToApi(dto: CreateIncidentDto, phone: string, lgaCode?: string): Promise<{ reference: string }> {
  let lgaId = dto.lgaId;
  if (!lgaId && lgaCode) {
    const lgaResponse = await fetch(`${API_BASE}/api/lgas/${encodeURIComponent(lgaCode)}`);
    if (!lgaResponse.ok) throw new Error('The selected LGA could not be verified');
    const lga = await lgaResponse.json();
    lgaId = lga.id;
  }
  if (!lgaId && !dto.wardId && !dto.geo) throw new Error('Include a valid Benue South LGA name in the report');
  const res = await fetch(`${API_BASE}/api/channels/incident`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-channel-key': process.env.CHANNEL_API_KEY || '' },
    body: JSON.stringify({
      category: dto.category,
      description: dto.description,
      lng: dto.geo?.lng,
      lat: dto.geo?.lat,
      lgaId,
      wardId: dto.wardId,
      channel: dto.channel,
      reporterPhone: phone,
      priorityHint: dto.priorityHint,
    }),
  });
  if (!res.ok) {
    const error = await res.json().catch(() => null);
    throw new Error(error?.message || `API error: ${res.status}`);
  }
  const incident: Incident = await res.json();
  return { reference: incident.reference };
}

async function trackFromApi(reference: string): Promise<string> {
  const res = await fetch(`${API_BASE}/api/channels/incidents/${encodeURIComponent(reference)}/status`);
  if (!res.ok) return `${reference}: Not found`;
  const inc = await res.json();
  return `${reference}: ${inc.status.replace(/_/g, ' ')} • ${inc.priority}`;
}

async function sendSms(to: string, message: string) {
  if (!atSms) {
    if (isProduction) throw new Error('Africa\'s Talking SMS is not configured');
    console.log('[SMS] Local delivery mock invoked');
    return;
  }
  await atSms.send({ to: [to], message, ...(process.env.AT_SENDER_ID ? { from: process.env.AT_SENDER_ID } : {}) });
}

app.get('/health', (_req, res) => res.json({ status: 'ok', service: 'cewers-gateway' }));

app.post('/ussd', callbackRateLimit, authenticateCallback, async (req, res) => {
  const { sessionId, phoneNumber, text, serviceCode } = req.body;
  if (!sessionId || !phoneNumber || typeof text !== 'string') return res.status(400).send('END Invalid callback payload');
  console.log(`[USSD] Callback received for session ${String(sessionId).slice(0, 8)}`);
  try {
    const result = await handleUssd({ sessionId, phoneNumber, text, serviceCode }, submitToApi, sessionStore);
    res.send(`${result.action} ${result.text}`);
  } catch (err: any) {
    console.error('[USSD] Error:', err.message);
    res.send('END Error. Please call 112.');
  }
});

app.post('/sms', callbackRateLimit, authenticateCallback, async (req, res) => {
  const { from, text, id } = req.body;
  if (!from || typeof text !== 'string') return res.status(400).json({ status: 'error', message: 'Invalid callback payload' });
  console.log(`[SMS] Callback received: ${String(id || 'unknown').slice(0, 24)}`);
  try {
    const report = parseSms(from, text);
    let reply: string;
    if (report.isHelp) {
      reply = buildHelpReply();
    } else if (report.isTracking && report.trackRef) {
      reply = await trackFromApi(report.trackRef);
    } else {
      const dto = smsReportToDto(report);
      const upperText = text.toUpperCase();
      const lga = BENUE_SOUTH_LGAS.find((item) => upperText.includes(item.name.toUpperCase()));
      const result = await submitToApi(dto, from, lga?.code);
      reply = `Received. Ref: ${result.reference}`;
    }
    await sendSms(from, reply);
    console.log('[SMS] Reply delivered');
    res.json({ status: 'ok', ...(isProduction ? {} : { reply }) });
  } catch (err: any) {
    console.error('[SMS] Error:', err.message);
    res.json({ status: 'error', message: 'The report could not be processed' });
  }
});

app.post('/voice', callbackRateLimit, authenticateCallback, async (req, res) => {
  const { recordingUrl, isActive, lgaCode } = req.body;
  if (recordingUrl) {
    console.log('[VOICE] Recording callback received');
    try {
      const dto: CreateIncidentDto = {
        category: IncidentCategory.SUSPICIOUS_GATHERING,
        description: `Voice Report\nRecording: ${recordingUrl}`,
        channel: Channel.VOICE,
        anonymous: true,
      };
      const result = await submitToApi(dto, req.body.callerNumber || '', lgaCode);
      console.log(`[VOICE] Report submitted: ${result.reference}`);
    } catch (err: any) {
      console.error('[VOICE] Error submitting:', err.message);
    }
  }

  if (isActive === '1') {
    res.set('Content-Type', 'text/xml');
    res.send(`<?xml version="1.0" encoding="UTF-8"?>
<Response>
  <Say voice="woman" playBeep="true">CEWERS Emergency Line. Your call is being recorded. Please state your emergency.</Say>
  <Record maxLength="120" playBeep="true"/>
</Response>`);
  } else {
    res.json({ status: 'ok' });
  }
});

if (!isProduction && process.env.ENABLE_USSD_SIMULATOR !== 'false') {
  app.get('/simulator', (_req, res) => {
    res.send(`
      <!DOCTYPE html><html><head><title>CEWERS USSD Simulator</title>
      <style>body{font-family:monospace;background:#1A2330;color:#D4875A;padding:40px}.phone{width:300px;background:#0D1419;border:3px solid #D4875A;border-radius:20px;padding:20px;margin:0 auto}.screen{background:#1a2a1a;color:#00ff00;padding:15px;min-height:200px;border-radius:8px;font-size:13px;white-space:pre-wrap}input{width:100%;padding:10px;margin:5px 0;background:#233040;border:1px solid #D4875A;color:#fff;border-radius:5px}button{width:100%;padding:12px;background:#D4875A;color:#fff;border:0;border-radius:5px;margin-top:5px}</style></head>
      <body><div class="phone"><h3>CEWERS USSD</h3><div class="screen" id="screen">Dial *937*100# to start</div>
      <input id="input" placeholder="Enter choice..." /><button onclick="sendUssd()">Send</button><button onclick="newSession()">New Session</button>
      <h4>SMS Test</h4><input id="smsfrom" placeholder="Phone" /><input id="smstext" placeholder="CEW KIDNAPPING Otukpo details" /><button onclick="sendSms()">Send SMS</button></div>
      <script>let sessionText='';let sessionId='test'+Date.now();const token=new URLSearchParams(location.search).get('token')||'';const suffix=token?'?token='+encodeURIComponent(token):'';
      async function sendUssd(){const val=document.getElementById('input').value;sessionText=sessionText?sessionText+'*'+val:val;const res=await fetch('/ussd'+suffix,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'sessionId='+sessionId+'&phoneNumber=+2348012345678&text='+encodeURIComponent(sessionText)+'&serviceCode=*937*100#'});const text=await res.text();document.getElementById('screen').textContent=text;document.getElementById('input').value='';if(text.startsWith('END')){sessionText='';sessionId='test'+Date.now()}}
      function newSession(){sessionText='';sessionId='test'+Date.now();document.getElementById('screen').textContent='New session started'}
      async function sendSms(){const from=document.getElementById('smsfrom').value;const text=document.getElementById('smstext').value;const res=await fetch('/sms'+suffix,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:'from='+encodeURIComponent(from)+'&to=20379&text='+encodeURIComponent(text)+'&id=sms'+Date.now()});const data=await res.json();document.getElementById('screen').textContent=JSON.stringify(data)}</script></body></html>`);
  });
}

app.listen(PORT, () => {
  console.log(`CEWERS telecom gateway listening on port ${PORT} (${isProduction ? 'production' : 'development'})`);
});
