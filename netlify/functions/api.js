// NPL 2027 — Netlify Function (zero external dependencies)
// Uses native fetch (Node 18+) to call Supabase REST API directly.
const crypto = require('crypto');

const SUPABASE_URL = 'https://bjkbgwosphcaygalqrsh.supabase.co';
const SUPABASE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImJqa2Jnd29zcGhjYXlnYWxxcnNoIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5NzUzNzExOSwiZXhwIjoyMTEzMTEzMTE5fQ.W7JD6DUAJSQLUDcHUoO4xIMEaIEHPr2HNgrZnfqbn6c';
const ADMIN_TOKEN_SECRET = 'npl2027-kinwat-secret-key-x9z2';
const DEFAULT_ADMIN_USER_SHA256 = 'a436b943fc6c61a9409f3b8f1cbaa1184a486e9b70298a921451109e01f51e88';
const DEFAULT_ADMIN_PASS_SHA256 = 'b4fbddca9c706128e10822d4bf440590f5a46420a10531aa80fdc743ccf8d615';
const REGISTRATION_CLOSE_MS = new Date('2026-12-28T23:59:59+05:30').getTime();
const WHATSAPP_DISPLAY = '9356902498';
const TOKEN_TTL_MS = 24 * 60 * 60 * 1000;
const MAX_PLAYERS = 300;

const KINWAT_PINCODES = new Set([
  '431801','431802','431803','431804','431805','431806','431807',
  '431808','431809','431810','431811','431812','431813','431721','431722',
]);

// ==================== Supabase REST client ====================
const sb = {
  headers: {
    'apikey': SUPABASE_KEY,
    'Authorization': `Bearer ${SUPABASE_KEY}`,
    'Content-Type': 'application/json',
    'Prefer': 'return=representation',
  },

  async query(table, params = '') {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}${params}`, { headers: this.headers });
    if (!r.ok) throw new Error(`Supabase query error: ${await r.text()}`);
    return r.json();
  },

  async count(table, params = '') {
    const h = { ...this.headers, 'Prefer': 'count=exact', 'Range-Unit': 'items' };
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}${params}`, { method: 'HEAD', headers: h });
    if (!r.ok) throw new Error(`Supabase count error ${r.status}`);
    const cr = r.headers.get('content-range') || '0/0';
    return Number(cr.split('/')[1]) || 0;
  },

  async insert(table, row) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
      method: 'POST', headers: this.headers, body: JSON.stringify(row),
    });
    if (!r.ok) throw new Error(`Supabase insert error: ${await r.text()}`);
    const data = await r.json();
    return Array.isArray(data) ? data[0] : data;
  },

  async upsert(table, row, onConflict) {
    const h = { ...this.headers, 'Prefer': `return=representation,resolution=merge-duplicates` };
    const url = `${SUPABASE_URL}/rest/v1/${table}?on_conflict=${onConflict}`;
    const r = await fetch(url, { method: 'POST', headers: h, body: JSON.stringify(row) });
    if (!r.ok) throw new Error(`Supabase upsert error: ${await r.text()}`);
    return r.json();
  },

  async update(table, row, match) {
    const params = Object.entries(match).map(([k,v]) => `${k}=eq.${encodeURIComponent(v)}`).join('&');
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, {
      method: 'PATCH', headers: this.headers, body: JSON.stringify(row),
    });
    if (!r.ok) throw new Error(`Supabase update error: ${await r.text()}`);
    return r.json();
  },

  async delete(table, match) {
    const params = Object.entries(match).map(([k,v]) => `${k}=eq.${encodeURIComponent(v)}`).join('&');
    const h = { ...this.headers, 'Prefer': 'return=minimal' };
    const r = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, { method: 'DELETE', headers: h });
    if (!r.ok) throw new Error(`Supabase delete error: ${await r.text()}`);
    return true;
  },

  async rpc(fn, args = {}) {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
      method: 'POST', headers: this.headers, body: JSON.stringify(args),
    });
    if (!r.ok) throw new Error(`Supabase rpc error: ${await r.text()}`);
    return r.json();
  },
};

// ==================== Verhoeff ====================
const D_TABLE = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const P_TABLE = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
function verifyVerhoeff(n) { let c=0; const d=n.split('').map(Number).reverse(); for(let i=0;i<d.length;i++) c=D_TABLE[c][P_TABLE[i%8][d[i]]]; return c===0; }

