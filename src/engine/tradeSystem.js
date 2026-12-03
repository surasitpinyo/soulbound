/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — P2P Friend Trade System
 * Uses 6-char room code over PeerJS WebRTC DataChannel (zero server required).
 * Scam-proof dual-confirm protocol: changing offer resets both confirmations.
 */

import { ensurePeerJsLoaded, generateRoomCode } from './pvpSystem.js';

const TRADE_PEER_PREFIX = 'soulbound-trade-v1-';

/** Pack a single monster safely for P2P trade transfer */
export function packMonsterForTrade(mon) {
  if (!mon) return null;
  return {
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
