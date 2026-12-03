/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — PvP System (Dual-Mode)
 * 1. Offline Friend Team Code (Ghost PvP): compact SLB1-... Base64URL team code.
 * 2. Real-time Online PvP (P2P WebRTC via PeerJS): 6-char room code, zero server required,
 *    Host-authoritative turn resolution + full post-turn state sync (100% desync-free).
 */

const TEAM_CODE_PREFIX = 'SLB1-';
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PEER_PREFIX = 'soulbound-pvp-v1-';
const PEERJS_CDNS = [
  'https://unpkg.com/peerjs@1.5.4/dist/peerjs.min.js',
  'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js',
];

let _peerJsPromise = null;

function utf8ToBase64Url(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(b64) {
  const norm = String(b64 || '').trim().replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 ? '='.repeat(4 - (norm.length % 4)) : '';
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export const MAX_PVP_LEGENDARIES = 1;

/** Strict PvP team rule check: at most 1 Legendary per team, no exceptions! */
export function validatePvpParty(party = [], registry) {
  const list = (party || []).slice(0, 6).filter(Boolean);
  if (list.length === 0) {
    return { ok: false, legendaries: 0, message: 'ต้องมีอสูรอย่างน้อย 1 ตัวในทีมหลักก่อนเข้า PvP' };
  }
  let legCount = 0;
  const seenOriginUids = new Set();
  for (const m of list) {
    const sp = registry?.monstersById?.get(String(m.species_id));
    if (sp?.rarity === 'Legendary' || m.rarity === 'Legendary') legCount += 1;
    const dna = String(m.origin_uid || m.uid || '');
    if (dna) {
      if (seenOriginUids.has(dna)) {
        return {
          ok: false,
          legendaries: legCount,
          message: '🚫 ตรวจพบอสูรโคลน (DNA ซ้ำกันในทีมหลัก) กรุณาถอดตัวซ้ำออกก่อนลง PvP',
        };
      }
      seenOriginUids.add(dna);
    }
  }
  if (legCount > MAX_PVP_LEGENDARIES) {
    return {
      ok: false,
      legendaries: legCount,
      message: `👑 กฎ PvP: ใส่ Legendary ได้สูงสุด ${MAX_PVP_LEGENDARIES} ตัวต่อทีมเท่านั้น! (ทีมนี้มี ${legCount} ตัว — กรุณาถอดออกก่อน)`,
    };
  }
  return { ok: true, legendaries: legCount, message: '' };
}

/** Serialize up to 6 party monsters into a compact JSON-friendly array */
export function serializePartyForPvp(party = []) {
  return (party || []).slice(0, 6).filter(Boolean).map((m) => ({
    ou: m.origin_uid || m.uid || null,
    s: String(m.species_id),
    st: Number(m.stage || 1),
    lv: Math.max(1, Math.min(100, Number(m.level || 5))),
    n: m.nickname ? String(m.nickname).slice(0, 24) : '',
    sh: m.is_shiny ? 1 : 0,
    aw: Number(m.awaken_stars || (m.awakened ? 1 : 0)),
    rt: m.rare_trait_id || null,
    ab: m.ability_slot || 'primary',
    it: m.held_item_id || null,
    iv: m.ivs ? [m.ivs.hp, m.ivs.atk, m.ivs.def, m.ivs.spa, m.ivs.spd, m.ivs.spe] : null,
    ev: m.evs ? [m.evs.hp, m.evs.atk, m.evs.def, m.evs.spa, m.evs.spd, m.evs.spe] : null,
    mv: (m.moves || []).slice(0, 4).map((x) => (typeof x === 'string' ? x : x.skill_id)).filter(Boolean),
  }));
}

/** Reconstruct full MonsterInstances from serialized PvP slots */
export function deserializePartyForPvp(slots = [], progression, registry, levelRule = 'free') {
  const out = [];
  for (let i = 0; i < Math.min(6, (slots || []).length); i++) {
    const d = slots[i];
    if (!d || !registry.monstersById.get(String(d.s))) continue;
    const sp = registry.monstersById.get(String(d.s));
    const maxSt = sp.stages ? sp.stages.length : 1;
    const lv = levelRule === 'flat50' ? 50 : Math.max(1, Math.min(100, Number(d.lv || 50)));
    const inst = progression.createMonsterInstance(String(d.s), {
      origin_uid: d.ou ? String(d.ou) : undefined,
      stage: Math.max(1, Math.min(maxSt, Number(d.st || 1))),
      level: lv,
      isShiny: Boolean(d.sh),
      heldItemId: d.it || null,
    });
    if (d.n) inst.nickname = String(d.n).slice(0, 24);
    const stars = Math.max(0, Math.min(5, Number(d.aw || 0)));
    inst.awaken_stars = stars;
    inst.awakened = stars > 0;
    if (d.rt) inst.rare_trait_id = String(d.rt);
    if (d.ab) inst.ability_slot = d.ab;
    if (Array.isArray(d.iv) && d.iv.length === 6) {
      inst.ivs = {
        hp: Number(d.iv[0] || 0), atk: Number(d.iv[1] || 0), def: Number(d.iv[2] || 0),
        spa: Number(d.iv[3] || 0), spd: Number(d.iv[4] || 0), spe: Number(d.iv[5] || 0),
      };
    }
    if (Array.isArray(d.ev) && d.ev.length === 6) {
      inst.evs = {
        hp: Number(d.ev[0] || 0), atk: Number(d.ev[1] || 0), def: Number(d.ev[2] || 0),
        spa: Number(d.ev[3] || 0), spd: Number(d.ev[4] || 0), spe: Number(d.ev[5] || 0),
      };
    }
    if (Array.isArray(d.mv) && d.mv.length > 0) {
      const validMoves = d.mv
        .map((id) => registry.skillsById.get(id))
        .filter(Boolean)
        .slice(0, 4)
        .map((sk) => ({ skill_id: sk.skill_id, pp: sk.pp || 15, max_pp: sk.pp || 15 }));
      if (validMoves.length > 0) inst.moves = validMoves;
    }
    const stats = progression.calculateStats(inst);
    inst.current_hp = stats.hp;
    inst.primary_status = null;
    inst.uid = `pvp_${i}_${inst.species_id}_${Math.random().toString(36).slice(2, 7)}`;
    out.push(inst);
  }
  return out;
}

/** Clone player's live party safely for PvP without ever mutating save data */
export function clonePartyForPvp(party, progression, registry, levelRule = 'free') {
  return deserializePartyForPvp(serializePartyForPvp(party), progression, registry, levelRule);
}

/** Encode player's party into a shareable offline Friend Team Code */
export function encodeTeamCode(party, trainerName = 'Soul-Binder') {
  const payload = {
    v: 1,
    t: String(trainerName || 'Soul-Binder').slice(0, 24),
    p: serializePartyForPvp(party),
  };
  return TEAM_CODE_PREFIX + utf8ToBase64Url(JSON.stringify(payload));
}

/** Decode an offline Friend Team Code */
export function decodeTeamCode(rawCode, progression, registry, levelRule = 'free') {
  const cleaned = String(rawCode || '').trim().replace(/\s+/g, '');
  if (!cleaned.startsWith(TEAM_CODE_PREFIX)) {
    throw new Error('รหัสทีมไม่ถูกต้อง (ต้องขึ้นต้นด้วย SLB1-)');
  }
  let parsed;
  try {
    parsed = JSON.parse(base64UrlToUtf8(cleaned.slice(TEAM_CODE_PREFIX.length)));
  } catch {
    throw new Error('ไม่สามารถถอดรหัสทีมได้ กรุณาตรวจสอบว่าคัดลอกโค้ดมาครบทุกตัวอักษร');
  }
  if (!parsed || !Array.isArray(parsed.p) || parsed.p.length === 0) {
    throw new Error('ไม่พบข้อมูลอสูรในรหัสทีมนี้');
  }
  const team = deserializePartyForPvp(parsed.p, progression, registry, levelRule);
  if (team.length === 0) {
    throw new Error('อสูรในรหัสทีมไม่รองรับในเวอร์ชันเกมนี้');
  }
  return {
    trainerName: String(parsed.t || 'เพื่อนนักพันธสัญญา').slice(0, 24),
    party: team,
  };
}

/** Generate a readable 6-character Room Code */
export function generateRoomCode() {
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += ROOM_ALPHABET[Math.floor(Math.random() * ROOM_ALPHABET.length)];
  }
  return out;
}

/** Flip side strings ('player' <-> 'enemy') */
function flipSide(s) {
  if (s === 'player') return 'enemy';
  if (s === 'enemy') return 'player';
  return s;
}

/** Convert Guest's local player actions into Host's enemy actions */
export function flipActionsToEnemy(actions = []) {
  return (actions || []).map((a) => ({
    ...a,
    side: flipSide(a.side || 'player'),
    targetSide: a.targetSide ? flipSide(a.targetSide) : a.targetSide,
    actorUid: undefined, // Host stamps actorUid from its own combatant object
  }));
}

/** Flip Host's turn events so Guest sees itself as 'player' and Host as 'enemy' */
export function flipEventsForGuest(events = []) {
  return (events || []).map((ev) => {
    const copy = { ...ev };
    if (copy.side) copy.side = flipSide(copy.side);
    if (copy.attackerSide) copy.attackerSide = flipSide(copy.attackerSide);
    if (copy.targetSide) copy.targetSide = flipSide(copy.targetSide);
    if (copy.defenderSide) copy.defenderSide = flipSide(copy.defenderSide);
    if (copy.winner === 'player' || copy.winner === 'enemy') copy.winner = flipSide(copy.winner);
    if (Array.isArray(copy.queue)) {
      copy.queue = copy.queue.map((q) => ({ ...q, side: flipSide(q.side) }));
    }
    return copy;
  });
}

/** Serialize authoritative Host battle state (flipped for Guest's perspective) */
export function serializeBattleSyncForGuest(state) {
  const packMon = (m) => ({
    hp: m.hp,
    maxHp: m.maxHp,
    primaryStatus: m.primaryStatus,
    toxicStacks: m.toxicStacks || 0,
    stages: { ...m.stages },
    volatiles: { ...m.volatiles },
    heldItemConsumed: Boolean(m.heldItemConsumed),
    lockedMoveId: m.lockedMoveId || null,
    turnsOnField: m.turnsOnField || 0,
    moves: (m.moves || []).map((mv) => ({ skill_id: mv.skill_id, pp: mv.pp, max_pp: mv.max_pp })),
  });
  return {
    turn: state.turn,
    finished: Boolean(state.finished),
    winner: state.winner === 'player' ? 'enemy' : (state.winner === 'enemy' ? 'player' : state.winner),
    active: {
      player: [...state.active.enemy],
      enemy: [...state.active.player],
    },
    teams: {
      player: state.teams.enemy.map(packMon),
      enemy: state.teams.player.map(packMon),
    },
    field: {
      weather: state.field.weather,
      weatherTurns: state.field.weatherTurns,
      trickRoomTurns: state.field.trickRoomTurns,
      domain: state.field.domain,
      domainTurns: state.field.domainTurns,
      sides: {
        player: {
          tailwindTurns: state.field.sides.enemy.tailwindTurns,
          screenTurns: state.field.sides.enemy.screenTurns,
          physScreenTurns: state.field.sides.enemy.physScreenTurns,
          hazards: Array.from(state.field.sides.enemy.hazards || []),
        },
        enemy: {
          tailwindTurns: state.field.sides.player.tailwindTurns,
          screenTurns: state.field.sides.player.screenTurns,
          physScreenTurns: state.field.sides.player.physScreenTurns,
          hazards: Array.from(state.field.sides.player.hazards || []),
        },
      },
    },
  };
}

/** Apply Host's authoritative sync snapshot onto Guest's BattleState */
export function applyBattleSyncToGuest(state, sync) {
  if (!state || !sync) return;
  state.turn = sync.turn;
  state.finished = Boolean(sync.finished);
  state.winner = sync.winner;
  state.active.player = [...sync.active.player];
  state.active.enemy = [...sync.active.enemy];
  for (const side of ['player', 'enemy']) {
    const srcArr = sync.teams[side] || [];
    for (let i = 0; i < srcArr.length; i++) {
      const target = state.teams[side][i];
      const src = srcArr[i];
      if (!target || !src) continue;
      target.hp = src.hp;
      target.maxHp = src.maxHp;
      target.primaryStatus = src.primaryStatus;
      target.toxicStacks = src.toxicStacks || 0;
      target.stages = { ...src.stages };
      target.volatiles = { ...src.volatiles };
      target.heldItemConsumed = Boolean(src.heldItemConsumed);
      target.lockedMoveId = src.lockedMoveId || null;
      target.turnsOnField = src.turnsOnField || 0;
      if (Array.isArray(src.moves)) {
        target.moves = src.moves.map((mv) => ({ ...mv }));
      }
    }
  }
  if (sync.field) {
    state.field.weather = sync.field.weather;
    state.field.weatherTurns = sync.field.weatherTurns;
    state.field.trickRoomTurns = sync.field.trickRoomTurns;
    state.field.domain = sync.field.domain;
    state.field.domainTurns = sync.field.domainTurns;
    for (const side of ['player', 'enemy']) {
      const sf = sync.field.sides[side];
      if (!sf) continue;
      state.field.sides[side].tailwindTurns = sf.tailwindTurns || 0;
      state.field.sides[side].screenTurns = sf.screenTurns || 0;
      state.field.sides[side].physScreenTurns = sf.physScreenTurns || 0;
      state.field.sides[side].hazards = new Set(sf.hazards || []);
    }
  }
}

/** Lazily load PeerJS from CDN only when user opens Real-time PvP */
export function ensurePeerJsLoaded() {
  if (typeof window !== 'undefined' && window.Peer) return Promise.resolve(window.Peer);
  if (_peerJsPromise) return _peerJsPromise;

  _peerJsPromise = new Promise((resolve, reject) => {
    let idx = 0;
    const tryNext = () => {
      if (idx >= PEERJS_CDNS.length) {
        _peerJsPromise = null;
        reject(new Error('ไม่สามารถโหลดระบบเชื่อมต่อ P2P ได้ กรุณาตรวจสอบอินเทอร์เน็ต (หรือใช้โหมดรหัสทีมออฟไลน์แทนได้)'));
        return;
      }
      const script = document.createElement('script');
      script.src = PEERJS_CDNS[idx++];
      script.async = true;
      script.onload = () => {
        if (window.Peer) resolve(window.Peer);
        else tryNext();
      };
      script.onerror = () => {
        script.remove();
        tryNext();
      };
      document.head.appendChild(script);
    };
    tryNext();
  });
  return _peerJsPromise;
}

/**
 * Lightweight P2P PvP Room Controller (Host or Guest)
 */
export class PvpRoomClient {
  constructor() {
    this.peer = null;
    this.conn = null;
    this.role = null; // 'host' | 'guest'
    this.roomCode = null;
    this.callbacks = {};
    this.closed = false;
  }

  async hostRoom({ trainerName, partySlots, format = '1v1', levelRule = 'flat50', callbacks = {} }) {
    this.close();
    this.closed = false;
    this.role = 'host';
    this.callbacks = callbacks;
    this.roomCode = generateRoomCode();

    const PeerCtor = await ensurePeerJsLoaded();
    return new Promise((resolve, reject) => {
      let settled = false;
      const peerId = PEER_PREFIX + this.roomCode;
      const peer = new PeerCtor(peerId, { debug: 0 });
      this.peer = peer;

      peer.on('open', () => {
        if (!settled) {
          settled = true;
          resolve(this.roomCode);
        }
        this.callbacks.onStatus?.(`สร้างห้อง ${this.roomCode} สำเร็จ — รอเพื่อนเข้าร่วม...`);
      });

      peer.on('connection', (conn) => {
        if (this.conn) {
          conn.close();
          return;
        }
        this.conn = conn;
        this._wireConn(conn, {
          onOpen: () => {
            this.callbacks.onStatus?.('เพื่อนเชื่อมต่อแล้ว! กำลังแลกเปลี่ยนข้อมูลทีม...');
            conn.send({
              type: 'pvp_host_info',
              trainerName,
              partySlots,
              format,
              levelRule,
            });
          },
          onData: (msg) => {
            if (msg?.type === 'pvp_guest_ready') {
              this.callbacks.onMatchReady?.({
                role: 'host',
                format,
                levelRule,
                opponentName: msg.trainerName || 'เพื่อนนักพันธสัญญา',
                opponentSlots: msg.partySlots || [],
              });
            } else {
              this.callbacks.onMessage?.(msg);
            }
          },
        });
      });

      peer.on('error', (err) => {
        const msg = err?.type === 'unavailable-id'
          ? 'รหัสห้องซ้ำ กรุณากดสร้างห้องใหม่อีกครั้ง'
          : `เชื่อมต่อ P2P ไม่สำเร็จ (${err?.type || err?.message || 'network'})`;
        if (!settled) {
          settled = true;
          reject(new Error(msg));
        } else {
          this.callbacks.onError?.(msg);
        }
      });
    });
  }

  async joinRoom({ roomCode, trainerName, partySlots, callbacks = {} }) {
    this.close();
    this.closed = false;
    this.role = 'guest';
    this.callbacks = callbacks;
    this.roomCode = String(roomCode || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (this.roomCode.length < 4) {
      throw new Error('กรุณากรอกรหัสห้อง 6 ตัวอักษรให้ถูกต้อง');
    }

    const PeerCtor = await ensurePeerJsLoaded();
    return new Promise((resolve, reject) => {
      let settled = false;
      const peer = new PeerCtor(undefined, { debug: 0 });
      this.peer = peer;

      const timeout = setTimeout(() => {
        if (!settled) {
          settled = true;
          this.close();
          reject(new Error(`ไม่พบห้อง ${this.roomCode} หรือหมดเวลาเชื่อมต่อ`));
        }
      }, 15000);

      peer.on('open', () => {
        this.callbacks.onStatus?.(`กำลังเชื่อมต่อไปยังห้อง ${this.roomCode}...`);
        const conn = peer.connect(PEER_PREFIX + this.roomCode, { reliable: true });
        this.conn = conn;
        this._wireConn(conn, {
          onOpen: () => {
            this.callbacks.onStatus?.('เชื่อมต่อห้องสำเร็จ! กำลังรับกติกาจากหัวห้อง...');
          },
          onData: (msg) => {
            if (msg?.type === 'pvp_host_info') {
              clearTimeout(timeout);
              conn.send({
                type: 'pvp_guest_ready',
                trainerName,
                partySlots,
              });
              if (!settled) {
                settled = true;
                resolve(true);
              }
              this.callbacks.onMatchReady?.({
                role: 'guest',
                format: msg.format || '1v1',
                levelRule: msg.levelRule || 'flat50',
                opponentName: msg.trainerName || 'หัวห้อง PvP',
                opponentSlots: msg.partySlots || [],
              });
            } else {
              this.callbacks.onMessage?.(msg);
            }
          },
        });
      });

      peer.on('error', (err) => {
        clearTimeout(timeout);
        const msg = err?.type === 'peer-unavailable'
          ? `ไม่พบห้อง ${this.roomCode} (ตรวจสอบรหัสห้องหรือให้เพื่อนเปิดห้องค้างไว้)`
          : `เชื่อมต่อไม่สำเร็จ (${err?.type || err?.message || 'network'})`;
        if (!settled) {
          settled = true;
          reject(new Error(msg));
        } else {
          this.callbacks.onError?.(msg);
        }
      });
    });
  }

  _wireConn(conn, { onOpen, onData }) {
    conn.on('open', () => onOpen?.());
    conn.on('data', (msg) => onData?.(msg));
    conn.on('close', () => {
      if (!this.closed) this.callbacks.onDisconnect?.();
    });
    conn.on('error', (err) => {
      if (!this.closed) this.callbacks.onError?.(err?.message || 'การเชื่อมต่อหลุด');
    });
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