// ==================== Helpers ====================
function cleanText(val, max=100) { return String(val??'').trim().replace(/\s+/g,' ').slice(0,max); }
function sanitizeMobile(val) { const d=String(val??'').replace(/\D/g,''); if(d.length===12&&d.startsWith('91')) return d.slice(2); if(d.length===11&&d.startsWith('0')) return d.slice(1); return d; }
function cleanAadhaar(raw) { return String(raw??'').replace(/[\s-]/g,''); }
function formatAadhaar(d) { return d.replace(/(\d{4})(?=\d)/g,'$1 '); }
function maskAadhaar(d) { return d.length===12?`XXXX XXXX ${d.slice(8)}`:'XXXX XXXX XXXX'; }
function isValidImageDataUrl(val) { return typeof val==='string'&&/^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(val)&&val.length<=2500000; }
function sha256Hex(text) { return crypto.createHash('sha256').update(String(text??''),'utf8').digest('hex'); }
function timingSafeEqualStr(a,b) { const ab=Buffer.from(String(a)),bb=Buffer.from(String(b)); return ab.length===bb.length&&crypto.timingSafeEqual(ab,bb); }

function validateAadhaarNumber(raw) {
  const digits = cleanAadhaar(raw);
  if (!/^\d{12}$/.test(digits)) return { valid:false, digits, error:'Aadhaar number must be exactly 12 digits.' };
  if (/^[01]/.test(digits)) return { valid:false, digits, error:'Invalid Aadhaar: cannot start with 0 or 1.' };
  if (/^(\d)\1{11}$/.test(digits)) return { valid:false, digits, error:'Invalid Aadhaar: repeated digit pattern.' };
  if (!verifyVerhoeff(digits)) return { valid:false, digits, error:'Invalid Aadhaar: failed Verhoeff checksum.' };
  return { valid:true, digits, formatted:formatAadhaar(digits), masked:maskAadhaar(digits) };
}

function jsonResp(data, status=200) {
  return { statusCode:status, headers:{'Content-Type':'application/json','Cache-Control':'no-store','Access-Control-Allow-Origin':'*'}, body:JSON.stringify(data) };
}

function readBody(event, maxBytes=6*1024*1024) {
  let raw = typeof event.body==='string' ? event.body : '';
  if (event.isBase64Encoded) raw = Buffer.from(raw,'base64').toString('utf8');
  if (raw.length > maxBytes*1.4) throw new Error('Request payload too large.');
  return raw ? JSON.parse(raw) : {};
}

// ==================== Admin token ====================
function b64url(buf) { return Buffer.from(buf).toString('base64url'); }
function signToken() {
  const payload = b64url(JSON.stringify({ exp: Date.now()+TOKEN_TTL_MS }));
  const sig = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}
function verifyToken(event) {
  const h = event.headers['authorization']||event.headers['Authorization']||'';
  const m = h.match(/^Bearer\s+(.+)$/i);
  if (!m) return false;
  const [payload,sig] = m[1].split('.');
  if (!payload||!sig) return false;
  const expected = crypto.createHmac('sha256', ADMIN_TOKEN_SECRET).update(payload).digest('base64url');
  if (!timingSafeEqualStr(sig, expected)) return false;
  try { const d=JSON.parse(Buffer.from(payload,'base64url').toString('utf8')); return typeof d.exp==='number'&&Date.now()<d.exp; } catch { return false; }
}

