/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Firebase Cloud Save Engine (Auth REST + Firestore REST)
 * Zero external SDK dependencies — works identically on GitHub Pages Web and Android WebView APK!
 *
 * Firestore Security Rules (paste in Firebase Console -> Firestore -> Rules):
 *   rules_version = '2';
 *   service cloud.firestore {
 *     match /databases/{database}/documents {
 *       match /saves/{userId} {
 *         allow read, write: if request.auth != null && request.auth.uid == userId;
 *       }
 *     }
 *   }
 */

// Fill these in from Firebase Console -> Project Settings -> Your Apps (Web)
export const DEFAULT_FIREBASE_CONFIG = {
  apiKey: 'AIzaSyDay6PtFQF8qXqucbUDXrzxslyVuipqGjw',
  projectId: 'soulbound-rpg-9ef7f',
};

const CFG_KEY = 'soulbound_firebase_cfg_v1';
const SESSION_KEY = 'soulbound_cloud_session_v1';
const AUTO_SYNC_KEY = 'soulbound_cloud_autosync_v1';

export function getFirebaseConfig() {
  try {
    const raw = localStorage.getItem(CFG_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.apiKey && parsed?.projectId) {
        return { apiKey: String(parsed.apiKey).trim(), projectId: String(parsed.projectId).trim() };
      }
    }
  } catch (_) {}
  return {
    apiKey: String(DEFAULT_FIREBASE_CONFIG.apiKey || '').trim(),
    projectId: String(DEFAULT_FIREBASE_CONFIG.projectId || '').trim(),
  };
}

export function setFirebaseConfig(apiKey, projectId) {
  const clean = { apiKey: String(apiKey || '').trim(), projectId: String(projectId || '').trim() };
  if (!clean.apiKey || !clean.projectId) {
    localStorage.removeItem(CFG_KEY);
    return clean;
  }
  localStorage.setItem(CFG_KEY, JSON.stringify(clean));
  return clean;
}

export function isCloudConfigured() {
  const cfg = getFirebaseConfig();
  return Boolean(cfg.apiKey && cfg.projectId);
}

export function getCloudSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (s && s.uid && s.idToken) return s;
  } catch (_) {}
  return null;
}

function saveCloudSession(session) {
  if (!session) {
    localStorage.removeItem(SESSION_KEY);
    return;
  }
  localStorage.setItem(SESSION_KEY, JSON.stringify(session));
}

export function cloudSignOut() {
  saveCloudSession(null);
}

export function isCloudAutoSyncEnabled() {
  try { return localStorage.getItem(AUTO_SYNC_KEY) === '1'; } catch (_) { return false; }
}

export function setCloudAutoSyncEnabled(enabled) {
  try { localStorage.setItem(AUTO_SYNC_KEY, enabled ? '1' : '0'); } catch (_) {}
}

function normalizeIdentifierToEmail(identifier) {
  const raw = String(identifier || '').trim().toLowerCase();
  if (!raw) return '';
  if (raw.includes('@')) return raw;
  const safe = raw.replace(/[^a-z0-9._-]/g, '');
  if (!safe || safe.length < 3) return '';
  return `${safe}@soulbound.game`;
}

function translateFirebaseError(code = '') {
  const c = String(code || '').toUpperCase();
  if (c.includes('EMAIL_EXISTS')) return 'ไอดีนี้มีผู้ใช้งานแล้ว กรุณาเข้าสู่ระบบหรือตั้งชื่ออื่น';
  if (c.includes('INVALID_LOGIN_CREDENTIALS') || c.includes('INVALID_PASSWORD') || c.includes('EMAIL_NOT_FOUND')) {
    return 'ไอดีหรือรหัสผ่านไม่ถูกต้อง';
  }
  if (c.includes('WEAK_PASSWORD')) return 'รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร';
  if (c.includes('INVALID_EMAIL')) return 'รูปแบบไอดีไม่ถูกต้อง (ใช้ตัวอักษรอังกฤษ/ตัวเลข 3 ตัวขึ้นไป)';
  if (c.includes('TOO_MANY_ATTEMPTS')) return 'ลองผิดหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่';
  if (c.includes('PERMISSION_DENIED')) return 'ไม่มีสิทธิ์เข้าถึงฐานข้อมูล (กรุณาตรวจสอบ Firestore Rules)';
  if (c.includes('API_KEY_INVALID')) return 'ค่า Firebase API Key ไม่ถูกต้อง';
  return code || 'เชื่อมต่อเซิร์ฟเวอร์ไม่สำเร็จ กรุณาตรวจสอบอินเทอร์เน็ต';
}

