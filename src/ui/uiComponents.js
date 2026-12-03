/**
 * SOULBOUND: พันธสัญญาอสูรบรรพกาล — Component C7
 * Reusable Pure-DOM UI Component Library wired directly to C4/C5/C6 modules.
 */

export const ELEMENT_META = {
  Fire:      { th: 'ไฟ',     bg: '#9a3412', border: '#fb923c', text: '#ffedd5' },
  Water:     { th: 'น้ำ',    bg: '#075985', border: '#38bdf8', text: '#e0f2fe' },
  Plant:     { th: 'พืช',    bg: '#166534', border: '#4ade80', text: '#dcfce7' },
  Earth:     { th: 'ดิน',    bg: '#78350f', border: '#d97706', text: '#fef3c7' },
  Wind:      { th: 'ลม',     bg: '#115e59', border: '#2dd4bf', text: '#ccfbf1' },
  Ice:       { th: 'น้ำแข็ง', bg: '#155e75', border: '#67e8f9', text: '#cffafe' },
  Lightning: { th: 'สายฟ้า', bg: '#854d0e', border: '#facc15', text: '#fef9c3' },
  Poison:    { th: 'พิษ',    bg: '#581c87', border: '#c084fc', text: '#f3e8ff' },
  Light:     { th: 'แสง',    bg: '#713f12', border: '#fde047', text: '#fefce8' },
  Dark:      { th: 'มืด',    bg: '#312e81', border: '#818cf8', text: '#e0e7ff' },
  Neutral:   { th: 'กลาง',   bg: '#334155', border: '#94a3b8', text: '#f1f5f9' },
};

export const TRIBE_META = {
  Beast:     { th: 'สัตว์ร้าย',        icon: '🐺', color: '#f97316' },
  Wyrm:      { th: 'เลื้อยคลานโบราณ',  icon: '🦎', color: '#f59e0b' },
  Dragon:    { th: 'มังกร',            icon: '🐉', color: '#ef4444' },
  Avian:     { th: 'วิหค',             icon: '🦅', color: '#38bdf8' },
  Insectoid: { th: 'แมลง',             icon: '🪲', color: '#84cc16' },
  Aquatic:   { th: 'สัตว์น้ำ',          icon: '🦈', color: '#06b6d4' },
  Cursed:    { th: 'ต้องสาป',          icon: '👁', color: '#a855f7' },
  Construct: { th: 'จักรกลรูน',        icon: '⚙️', color: '#94a3b8' },
  Spirit:    { th: 'ภูตวิญญาณ',        icon: '✨', color: '#38bdf8' },
};

export const RARITY_META = {
  Legendary:    { label: 'LEGENDARY',  short: '★ LEGEND',  th: 'ตำนาน',     icon: '👑', bg: 'linear-gradient(90deg,#854d0e,#ca8a04)', border: '#fde047', text: '#fef9c3', glow: 'rgba(250,204,21,0.45)' },
  'Ultra Rare': { label: 'ULTRA RARE', short: '✦ ULTRA',   th: 'กึ่งตำนาน', icon: '✦',  bg: 'linear-gradient(90deg,#881337,#be123c)', border: '#fb7185', text: '#ffe4e6', glow: 'rgba(244,63,94,0.42)' },
  Epic:         { label: 'EPIC',       short: '◆ EPIC',    th: 'มหากาพย์',  icon: '◆',  bg: 'linear-gradient(90deg,#581c87,#7e22ce)', border: '#c084fc', text: '#f3e8ff', glow: 'rgba(192,132,252,0.35)' },
  Rare:         { label: 'RARE',       short: '● RARE',    th: 'หายาก',     icon: '●',  bg: '#1e3a8a',                                border: '#60a5fa', text: '#dbeafe', glow: 'rgba(96,165,250,0.28)' },
  Common:       { label: 'COMMON',     short: 'COMMON',    th: 'ทั่วไป',    icon: '·',  bg: '#1e293b',                                border: '#64748b', text: '#cbd5e1', glow: 'none' },
};

export function renderRarityBadge(rarity = 'Common', compact = false) {
  const r = RARITY_META[rarity] || RARITY_META.Common;
  const txt = compact ? r.short : `${r.icon} ${r.label}`;
  return `<span style="background:${r.bg};border:1px solid ${r.border};color:${r.text};padding:${compact ? '0px 5px' : '1px 7px'};border-radius:5px;font-size:${compact ? '9px' : '10px'};font-weight:900;letter-spacing:0.3px;display:inline-block;white-space:nowrap;">${escapeHtml(txt)}</span>`;
}