// ==================== Row mapping ====================
function mapRow(row, full=false) {
  if (!row) return null;
  const o = {
    regId:row.reg_id, fullName:row.full_name, mobile:row.mobile, age:row.age,
    taluka:row.taluka, eligible:Boolean(row.eligible), pincode:row.pincode,
    villageOrWard:row.village_or_ward, affiliatedClub:row.affiliated_club,
    playerPhotoThumbDataUrl:row.player_photo_thumb_data_url||'',
    playerPhotoHash:row.player_photo_hash||'',
    aadhaarDigits:row.aadhaar_digits||'', aadhaarFormatted:row.aadhaar_formatted||'',
    aadhaarMasked:row.aadhaar_masked||'', aadhaarVerhoeffValid:Boolean(row.aadhaar_verhoeff_valid),
    aadhaarFrontThumbDataUrl:row.aadhaar_front_thumb_data_url||'',
    aadhaarFrontHash:row.aadhaar_front_hash||'',
    aadhaarBackThumbDataUrl:row.aadhaar_back_thumb_data_url||'',
    aadhaarBackHash:row.aadhaar_back_hash||'',
    paymentScreenshotThumbDataUrl:row.payment_screenshot_thumb_data_url||'',
    paymentScreenshotHash:row.payment_screenshot_hash||'',
    playingRole:row.playing_role, tshirtSize:row.tshirt_size,
    battingStyle:row.batting_style, bowlingStyle:row.bowling_style,
    whatsappContact:row.whatsapp_contact||WHATSAPP_DISPLAY,
    whatsappSent:Boolean(row.whatsapp_sent), whatsappSentAt:row.whatsapp_sent_at||null,
    addedByAdmin:Boolean(row.added_by_admin), status:row.status,
    createdAt:row.created_at, updatedAt:row.updated_at||null,
  };
  if (full) {
    o.playerPhotoDataUrl = row.player_photo_data_url||'';
    o.aadhaarFrontDataUrl = row.aadhaar_front_data_url||'';
    o.aadhaarBackDataUrl = row.aadhaar_back_data_url||'';
    o.paymentScreenshotDataUrl = row.payment_screenshot_data_url||'';
  }
  return o;
}

function toDbRow(r) {
  return {
    reg_id:r.regId, full_name:r.fullName, mobile:r.mobile, age:r.age,
    taluka:r.taluka, eligible:r.eligible, pincode:r.pincode,
    village_or_ward:r.villageOrWard, affiliated_club:r.affiliatedClub,
    player_photo_data_url:r.playerPhotoDataUrl||'',
    player_photo_thumb_data_url:r.playerPhotoThumbDataUrl||'',
    player_photo_hash:r.playerPhotoHash||'',
    aadhaar_digits:r.aadhaarDigits||'', aadhaar_formatted:r.aadhaarFormatted||'',
    aadhaar_masked:r.aadhaarMasked||'', aadhaar_verhoeff_valid:r.aadhaarVerhoeffValid,
    aadhaar_front_data_url:r.aadhaarFrontDataUrl||'',
    aadhaar_front_thumb_data_url:r.aadhaarFrontThumbDataUrl||'',
    aadhaar_front_hash:r.aadhaarFrontHash||'',
    aadhaar_back_data_url:r.aadhaarBackDataUrl||'',
    aadhaar_back_thumb_data_url:r.aadhaarBackThumbDataUrl||'',
    aadhaar_back_hash:r.aadhaarBackHash||'',
    payment_screenshot_data_url:r.paymentScreenshotDataUrl||'',
    payment_screenshot_thumb_data_url:r.paymentScreenshotThumbDataUrl||'',
    payment_screenshot_hash:r.paymentScreenshotHash||'',
    playing_role:r.playingRole, tshirt_size:r.tshirtSize,
    batting_style:r.battingStyle||'Right-Hand',
    bowling_style:r.bowlingStyle||'Right-Arm Medium/Fast',
    whatsapp_contact:r.whatsappContact||WHATSAPP_DISPLAY,
    whatsapp_sent:r.whatsappSent||false, whatsapp_sent_at:r.whatsappSentAt||null,
    added_by_admin:r.addedByAdmin||false, status:r.status||'Pending',
    created_at:r.createdAt, updated_at:r.updatedAt||null,
  };
}

async function getNextRegId() {
  const data = await sb.rpc('next_reg_seq');
  return `NPL2027-${String(Number(data)||1).padStart(3,'0')}`;
}