export async function cloudAuth(mode, identifier, password) {
  const cfg = getFirebaseConfig();
  if (!cfg.apiKey || !cfg.projectId) {
    throw new Error('ยังไม่ได้ตั้งค่า Firebase Config (apiKey / projectId)');
  }
  const email = normalizeIdentifierToEmail(identifier);
  if (!email) throw new Error('กรุณากรอกไอดีอย่างน้อย 3 ตัวอักษร (a-z, 0-9) หรืออีเมล');
  if (!password || String(password).length < 6) throw new Error('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');

  const endpoint = mode === 'signup'
    ? `https://identitytoolkit.googleapis.com/v1/accounts:signUp?key=${encodeURIComponent(cfg.apiKey)}`
    : `https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(cfg.apiKey)}`;

  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: String(password), returnSecureToken: true }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(translateFirebaseError(data?.error?.message));
  }

  const displayId = email.endsWith('@soulbound.game') ? email.slice(0, -'@soulbound.game'.length) : email;
  const session = {
    uid: data.localId,
    email,
    displayId,
    idToken: data.idToken,
    refreshToken: data.refreshToken,
    expiresAt: Date.now() + Math.max(60, Number(data.expiresIn || 3600) - 120) * 1000,
  };
  saveCloudSession(session);
  return session;
}

async function ensureFreshSession() {
  const cfg = getFirebaseConfig();
  if (!cfg.apiKey || !cfg.projectId) throw new Error('ยังไม่ได้ตั้งค่า Firebase Config');
  let session = getCloudSession();
  if (!session) throw new Error('กรุณาเข้าสู่ระบบ Cloud Save ก่อน');

  if (Date.now() < (session.expiresAt || 0)) return session;
  if (!session.refreshToken) {
    cloudSignOut();
    throw new Error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
  }

  const res = await fetch(`https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(cfg.apiKey)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(session.refreshToken)}`,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.id_token) {
    cloudSignOut();
    throw new Error('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
  }
  session = {
    ...session,
    idToken: data.id_token,
    refreshToken: data.refresh_token || session.refreshToken,
    expiresAt: Date.now() + Math.max(60, Number(data.expires_in || 3600) - 120) * 1000,
  };
  saveCloudSession(session);
  return session;
}

function docUrl(projectId, uid) {
  return `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/(default)/documents/saves/${encodeURIComponent(uid)}`;
}

export async function uploadCloudSave(saveObj, storyEngine, registry) {
  const cfg = getFirebaseConfig();
  const session = await ensureFreshSession();
  const jsonText = storyEngine.exportSaveJson(saveObj);
  const zoneDef = registry?.zonesById?.get(saveObj?.world?.current_zone_id);
  const caughtCount = Object.values(saveObj?.pokedex || {}).filter((p) => p?.caught).length;
  const updatedAt = new Date().toISOString();

  const body = {
    fields: {
      save_json: { stringValue: jsonText },
      player_name: { stringValue: String(saveObj?.player?.name || 'Hunter') },
      zone_name: { stringValue: String(zoneDef?.name_th || saveObj?.world?.current_zone_id || 'Valdoria') },
      playtime_seconds: { integerValue: String(Math.floor(saveObj?.player?.playtime_seconds || 0)) },
      gold: { integerValue: String(Math.floor(saveObj?.player?.gold || 0)) },
      caught_count: { integerValue: String(caughtCount) },
      updated_at: { stringValue: updatedAt },
    },
  };

  const res = await fetch(docUrl(cfg.projectId, session.uid), {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${session.idToken}`,
    },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(translateFirebaseError(data?.error?.status || data?.error?.message));
  }
  return {
    updatedAt,
    playerName: body.fields.player_name.stringValue,
    zoneName: body.fields.zone_name.stringValue,
    playtimeSeconds: Number(body.fields.playtime_seconds.integerValue),
    gold: Number(body.fields.gold.integerValue),
    caughtCount,
  };
}

export async function fetchCloudSaveMetaAndData() {
  const cfg = getFirebaseConfig();
  const session = await ensureFreshSession();
  const res = await fetch(docUrl(cfg.projectId, session.uid), {
    method: 'GET',
    headers: { Authorization: `Bearer ${session.idToken}` },
  });
  if (res.status === 404) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(translateFirebaseError(data?.error?.status || data?.error?.message));
  }
  const f = data.fields || {};
  return {
    saveJson: f.save_json?.stringValue || '',
    playerName: f.player_name?.stringValue || 'Hunter',
    zoneName: f.zone_name?.stringValue || 'Valdoria',
    playtimeSeconds: Number(f.playtime_seconds?.integerValue || 0),
    gold: Number(f.gold?.integerValue || 0),
    caughtCount: Number(f.caught_count?.integerValue || 0),
    updatedAt: f.updated_at?.stringValue || '',
  };
}