export const STATUS_META = {
  Burn:      { th: 'เผาไหม้',    bg: '#9a3412', text: '#fed7aa' },
  Frostbite: { th: 'เยือกแข็ง',  bg: '#155e75', text: '#a5f3fc' },
  Shock:     { th: 'ช็อต',      bg: '#854d0e', text: '#fef08a' },
  Toxic:     { th: 'พิษร้าย',    bg: '#581c87', text: '#e9d5ff' },
  Curse:     { th: 'คำสาป',     bg: '#4c1d95', text: '#ddd6fe' },
  Soaked:    { th: 'เปียกโชก',   bg: '#0369a1', text: '#bae6fd' },
  Root:      { th: 'พันธนาการ', bg: '#166534', text: '#bbf7d0' },
  Sunder:    { th: 'เกราะแตก',   bg: '#78350f', text: '#fde68a' },
  Bleed:     { th: 'เลือดไหล',   bg: '#991b1b', text: '#fecaca' },
  Blind:     { th: 'ตาบอด',     bg: '#334155', text: '#cbd5e1' },
};

export function escapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderTypeBadges(elements = []) {
  return elements.map((el) => {
    const m = ELEMENT_META[el] || ELEMENT_META.Neutral;
    return `<span style="background:${m.bg};border:1px solid ${m.border};color:${m.text};padding:1px 6px;border-radius:4px;font-size:11px;font-weight:700;display:inline-block;">${escapeHtml(el)}</span>`;
  }).join(' ');
}

export function renderTribeBadge(tribe) {
  const t = TRIBE_META[tribe] || { th: tribe, icon: '✦', color: '#94a3b8' };
  return `<span style="border:1px solid ${t.color}88;color:${t.color};background:#0f172a;padding:1px 6px;border-radius:4px;font-size:11px;font-weight:700;">${t.icon} ${escapeHtml(tribe)}</span>`;
}

export function renderStatusBadge(statusId) {
  if (!statusId) return '';
  const s = STATUS_META[statusId] || { th: statusId, bg: '#334155', text: '#f8fafc' };
  return `<span style="background:${s.bg};color:${s.text};padding:1px 6px;border-radius:4px;font-size:10px;font-weight:800;letter-spacing:0.3px;">${escapeHtml(statusId.toUpperCase())}</span>`;
}

export function renderHpBar(currentHp, maxHp) {
  const max = Math.max(1, Number(maxHp || 1));
  const cur = Math.max(0, Math.min(max, Number(currentHp || 0)));
  const pct = (cur / max) * 100;
  const color = pct > 50 ? '#22c55e' : (pct > 20 ? '#f59e0b' : '#ef4444');
  return `
    <div style="width:100%;height:8px;background:#0f172a;border:1px solid #334155;border-radius:999px;overflow:hidden;">
      <div style="width:${pct.toFixed(1)}%;height:100%;background:${color};transition:width 0.25s ease;"></div>
    </div>
  `;
}

export function renderExpBar(pct = 0, expInLevel = null, expForLevel = null, compact = false) {
  const clamped = Math.max(0, Math.min(100, Number(pct || 0)));
  if (compact) {
    return `
      <div style="width:100%;height:4px;background:#0b1324;border-radius:999px;overflow:hidden;margin-top:2px;">
        <div style="width:${clamped.toFixed(1)}%;height:100%;background:linear-gradient(90deg,#0284c7,#38bdf8,#7dd3fc);transition:width 0.12s linear;"></div>
      </div>
    `;
  }
  const label = (expInLevel !== null && expForLevel !== null)
    ? `EXP ${Number(expInLevel).toLocaleString()} / ${Number(expForLevel).toLocaleString()}`
    : `EXP ${clamped.toFixed(0)}%`;
  return `
    <div style="margin-top:5px;">
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:10px;color:#7dd3fc;font-weight:700;margin-bottom:2px;">
        <span>✨ ${label}</span>
        <span>${clamped.toFixed(0)}%</span>
      </div>
      <div style="width:100%;height:6px;background:#0b1324;border:1px solid #1e3a5f;border-radius:999px;overflow:hidden;">
        <div style="width:${clamped.toFixed(1)}%;height:100%;background:linear-gradient(90deg,#0284c7,#38bdf8,#7dd3fc);box-shadow:0 0 6px #38bdf899;transition:width 0.14s linear;"></div>
      </div>
    </div>
  `;
}

