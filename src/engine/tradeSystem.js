/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — P2P Friend Trade System
 * Uses 6-char room code over PeerJS WebRTC DataChannel (zero server required).
 * Scam-proof dual-confirm protocol: changing offer resets both confirmations.
 */

import { ensurePeerJsLoaded, generateRoomCode } from './pvpSystem.js';

const TRADE_PEER_PREFIX = 'soulbound-trade-v1-';
const TRADE_LEDGER_KEY = 'soulbound_trade_ledger_v1';

/** Ensure every monster has a permanent origin_uid (DNA) that survives trades */
export function ensureOriginUid(mon) {
  if (!mon) return '';
  if (!mon.origin_uid) {
    mon.origin_uid = mon.uid || `dna_${mon.species_id}_${Date.now().toString(36)}_${Math.floor(Math.random() * 1e6).toString(36)}`;
  }
  return String(mon.origin_uid);
}

function readTradeLedger() {
  try {
    const raw = localStorage.getItem(TRADE_LEDGER_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (parsed && Array.isArray(parsed.sent)) return parsed;
  } catch { /* ignore storage errors */ }
  return { sent: [] };
}

function writeTradeLedger(ledger) {
  try {
    const trimmed = { sent: Array.from(new Set(ledger.sent || [])).slice(-500) };
    localStorage.setItem(TRADE_LEDGER_KEY, JSON.stringify(trimmed));
  } catch { /* ignore storage errors */ }
}

export function hasSentOriginUid(originUid) {
  if (!originUid) return false;
  const ledger = readTradeLedger();
  return ledger.sent.includes(String(originUid));
}

export function recordSentOriginUid(originUid) {
  if (!originUid) return;
  const ledger = readTradeLedger();
  if (!ledger.sent.includes(String(originUid))) {
    ledger.sent.push(String(originUid));
    writeTradeLedger(ledger);
  }
}

export function unrecordSentOriginUid(originUid) {
  if (!originUid) return;
  const ledger = readTradeLedger();
  const next = ledger.sent.filter((id) => id !== String(originUid));
  if (next.length !== ledger.sent.length) writeTradeLedger({ sent: next });
}

export function hasOriginUidInSave(saveState, originUid) {
  if (!saveState || !originUid) return false;
  const target = String(originUid);
  const all = [...(saveState.party || []), ...(saveState.storage_box || [])].filter(Boolean);
  return all.some((m) => String(m.origin_uid || m.uid || '') === target);
}

/** Validate whether a local monster in PC Box is eligible to be offered for trade */
export function validateTradeOffer(mon) {
  if (!mon) return { ok: false, message: 'ไม่พบอสูรที่เลือก' };
  if (mon.is_locked) {
    return { ok: false, message: '🔒 อสูรตัวนี้ถูกล็อกไว้ใน PC Box กรุณาปลดล็อกก่อนส่งแลก' };
  }
  const originUid = ensureOriginUid(mon);
  if (mon.is_traded || Number(mon.trade_count || 0) >= 1) {
    return { ok: false, message: '🤝 อสูรตัวนี้ได้รับจากการแลกเปลี่ยนแล้ว ไม่สามารถส่งแลกต่อได้ (ป้องกันการปั้ม)' };
  }
  if (hasSentOriginUid(originUid)) {
    return { ok: false, message: '🚫 อสูรตัวนี้เคยถูกส่งแลกออกจากเครื่องนี้ไปแล้ว ไม่สามารถแลกซ้ำได้ (ป้องกันการปั้ม)' };
  }
  return { ok: true, originUid, message: '' };
}

/** Validate an incoming monster offer from a peer against anti-duplication rules */
export function validateIncomingTrade(peerOffer, saveState, myOffer = null) {
  if (!peerOffer || !peerOffer.species_id) {
    return { ok: false, message: 'ข้อมูลอสูรจากเพื่อนไม่ถูกต้อง' };
  }
  const peerOrigin = String(peerOffer.origin_uid || '').trim();
  if (!peerOrigin) {
    return { ok: false, message: '⚠️ อสูรจากเพื่อนไม่มีรหัส DNA (กรุณาให้เพื่อนอัพเดทแพทช์ล่าสุดก่อนแลก)' };
  }
  if (myOffer && String(myOffer.origin_uid || '') === peerOrigin) {
    return { ok: false, message: '🚫 ตรวจพบอสูรโคลน (DNA ตรงกับตัวที่คุณกำลังเสนอ) — ยกเลิกการแลก!' };
  }
  if (hasOriginUidInSave(saveState, peerOrigin)) {
    return { ok: false, message: '🚫 ตรวจพบอสูรโคลน (คุณมีอสูร DNA นี้อยู่ในเครื่องแล้ว) — ยกเลิกการแลก!' };
  }
  if (hasSentOriginUid(peerOrigin)) {
    return { ok: false, message: '🚫 อสูรตัวนี้เคยถูกส่งออกจากเครื่องนี้ไปแล้ว (ป้องกันการปั้มกลับ) — ยกเลิกการแลก!' };
  }
  return { ok: true, message: '' };
}

/** Pack a single monster safely for P2P trade transfer */
export function packMonsterForTrade(mon) {
  if (!mon) return null;
  const originUid = ensureOriginUid(mon);
  return {
    origin_uid: originUid,
    trade_count: Number(mon.trade_count || 0),
    species_id: String(mon.species_id),
    stage: Number(mon.stage || 1),
    level: Math.max(1, Math.min(100, Number(mon.level || 1))),
    exp: Number(mon.exp || 0),
    nickname: mon.nickname ? String(mon.nickname).slice(0, 24) : null,
    is_shiny: Boolean(mon.is_shiny),
    awaken_stars: Math.max(0, Math.min(5, Number(mon.awaken_stars || (mon.awakened ? 1 : 0)))),
    awakened: Boolean(mon.awakened || Number(mon.awaken_stars || 0) > 0),
    rare_trait_id: mon.rare_trait_id || 'none',
    nature_id: mon.nature_id || 'balanced',
    ability_slot: mon.ability_slot || 'primary',
    held_item_id: mon.held_item_id || null,
    ivs: mon.ivs ? { ...mon.ivs } : { hp: 15, atk: 15, def: 15, spa: 15, spd: 15, spe: 15 },
    evs: mon.evs ? { ...mon.evs } : { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    moves: (mon.moves || []).slice(0, 4).map((m) => ({ skill_id: m.skill_id, pp: m.pp || 15, max_pp: m.max_pp || 15 })),
    caught_zone_id: mon.caught_zone_id || 'zone_border_town',
  };
}

/** Reconstruct a traded monster into a clean MonsterInstance with a fresh UID */
export function unpackTradedMonster(data, progression, registry) {
  if (!data || !registry.monstersById.get(String(data.species_id))) return null;
  const inst = progression.createMonsterInstance(String(data.species_id), {
    origin_uid: data.origin_uid ? String(data.origin_uid) : undefined,
    is_traded: true,
    trade_count: Number(data.trade_count || 0) + 1,
    stage: Number(data.stage || 1),
    level: Number(data.level || 1),
    is_shiny: Boolean(data.is_shiny),
    nickname: data.nickname || null,
    nature_id: data.nature_id || 'balanced',
    ability_slot: data.ability_slot || 'primary',
    rare_trait_id: data.rare_trait_id || 'none',
    awaken_stars: Number(data.awaken_stars || 0),
    awakened: Boolean(data.awakened),
    held_item_id: data.held_item_id || null,
    caught_zone_id: data.caught_zone_id || 'zone_border_town',
  });
  if (data.ivs) inst.ivs = { ...data.ivs };
  if (data.evs) inst.evs = { ...data.evs };
  if (Array.isArray(data.moves) && data.moves.length > 0) {
    const valid = data.moves
      .filter((m) => registry.skillsById.get(m.skill_id))
      .slice(0, 4)
      .map((m) => {
        const sk = registry.skillsById.get(m.skill_id);
        return { skill_id: sk.skill_id, pp: sk.pp || 15, max_pp: sk.pp || 15 };
      });
    if (valid.length > 0) inst.moves = valid;
  }
  const stats = progression.calculateStats(inst);
  inst.current_hp = stats.hp;
  inst.primary_status = null;
  inst.trust = 70;
  return inst;
}

export class TradeRoomClient {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.role = null;
    this.roomCode = null;
    this.callbacks = {};
    this.closed = false;
  }

  async hostRoom({ trainerName, callbacks = {} }) {
    this.close();
    this.closed = false;
    this.role = 'host';
    this.callbacks = callbacks;
    this.roomCode = generateRoomCode();

    const PeerCtor = await ensurePeerJsLoaded();
    return new Promise((resolve, reject) => {
      let settled = false;
      const peer = new PeerCtor(TRADE_PEER_PREFIX + this.roomCode, { debug: 0 });
      this.peer = peer;

      peer.on('open', () => {
        if (!settled) { settled = true; resolve(this.roomCode); }
        this.callbacks.onStatus?.(`สร้างห้องแลก ${this.roomCode} สำเร็จ — รอเพื่อนเข้าร่วม...`);
      });

      peer.on('connection', (conn) => {
        if (this.conn) { conn.close(); return; }
        this.conn = conn;
        this._wire(conn, () => {
          conn.send({ type: 'trade_hello', trainerName });
          this.callbacks.onConnected?.('เพื่อนนักพันธสัญญา');
        });
      });

      peer.on('error', (err) => {
        const msg = err?.type === 'unavailable-id'
          ? 'รหัสห้องซ้ำ กรุณากดสร้างห้องใหม่'
          : `เชื่อมต่อไม่สำเร็จ (${err?.type || err?.message || 'network'})`;
        if (!settled) { settled = true; reject(new Error(msg)); }
        else this.callbacks.onError?.(msg);
      });
    });
  }

  async joinRoom({ roomCode, trainerName, callbacks = {} }) {
    this.close();
    this.closed = false;
    this.role = 'guest';
    this.callbacks = callbacks;
    this.roomCode = String(roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (this.roomCode.length < 4) throw new Error('กรุณากรอกรหัสห้อง 6 ตัวอักษรให้ถูกต้อง');

    const PeerCtor = await ensurePeerJsLoaded();
    return new Promise((resolve, reject) => {
      let settled = false;
      const peer = new PeerCtor(undefined, { debug: 0 });
      this.peer = peer;
      const timer = setTimeout(() => {
        if (!settled) { settled = true; this.close(); reject(new Error(`ไม่พบห้องแลก ${this.roomCode}`)); }
      }, 15000);

      peer.on('open', () => {
        this.callbacks.onStatus?.(`กำลังเชื่อมต่อห้องแลก ${this.roomCode}...`);
        const conn = peer.connect(TRADE_PEER_PREFIX + this.roomCode, { reliable: true });
        this.conn = conn;
        this._wire(conn, () => {
          clearTimeout(timer);
          conn.send({ type: 'trade_hello', trainerName });
          if (!settled) { settled = true; resolve(true); }
          this.callbacks.onConnected?.('หัวห้องแลกเปลี่ยน');
        });
      });

      peer.on('error', (err) => {
        clearTimeout(timer);
        const msg = err?.type === 'peer-unavailable'
          ? `ไม่พบห้องแลก ${this.roomCode}`
          : `เชื่อมต่อไม่สำเร็จ (${err?.type || err?.message || 'network'})`;
        if (!settled) { settled = true; reject(new Error(msg)); }
        else this.callbacks.onError?.(msg);
      });
    });
  }

  _wire(conn, onOpen) {
    conn.on('open', () => onOpen?.());
    conn.on('data', (msg) => this.callbacks.onMessage?.(msg));
    conn.on('close', () => { if (!this.closed) this.callbacks.onDisconnect?.(); });
    conn.on('error', (err) => { if (!this.closed) this.callbacks.onError?.(err?.message || 'การเชื่อมต่อหลุด'); });
  }

  send(msg) {
    if (this.conn && this.conn.open) {
      this.conn.send(msg);
      return true;
    }
    return false;
  }

  close() {
    this.closed = true;
    try { this.conn?.close(); } catch {}
    try { this.peer?.destroy(); } catch {}
    this.conn = null;
    this.peer = null;
    this.role = null;
    this.roomCode = null;
  }
}