// ==================== Main handler ====================
async function handleApi(event) {
  // Normalize path
  let path = decodeURIComponent(event.path||'');
  const m2 = path.indexOf('/.netlify/functions/api');
  if (m2 !== -1) path = path.slice(m2 + '/.netlify/functions/api'.length) || '/';
  if (!path.startsWith('/')) path = '/' + path;
  if (!path.startsWith('/api')) path = '/api' + path;
  const method = (event.httpMethod||'GET').toUpperCase();
  const qs = event.queryStringParameters || {};

  // OPTIONS (CORS preflight)
  if (method === 'OPTIONS') {
    return { statusCode:200, headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*','Access-Control-Allow-Methods':'GET,POST,PATCH,DELETE,OPTIONS'}, body:'' };
  }

  // ---- Public stats ----
  if (method==='GET' && path==='/api/stats') {
    const activeCount = await sb.count('registrations','?status=neq.Rejected');
    return jsonResp({ activeCount, maxPlayers:MAX_PLAYERS, isFull: activeCount>=MAX_PLAYERS });
  }

  // ---- Admin login ----
  if (method==='POST' && path==='/api/admin/login') {
    const body = readBody(event, 16*1024);
    const userHash = sha256Hex(String(body?.username||'').trim());
    const passHash = sha256Hex(String(body?.password||''));
    const eu = process.env.ADMIN_USER_SHA256||DEFAULT_ADMIN_USER_SHA256;
    const ep = process.env.ADMIN_PASS_SHA256||DEFAULT_ADMIN_PASS_SHA256;
    if (!timingSafeEqualStr(userHash,eu)||!timingSafeEqualStr(passHash,ep)) {
      return jsonResp({ error:'Invalid admin username or password.' }, 401);
    }
    return jsonResp({ ok:true, token:signToken() });
  }

  // ---- Public registration ----
  if (method==='POST' && path==='/api/registrations') {
    if (Date.now()>REGISTRATION_CLOSE_MS) return jsonResp({ error:'Registration Closed: NPL 2027 registration closed on 28 December 2026.' }, 403);
    const activeCount = await sb.count('registrations','?status=neq.Rejected');
    if (activeCount>=MAX_PLAYERS) return jsonResp({ error:'Registration Full: Maximum 300 players reached.' }, 403);

    const body = readBody(event);
    const fullName = cleanText(body?.fullName,80);
    const mobile = sanitizeMobile(body?.mobile);
    const age = Number(body?.age);
    const pincode = cleanText(body?.pincode,6);
    const villageOrWard = cleanText(body?.villageOrWard,80);
    const affiliatedClub = cleanText(body?.affiliatedClub,80);
    const playingRole = cleanText(body?.playingRole,40);
    const tshirtSize = cleanText(body?.tshirtSize,10);
    const battingStyle = cleanText(body?.battingStyle||'Right-Hand',40);
    const bowlingStyle = cleanText(body?.bowlingStyle||'Right-Arm Medium/Fast',40);

    if (body?.taluka!=='Kinwat') return jsonResp({ error:'Not Eligible: Only Kinwat Taluka players can register.' },400);
    if (fullName.length<2) return jsonResp({ error:'Please enter the player full name.' },400);
    if (!/^[6-9]\d{9}$/.test(mobile)) return jsonResp({ error:'Please enter a valid 10-digit mobile number.' },400);
    if (!Number.isInteger(age)||age<12||age>60) return jsonResp({ error:'Player age must be between 12 and 60.' },400);
    if (!KINWAT_PINCODES.has(pincode)) return jsonResp({ error:'Not Eligible Pincode: Enter a valid Kinwat Taluka pincode.' },400);
    if (villageOrWard.length<2||affiliatedClub.length<2) return jsonResp({ error:'Village/Ward and Club are required.' },400);
    if (!['Batsman','Bowler','All-Rounder','Wicket-Keeper'].includes(playingRole)) return jsonResp({ error:'Please select a valid playing role.' },400);
    if (!['S','M','L','XL','XXL'].includes(tshirtSize)) return jsonResp({ error:'Please select a valid T-Shirt size.' },400);

    const aadhaarCheck = validateAadhaarNumber(body?.aadhaarDigits);
    if (!aadhaarCheck.valid) return jsonResp({ error:aadhaarCheck.error },400);
    if (!isValidImageDataUrl(body?.playerPhotoDataUrl)) return jsonResp({ error:'Please upload a valid Player Photo.' },400);
    if (!isValidImageDataUrl(body?.aadhaarFrontDataUrl)||!isValidImageDataUrl(body?.aadhaarBackDataUrl)) return jsonResp({ error:'Please upload valid Aadhaar Front and Back photos.' },400);

    const aadhaarFrontHash = cleanText(body?.aadhaarFrontHash,128);
    const aadhaarBackHash = cleanText(body?.aadhaarBackHash,128);
    if (aadhaarFrontHash&&aadhaarFrontHash===aadhaarBackHash) return jsonResp({ error:'Aadhaar Front and Back cannot be the same image.' },400);

    // Duplicate checks
    const dupMob = await sb.query('registrations',`?mobile=eq.${mobile}&status=neq.Rejected&select=reg_id&limit=1`);
    if (dupMob&&dupMob.length) return jsonResp({ error:`Mobile ${mobile} already registered (${dupMob[0].reg_id}).` },409);

    const dupAad = await sb.query('registrations',`?aadhaar_digits=eq.${aadhaarCheck.digits}&status=neq.Rejected&select=reg_id&limit=1`);
    if (dupAad&&dupAad.length) return jsonResp({ error:`Aadhaar ${aadhaarCheck.masked} already registered (${dupAad[0].reg_id}).` },409);

    const regId = await getNextRegId();
    const record = {
      regId, fullName, mobile, age, taluka:'Kinwat', eligible:true,
      pincode, villageOrWard, affiliatedClub,
      playerPhotoDataUrl:body.playerPhotoDataUrl,
      playerPhotoThumbDataUrl:isValidImageDataUrl(body?.playerPhotoThumbDataUrl)?body.playerPhotoThumbDataUrl:body.playerPhotoDataUrl,
      playerPhotoHash:cleanText(body?.playerPhotoHash,128),
      aadhaarDigits:aadhaarCheck.digits, aadhaarFormatted:aadhaarCheck.formatted,
      aadhaarMasked:aadhaarCheck.masked, aadhaarVerhoeffValid:true,
      aadhaarFrontDataUrl:body.aadhaarFrontDataUrl,
      aadhaarFrontThumbDataUrl:isValidImageDataUrl(body?.aadhaarFrontThumbDataUrl)?body.aadhaarFrontThumbDataUrl:body.aadhaarFrontDataUrl,
      aadhaarFrontHash,
      aadhaarBackDataUrl:body.aadhaarBackDataUrl,
      aadhaarBackThumbDataUrl:isValidImageDataUrl(body?.aadhaarBackThumbDataUrl)?body.aadhaarBackThumbDataUrl:body.aadhaarBackDataUrl,
      aadhaarBackHash,
      paymentScreenshotDataUrl:isValidImageDataUrl(body?.paymentScreenshotDataUrl)?body.paymentScreenshotDataUrl:'',
      paymentScreenshotThumbDataUrl:isValidImageDataUrl(body?.paymentScreenshotThumbDataUrl)?body.paymentScreenshotThumbDataUrl:(isValidImageDataUrl(body?.paymentScreenshotDataUrl)?body.paymentScreenshotDataUrl:''),
      paymentScreenshotHash:cleanText(body?.paymentScreenshotHash,128),
      playingRole, tshirtSize, battingStyle, bowlingStyle,
      whatsappContact:WHATSAPP_DISPLAY, whatsappSent:false, whatsappSentAt:null,
      addedByAdmin:false, status:'Pending', createdAt:new Date().toISOString(),
    };
    await sb.insert('registrations', toDbRow(record));
    return jsonResp({ ok:true, registration:record }, 201);
  }

  // ---- Public WhatsApp mark ----
  const waMatch = path.match(/^\/api\/registrations\/(NPL2027-\d+)\/whatsapp$/);
  if (method==='POST'&&waMatch) {
    await sb.update('registrations',{ whatsapp_sent:true, whatsapp_sent_at:new Date().toISOString() },{ reg_id:waMatch[1] });
    return jsonResp({ ok:true });
  }

  // ==================== ADMIN ====================
  if (!verifyToken(event)) return jsonResp({ error:'Admin authentication required.' },401);

  // ---- List all players (thumbnails only — full images fetched per player on demand) ----
  if (method==='GET'&&path==='/api/registrations') {
    const rows = await sb.query('registrations','?order=created_at.desc&select=reg_id,full_name,mobile,age,taluka,eligible,pincode,village_or_ward,affiliated_club,player_photo_thumb_data_url,player_photo_hash,aadhaar_digits,aadhaar_formatted,aadhaar_masked,aadhaar_verhoeff_valid,aadhaar_front_thumb_data_url,aadhaar_front_hash,aadhaar_back_thumb_data_url,aadhaar_back_hash,payment_screenshot_thumb_data_url,payment_screenshot_hash,playing_role,tshirt_size,batting_style,bowling_style,whatsapp_contact,whatsapp_sent,whatsapp_sent_at,added_by_admin,status,created_at,updated_at');
    return jsonResp({ registrations:(rows||[]).map(r=>mapRow(r,false)) });
  }

  // ---- Single player GET ----
  const itemMatch = path.match(/^\/api\/registrations\/(NPL2027-\d+)$/);
  if (itemMatch) {
    const regId = itemMatch[1];

    if (method==='GET') {
      const rows = await sb.query('registrations',`?reg_id=eq.${regId}`);
      if (!rows||!rows.length) return jsonResp({ error:'Not found.' },404);
      return jsonResp({ registration:mapRow(rows[0],true) });
    }

    if (method==='PATCH') {
      const rows = await sb.query('registrations',`?reg_id=eq.${regId}`);
      if (!rows||!rows.length) return jsonResp({ error:'Not found.' },404);
      const existing = rows[0];
      const patch = readBody(event);

      const nextMobile = patch.mobile!==undefined ? sanitizeMobile(patch.mobile) : existing.mobile;
      const nextStatus = patch.status!==undefined ? (['Approved','Pending','Rejected'].includes(patch.status)?patch.status:existing.status) : existing.status;

      let nextAadhaarDigits=existing.aadhaar_digits, nextAadhaarFormatted=existing.aadhaar_formatted;
      let nextAadhaarMasked=existing.aadhaar_masked, nextAadhaarValid=existing.aadhaar_verhoeff_valid;
      if (patch.aadhaarDigits!==undefined) {
        const cleaned=cleanAadhaar(patch.aadhaarDigits);
        if (cleaned.length>0) {
          const chk=validateAadhaarNumber(cleaned);
          if (!chk.valid) return jsonResp({ error:chk.error },400);
          nextAadhaarDigits=chk.digits; nextAadhaarFormatted=chk.formatted;
          nextAadhaarMasked=chk.masked; nextAadhaarValid=true;
        } else {
          nextAadhaarDigits=''; nextAadhaarFormatted='Added by Admin';
          nextAadhaarMasked='Added by Admin'; nextAadhaarValid=false;
        }
      }

      const updates = {
        full_name: patch.fullName!==undefined?cleanText(patch.fullName,80):existing.full_name,
        mobile: nextMobile, age: patch.age!==undefined?Number(patch.age):existing.age,
        taluka: patch.taluka!==undefined?(patch.taluka==='Other'?'Other':'Kinwat'):existing.taluka,
        eligible: patch.taluka!==undefined?(patch.taluka==='Kinwat'):Boolean(existing.eligible),
        pincode: patch.pincode!==undefined?cleanText(patch.pincode,6):existing.pincode,
        village_or_ward: patch.villageOrWard!==undefined?cleanText(patch.villageOrWard,80):existing.village_or_ward,
        affiliated_club: patch.affiliatedClub!==undefined?cleanText(patch.affiliatedClub,80):existing.affiliated_club,
        player_photo_data_url: isValidImageDataUrl(patch.playerPhotoDataUrl)?patch.playerPhotoDataUrl:existing.player_photo_data_url,
        player_photo_thumb_data_url: isValidImageDataUrl(patch.playerPhotoThumbDataUrl)?patch.playerPhotoThumbDataUrl:existing.player_photo_thumb_data_url,
        player_photo_hash: patch.playerPhotoHash!==undefined?cleanText(patch.playerPhotoHash,128):existing.player_photo_hash,
        aadhaar_digits:nextAadhaarDigits, aadhaar_formatted:nextAadhaarFormatted,
        aadhaar_masked:nextAadhaarMasked, aadhaar_verhoeff_valid:nextAadhaarValid,
        aadhaar_front_data_url: isValidImageDataUrl(patch.aadhaarFrontDataUrl)?patch.aadhaarFrontDataUrl:existing.aadhaar_front_data_url,
        aadhaar_front_thumb_data_url: isValidImageDataUrl(patch.aadhaarFrontThumbDataUrl)?patch.aadhaarFrontThumbDataUrl:existing.aadhaar_front_thumb_data_url,
        aadhaar_front_hash: patch.aadhaarFrontHash!==undefined?cleanText(patch.aadhaarFrontHash,128):existing.aadhaar_front_hash,
        aadhaar_back_data_url: isValidImageDataUrl(patch.aadhaarBackDataUrl)?patch.aadhaarBackDataUrl:existing.aadhaar_back_data_url,
        aadhaar_back_thumb_data_url: isValidImageDataUrl(patch.aadhaarBackThumbDataUrl)?patch.aadhaarBackThumbDataUrl:existing.aadhaar_back_thumb_data_url,
        aadhaar_back_hash: patch.aadhaarBackHash!==undefined?cleanText(patch.aadhaarBackHash,128):existing.aadhaar_back_hash,
        playing_role: patch.playingRole!==undefined?cleanText(patch.playingRole,40):existing.playing_role,
        tshirt_size: patch.tshirtSize!==undefined?cleanText(patch.tshirtSize,10):existing.tshirt_size,
        batting_style: patch.battingStyle!==undefined?cleanText(patch.battingStyle,40):existing.batting_style,
        bowling_style: patch.bowlingStyle!==undefined?cleanText(patch.bowlingStyle,40):existing.bowling_style,
        status: nextStatus, updated_at: new Date().toISOString(),
      };
      await sb.update('registrations', updates, { reg_id:regId });
      const updated = await sb.query('registrations',`?reg_id=eq.${regId}`);
      return jsonResp({ ok:true, registration:mapRow(updated[0],true) });
    }

    if (method==='DELETE') {
      await sb.delete('registrations',{ reg_id:regId });
      return jsonResp({ ok:true });
    }
  }

  // ---- Admin add player ----
  if (method==='POST'&&path==='/api/admin/registrations') {
    const body = readBody(event);
    const fullName=cleanText(body?.fullName,80), mobile=sanitizeMobile(body?.mobile);
    const age=Number(body?.age), taluka=body?.taluka==='Other'?'Other':'Kinwat';
    const pincode=cleanText(body?.pincode,6), villageOrWard=cleanText(body?.villageOrWard,80);
    const affiliatedClub=cleanText(body?.affiliatedClub,80), playingRole=cleanText(body?.playingRole,40);
    const tshirtSize=cleanText(body?.tshirtSize,10), battingStyle=cleanText(body?.battingStyle||'Right-Hand',40);
    const bowlingStyle=cleanText(body?.bowlingStyle||'Right-Arm Medium/Fast',40);
    const status=['Approved','Pending','Rejected'].includes(body?.status)?body.status:'Approved';

    if (fullName.length<2) return jsonResp({ error:'Please enter the player full name.' },400);
    if (!/^[6-9]\d{9}$/.test(mobile)) return jsonResp({ error:'Please enter a valid 10-digit mobile number.' },400);
    if (!Number.isInteger(age)||age<12||age>60) return jsonResp({ error:'Player age must be between 12 and 60.' },400);

    let aadhaarCheck=null;
    const rawAadhaar=cleanAadhaar(body?.aadhaarDigits);
    if (rawAadhaar.length>0) { aadhaarCheck=validateAadhaarNumber(rawAadhaar); if (!aadhaarCheck.valid) return jsonResp({ error:aadhaarCheck.error },400); }

    const dupMob=await sb.query('registrations',`?mobile=eq.${mobile}&status=neq.Rejected&select=reg_id&limit=1`);
    if (dupMob&&dupMob.length) return jsonResp({ error:`Mobile ${mobile} already registered (${dupMob[0].reg_id}).` },409);

    const regId=await getNextRegId();
    const record={
      regId, fullName, mobile, age, taluka, eligible:taluka==='Kinwat',
      pincode, villageOrWard, affiliatedClub,
      playerPhotoDataUrl:isValidImageDataUrl(body?.playerPhotoDataUrl)?body.playerPhotoDataUrl:'',
      playerPhotoThumbDataUrl:isValidImageDataUrl(body?.playerPhotoThumbDataUrl)?body.playerPhotoThumbDataUrl:(isValidImageDataUrl(body?.playerPhotoDataUrl)?body.playerPhotoDataUrl:''),
      playerPhotoHash:cleanText(body?.playerPhotoHash,128),
      aadhaarDigits:aadhaarCheck?aadhaarCheck.digits:'',
      aadhaarFormatted:aadhaarCheck?aadhaarCheck.formatted:'Added by Admin',
      aadhaarMasked:aadhaarCheck?aadhaarCheck.masked:'Added by Admin',
      aadhaarVerhoeffValid:Boolean(aadhaarCheck),
      aadhaarFrontDataUrl:isValidImageDataUrl(body?.aadhaarFrontDataUrl)?body.aadhaarFrontDataUrl:'',
      aadhaarFrontThumbDataUrl:isValidImageDataUrl(body?.aadhaarFrontThumbDataUrl)?body.aadhaarFrontThumbDataUrl:'',
      aadhaarFrontHash:cleanText(body?.aadhaarFrontHash,128),
      aadhaarBackDataUrl:isValidImageDataUrl(body?.aadhaarBackDataUrl)?body.aadhaarBackDataUrl:'',
      aadhaarBackThumbDataUrl:isValidImageDataUrl(body?.aadhaarBackThumbDataUrl)?body.aadhaarBackThumbDataUrl:'',
      aadhaarBackHash:cleanText(body?.aadhaarBackHash,128),
      playingRole, tshirtSize, battingStyle, bowlingStyle,
      whatsappContact:WHATSAPP_DISPLAY, whatsappSent:false, whatsappSentAt:null,
      addedByAdmin:true, status, createdAt:new Date().toISOString(),
    };
    await sb.insert('registrations',toDbRow(record));
    return jsonResp({ ok:true, registration:record },201);
  }

  // ---- Admin import backup ----
  if (method==='POST'&&path==='/api/admin/import') {
    const body=readBody(event,25*1024*1024);
    const items=Array.isArray(body?.registrations)?body.registrations:null;
    if (!items) return jsonResp({ error:'Invalid backup file format.' },400);
    let imported=0, maxSeq=0;
    for (const item of items) {
      if (!item||!item.regId||!item.fullName) continue;
      await sb.upsert('registrations', toDbRow({
        regId:cleanText(item.regId,40), fullName:cleanText(item.fullName,80),
        mobile:sanitizeMobile(item.mobile), age:Number(item.age)||18,
        taluka:item.taluka==='Other'?'Other':'Kinwat', eligible:item.eligible!==false,
        pincode:cleanText(item.pincode,6), villageOrWard:cleanText(item.villageOrWard,80),
        affiliatedClub:cleanText(item.affiliatedClub,80),
        playerPhotoDataUrl:isValidImageDataUrl(item.playerPhotoDataUrl)?item.playerPhotoDataUrl:'',
        playerPhotoThumbDataUrl:isValidImageDataUrl(item.playerPhotoThumbDataUrl)?item.playerPhotoThumbDataUrl:'',
        playerPhotoHash:cleanText(item.playerPhotoHash,128),
        aadhaarDigits:cleanAadhaar(item.aadhaarDigits), aadhaarFormatted:cleanText(item.aadhaarFormatted,30),
        aadhaarMasked:cleanText(item.aadhaarMasked,30), aadhaarVerhoeffValid:Boolean(item.aadhaarVerhoeffValid),
        aadhaarFrontDataUrl:isValidImageDataUrl(item.aadhaarFrontDataUrl)?item.aadhaarFrontDataUrl:'',
        aadhaarFrontThumbDataUrl:isValidImageDataUrl(item.aadhaarFrontThumbDataUrl)?item.aadhaarFrontThumbDataUrl:'',
        aadhaarFrontHash:cleanText(item.aadhaarFrontHash,128),
        aadhaarBackDataUrl:isValidImageDataUrl(item.aadhaarBackDataUrl)?item.aadhaarBackDataUrl:'',
        aadhaarBackThumbDataUrl:isValidImageDataUrl(item.aadhaarBackThumbDataUrl)?item.aadhaarBackThumbDataUrl:'',
        aadhaarBackHash:cleanText(item.aadhaarBackHash,128),
        playingRole:cleanText(item.playingRole,40), tshirtSize:cleanText(item.tshirtSize,10),
        battingStyle:cleanText(item.battingStyle||'Right-Hand',40),
        bowlingStyle:cleanText(item.bowlingStyle||'Right-Arm Medium/Fast',40),
        whatsappContact:cleanText(item.whatsappContact||WHATSAPP_DISPLAY,20),
        whatsappSent:Boolean(item.whatsappSent), whatsappSentAt:item.whatsappSentAt||null,
        addedByAdmin:Boolean(item.addedByAdmin),
        status:['Approved','Pending','Rejected'].includes(item.status)?item.status:'Pending',
        createdAt:item.createdAt||new Date().toISOString(), updatedAt:item.updatedAt||null,
      }), 'reg_id');
      imported++; const mx=String(item.regId).match(/NPL2027-(\d+)/); if (mx) maxSeq=Math.max(maxSeq,Number(mx[1]));
    }
    return jsonResp({ ok:true, imported });
  }

  return jsonResp({ error:'API route not found.' },404);
}

exports.handler = async (event) => {
  try {
    return await handleApi(event);
  } catch (err) {
    console.error('api_error', err.message);
    return { statusCode:500, headers:{'Content-Type':'application/json','Access-Control-Allow-Origin':'*'}, body:JSON.stringify({ error:err.message||'Server error' }) };
  }
};