/**
 * Classic Turn-Based Battle HUD Plate for 1v1 and 2v2 active fighters (with live cyan EXP bar for player!).
 */
export function renderBattleHudPlate(combatant, isPlayer = false) {
  const shinyIcon = combatant.is_shiny ? '<span style="color:#fde047;">✨</span> ' : '';
  const awakeIcon = (combatant.awakened || combatant.instance?.awakened) ? '<span style="color:#c084fc;" title="Awakened Mastery (+6% All Stats)">✦</span> ' : '';
  const stageBadges = Object.entries(combatant.stages || {})
    .filter(([, v]) => v !== 0)
    .map(([k, v]) => {
      const col = v > 0 ? '#4ade80' : '#f87171';
      return `<span style="font-size:10px;padding:0 4px;border-radius:3px;background:#0f172a;border:1px solid ${col}66;color:${col};">${k.toUpperCase()}${v > 0 ? '+' : ''}${v}</span>`;
    }).join(' ');

  const volatiles = Object.keys(combatant.volatiles || {})
    .filter((v) => v !== 'Protect' && v !== 'Redirect')
    .map((v) => renderStatusBadge(v))
    .join(' ');

  const expSection = (isPlayer && combatant.expPct !== undefined)
    ? renderExpBar(combatant.expPct, combatant.expInLevel, combatant.expForLevel, false)
    : '';

  const stars = Number(combatant.awakenStars || combatant.instance?.awaken_stars || (combatant.instance?.awakened ? 1 : 0));
  const starBadge = stars > 0
    ? `<span style="color:#fde047;font-size:10px;letter-spacing:-0.5px;margin-left:3px;text-shadow:0 0 6px rgba(250,204,21,0.75);">${'★'.repeat(Math.min(5, stars))}</span>`
    : '';
  const caughtBadge = !isPlayer
    ? (combatant.alreadyCaught
      ? `<span title="เคยจับอสูรในสายวิวัฒนาการนี้แล้ว" style="font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;background:#14532d;border:1px solid #4ade80;color:#86efac;white-space:nowrap;">💍 จับแล้ว</span>`
      : (combatant.isWildEncounter
        ? `<span title="ยังไม่เคยจับสายวิวัฒนาการนี้" style="font-size:10px;font-weight:800;padding:1px 6px;border-radius:999px;background:#451a03;border:1px solid #f59e0b;color:#fde68a;white-space:nowrap;">🆕 ยังไม่เคยจับ</span>`
        : ''))
    : '';
  return `
    <div class="sb-hud-plate" data-inspect-uid="${escapeHtml(combatant.uid || '')}" data-inspect-side="${isPlayer ? 'player' : 'enemy'}" title="แตะเพื่อดูข้อมูลธาตุ จุดอ่อน ความสามารถ และค่าบัฟ" style="background:#111827ee;border:1px solid ${combatant.is_shiny ? '#f59e0b' : (stars >= 4 ? '#eab308' : '#334155')};border-radius:10px;padding:8px 10px;min-width:238px;color:#e2e8f0;font-family:system-ui,sans-serif;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
        <div style="font-weight:800;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
          ${shinyIcon}${awakeIcon}${escapeHtml(combatant.name)}${starBadge}
        </div>
        <div style="font-family:ui-monospace,monospace;font-size:12px;color:#fde047;font-weight:800;white-space:nowrap;">Lv.${combatant.level} <span style="font-size:10px;opacity:0.78;">🔍</span></div>
      </div>
      <div style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-bottom:5px;">
        ${caughtBadge}
        ${combatant.rarity ? renderRarityBadge(combatant.rarity, true) : ''}
        ${renderTribeBadge(combatant.tribe)}
        ${renderTypeBadges(combatant.elements)}
        ${renderStatusBadge(combatant.primaryStatus)}
        ${volatiles}
      </div>
      ${renderHpBar(combatant.hp, combatant.maxHp)}
      <div style="display:flex;justify-content:space-between;align-items:center;margin-top:4px;font-size:11px;color:#94a3b8;">
        <span>${isPlayer ? `HP ${combatant.hp} / ${combatant.maxHp}` : `Stage ${combatant.stage}`}</span>
        <span style="display:flex;gap:3px;flex-wrap:wrap;">${stageBadges}</span>
      </div>
      ${expSection}
    </div>
  `;
}

/**
 * Battle Move Button with live Type Effectiveness, STAB, and Tribe Bane tactical tags.
 */
export function renderMoveButton(moveSlot, skill, preview = {}) {
  const el = ELEMENT_META[skill.element_id] || ELEMENT_META.Neutral;
  const eff = preview.effectiveness !== undefined ? preview.effectiveness : 1;
  let effTag = '';
  if (skill.category !== 'Status') {
    if (eff >= 4) effTag = '<span style="background:#854d0e;color:#fef08a;padding:1px 5px;border-radius:4px;font-size:10px;font-weight:800;">4× แพ้ทางหนัก!</span>';
    else if (eff >= 2) effTag = '<span style="background:#166534;color:#bbf7d0;padding:1px 5px;border-radius:4px;font-size:10px;font-weight:800;">2× แพ้ทาง</span>';
    else if (eff === 0) effTag = '<span style="background:#450a0a;color:#fca5a5;padding:1px 5px;border-radius:4px;font-size:10px;font-weight:800;">0× ไม่เข้า</span>';
    else if (eff > 0 && eff < 1) effTag = '<span style="background:#334155;color:#94a3b8;padding:1px 5px;border-radius:4px;font-size:10px;">½ ต้านทาน</span>';
  }
  const stabTag = (skill.category !== 'Status' && preview.isStab)
    ? '<span style="background:#1e3a8a;color:#93c5fd;padding:1px 4px;border-radius:4px;font-size:9.5px;font-weight:800;">STAB</span>'
    : '';
  const baneTag = preview.tribeBane
    ? '<span style="background:#7f1d1d;color:#fecaca;border:1px solid #f59e0b;padding:1px 5px;border-radius:4px;font-size:10px;font-weight:800;">⚔ TRIBE BANE</span>'
    : '';
  const disabled = moveSlot.pp <= 0 || preview.disabled;

  return `
    <button class="sb-move-btn" data-skill-id="${escapeHtml(skill.skill_id)}" ${disabled ? 'disabled' : ''}
      style="text-align:left;padding:8px 10px;border-radius:8px;border:1px solid ${el.border}88;background:#1e293b;color:#f8fafc;cursor:${disabled ? 'not-allowed' : 'pointer'};opacity:${disabled ? '0.45' : '1'};width:100%;">
      <div class="sb-move-top" style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
        <span class="sb-move-name" style="font-weight:800;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(skill.name_th || skill.name)}</span>
        <span class="sb-move-pp" style="font-family:ui-monospace,monospace;font-size:11px;color:#cbd5e1;flex-shrink:0;">PP ${moveSlot.pp}/${moveSlot.max_pp}</span>
      </div>
      <div class="sb-move-meta" style="display:flex;align-items:center;gap:4px;flex-wrap:wrap;margin-top:4px;">
        ${renderTypeBadges([skill.element_id])}
        <span style="font-size:10px;color:#94a3b8;white-space:nowrap;">${escapeHtml(skill.category)} ${skill.power ? `· ${skill.power}` : ''}</span>
        ${effTag}
        ${stabTag}
        ${baneTag}
      </div>
    </button>
  `;
}

/**
 * Reusable Monster Card for Party, Aunt Maren's PC Box, and Bestiary 365.
 */
export function renderMonsterCard(monster, registry, progression, options = {}) {
  const sp = registry.monstersById.get(monster.species_id);
  const stageInfo = registry.getStageInfo(monster.species_id, monster.stage);
  const stats = progression.calculateStats(monster);
  const displayName = monster.nickname || (stageInfo ? stageInfo.name : `#${monster.species_id}`);
  const held = monster.held_item_id ? registry.itemsById.get(monster.held_item_id) : null;
  const spriteSrc = options.spriteSrc || `assets/sprites/monsters/${monster.species_id}_s${monster.stage}_front.png`;

  return `
    <div data-mon-uid="${escapeHtml(monster.uid || monster.species_id)}"
      style="background:#111827;border:1px solid ${monster.is_shiny ? '#f59e0b' : '#334155'};border-radius:10px;padding:10px;color:#e2e8f0;display:flex;gap:10px;align-items:center;">
      <div style="width:68px;height:68px;border-radius:8px;background:#0f172a;border:1px solid #334155;display:flex;align-items:center;justify-content:center;overflow:hidden;flex-shrink:0;">
        <img src="${escapeHtml(spriteSrc)}" alt="${escapeHtml(displayName)}"
          style="width:62px;height:62px;object-fit:contain;image-rendering:pixelated;"
          onerror="this.style.opacity='0.2'" />
      </div>
      <div style="flex:1;min-width:0;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
          <span style="font-weight:800;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">
            ${monster.is_shiny ? '✨ ' : ''}${monster.awakened ? '<span style="color:#c084fc;">✦</span> ' : ''}#${escapeHtml(monster.species_id)} ${escapeHtml(displayName)}
          </span>
          <span style="font-family:ui-monospace,monospace;font-size:12px;color:#cbd5e1;">Lv.${monster.level}</span>
        </div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;margin:4px 0;">
          ${sp ? renderTribeBadge(sp.tribe) : ''}
          ${sp ? renderTypeBadges(sp.elements) : ''}
          ${renderStatusBadge(monster.primary_status)}
        </div>
        ${renderHpBar(monster.current_hp, stats.hp)}
        <div style="display:flex;justify-content:space-between;font-size:11px;color:#94a3b8;margin-top:3px;">
          <span>HP ${monster.current_hp}/${stats.hp} · Trust ${monster.trust || 0}</span>
          <span>${held ? `🔮 ${escapeHtml(held.name_th || held.name)}` : '—'}</span>
        </div>
      </div>
    </div>
  `;
}

/**
 * Dark-Fantasy Dialogue & Branching Choice Box wired directly to StoryEngine.getCurrentNode().
 */
export function renderDialogueBox(nodeData) {
  if (!nodeData || !nodeData.node) return '';
  const { node, speaker } = nodeData;
  const choicesHtml = Array.isArray(node.choices) && node.choices.length > 0
    ? `<div style="display:grid;gap:6px;margin-top:10px;">
        ${node.choices.map((c, idx) => `
          <button data-choice-id="${escapeHtml(c.choice_id)}"
            style="text-align:left;padding:8px 12px;border-radius:8px;border:1px solid #f59e0b88;background:#1e293b;color:#fef3c7;font-weight:700;font-size:13px;cursor:pointer;">
            ${idx + 1}. ${escapeHtml(c.label)}
          </button>
        `).join('')}
      </div>`
    : `<div style="text-align:right;margin-top:8px;">
        <button data-dialogue-next="1"
          style="padding:5px 14px;border-radius:6px;border:1px solid #f59e0b;background:#f59e0b;color:#0b1120;font-weight:800;font-size:12px;cursor:pointer;">
          ต่อไป ▸
        </button>
      </div>`;

  return `
    <div style="background:#0b1120f2;border:2px solid #f59e0b99;border-radius:12px;padding:14px 16px;color:#f8fafc;max-width:860px;width:100%;box-shadow:0 12px 32px rgba(0,0,0,0.65);">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
        <span style="font-weight:900;font-size:14px;color:#fbbf24;">${escapeHtml(speaker ? speaker.name : node.speaker_id)}</span>
        ${speaker && speaker.role ? `<span style="font-size:11px;color:#94a3b8;background:#1e293b;padding:1px 7px;border-radius:999px;">${escapeHtml(speaker.role)}</span>` : ''}
        ${node.action ? `<span style="font-size:11px;color:#cbd5e1;font-style:italic;">(${escapeHtml(node.action)})</span>` : ''}
      </div>
      <div style="font-size:14px;line-height:1.65;color:#e2e8f0;">${escapeHtml(node.text)}</div>
      ${choicesHtml}
    </div>
  `;
}

/**
 * Non-blocking Toast notification helper (Chests, Quests, Level-Ups, Evolutions, Shiny alerts).
 */
export function showToast(container, message, tone = 'info', durationMs = 3200) {
  if (!container) return;
  const palette = {
    info:  { bg: '#1e293b', border: '#38bdf8', text: '#e0f2fe' },
    gold:  { bg: '#451a03', border: '#f59e0b', text: '#fef3c7' },
    good:  { bg: '#052e16', border: '#22c55e', text: '#dcfce7' },
    alert: { bg: '#450a0a', border: '#ef4444', text: '#fee2e2' },
  }[tone] || { bg: '#1e293b', border: '#38bdf8', text: '#e0f2fe' };

  const el = document.createElement('div');
  el.style.cssText = `background:${palette.bg};border:1px solid ${palette.border};color:${palette.text};padding:8px 12px;border-radius:8px;font-size:12px;font-weight:700;margin-top:6px;box-shadow:0 6px 18px rgba(0,0,0,0.45);transition:opacity 0.25s ease;`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 260);
  }, durationMs);
}
