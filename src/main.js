// Punto de entrada: conecta Lobby, Selección de Héroes, Perfil (saves/), Camino de Trofeos,
// Drops de Leyenda, Niveles (1–7), HUD y el motor Game.

import {
  HEROES,
  ALL_CLASSES,
  CLASS_COLORS,
  GADGETS_ENABLED,
  GADGET_UNLOCK_LEVEL,
  getHeroById,
  getActiveSkin,
} from './data/heroes.js';
import {
  MAX_HERO_LEVEL,
  TROPHY_ROAD,
  WINS_PER_DROP,
  SKIN_RARITY_META,
  getScaledStats,
  getUpgradeCost,
  getTrophyRank,
} from './data/progression.js';
import { getShopSkins, TROPHY_ROAD_EXCLUSIVE_SKINS } from './data/shop.js';
import { GAME_MODES } from './modes/gameModes.js';
import { BOT_DIFFICULTIES } from './ai/botAI.js';
import { HeroAssetLoader, UI_ASSETS } from './engine/assetLoader.js';
import { ProfileManager, sanitizeProfileName } from './engine/profileManager.js';
import { InputManager } from './engine/input.js';
import { Game } from './engine/game.js';

const canvas = document.getElementById('gameCanvas');
const joystickZone = document.getElementById('joystickZone');
const joystickKnob = document.getElementById('joystickKnob');
const attackBtn = document.getElementById('attackBtn');
const superBtn = document.getElementById('superBtn');
const gadgetBtn = document.getElementById('gadgetBtn');
const actionCluster = document.getElementById('actionCluster');

// Pantallas / Modales
const lobbyScreen = document.getElementById('lobbyScreen');
const lobbyGifBg = document.getElementById('lobbyGifBg');
const dropPillImg = document.getElementById('dropPillImg');
const dropPillEmoji = document.getElementById('dropPillEmoji');
const dropOrbImg = document.getElementById('dropOrbImg');
const heroesScreen = document.getElementById('heroesScreen');
const profileModal = document.getElementById('profileModal');
const trophyRoadModal = document.getElementById('trophyRoadModal');
const starDropModal = document.getElementById('starDropModal');
const shopModal = document.getElementById('shopModal');
const gameHud = document.getElementById('gameHud');
const pauseScreen = document.getElementById('pauseScreen');
const resultScreen = document.getElementById('resultScreen');

// Controles Lobby
const lobbyHeroCaption = document.getElementById('lobbyHeroCaption');
const lobbyHeroLvLabel = document.getElementById('lobbyHeroLvLabel');
const lobbyRoadHint = document.getElementById('lobbyRoadHint');
const lobbyDiffLabel = document.getElementById('lobbyDiffLabel');
const lobbySkinBtn = document.getElementById('lobbySkinBtn');
const lobbySkinIcon = document.getElementById('lobbySkinIcon');
const lobbySkinLabel = document.getElementById('lobbySkinLabel');
const lobbyModeFormat = document.getElementById('lobbyModeFormat');
const lobbyModeName = document.getElementById('lobbyModeName');
const lobbyModeSub = document.getElementById('lobbyModeSub');
const statusBadge = document.getElementById('statusBadge');
const fallbackToggleBtn = document.getElementById('fallbackToggleBtn');
const muteBtn = document.getElementById('muteBtn');
const hudMuteBtn = document.getElementById('hudMuteBtn');

// Barra de recursos / Perfil
const profileNameLabel = document.getElementById('profileNameLabel');
const saveDot = document.getElementById('saveDot');
const coinsLabel = document.getElementById('coinsLabel');
const gemsLabel = document.getElementById('gemsLabel');
const lobbyGemsMini = document.getElementById('lobbyGemsMini');
const shopGemsLabel = document.getElementById('shopGemsLabel');
const shopPricesBar = document.getElementById('shopPricesBar');
const shopTrophyExclusive = document.getElementById('shopTrophyExclusive');
const shopSkinsGrid = document.getElementById('shopSkinsGrid');
const shopStatusLine = document.getElementById('shopStatusLine');
const totalTrophiesLabel = document.getElementById('totalTrophiesLabel');
const trophyRoadBadge = document.getElementById('trophyRoadBadge');
const pendingDropsLabel = document.getElementById('pendingDropsLabel');
const dropsBadge = document.getElementById('dropsBadge');
const openDropBtn = document.getElementById('openDropBtn');

// Selección de Héroes
const heroesTitle = document.getElementById('heroesTitle');
const heroesCoinsLabel = document.getElementById('heroesCoinsLabel');
const classFilters = document.getElementById('classFilters');
const heroStrip = document.getElementById('heroStrip');
const featureArtBox = document.getElementById('featureArtBox');
const featureClass = document.getElementById('featureClass');
const featureName = document.getElementById('featureName');
const featureBadges = document.getElementById('featureBadges');
const skinSwitcher = document.getElementById('skinSwitcher');
const featureStats = document.getElementById('featureStats');
const upgradeHeroBtn = document.getElementById('upgradeHeroBtn');
const upgradeNote = document.getElementById('upgradeNote');
const featureAbilities = document.getElementById('featureAbilities');

// Modal Perfil
const profileForm = document.getElementById('profileForm');
const profileNameInput = document.getElementById('profileNameInput');
const profilePathPreview = document.getElementById('profilePathPreview');
const profileStatusLine = document.getElementById('profileStatusLine');
const existingProfilesWrap = document.getElementById('existingProfilesWrap');
const existingProfilesList = document.getElementById('existingProfilesList');

// Modal Camino de Trofeos
const roadTotalTrophies = document.getElementById('roadTotalTrophies');
const roadProgressFill = document.getElementById('roadProgressFill');
const roadNextLabel = document.getElementById('roadNextLabel');
const trophyRoadList = document.getElementById('trophyRoadList');

// Modal Drops de Leyenda
const dropOrbBtn = document.getElementById('dropOrbBtn');
const dropOrbIcon = document.getElementById('dropOrbIcon');
const dropRarityLabel = document.getElementById('dropRarityLabel');
const dropRewardText = document.getElementById('dropRewardText');
const openAnotherDropBtn = document.getElementById('openAnotherDropBtn');
const doneDropBtn = document.getElementById('doneDropBtn');
const dropCounterFoot = document.getElementById('dropCounterFoot');

// HUD
const hudModeLabel = document.getElementById('hudModeLabel');
const hudScoreLabel = document.getElementById('hudScoreLabel');
const hudTimerLabel = document.getElementById('hudTimerLabel');
const objectiveBanner = document.getElementById('objectiveBanner');
const eventToast = document.getElementById('eventToast');
const hudHpStrip = document.getElementById('hudHpStrip');
const hudHpFill = document.getElementById('hudHpFill');
const hudHpText = document.getElementById('hudHpText');
const hudRegenTag = document.getElementById('hudRegenTag');
const fpsBadge = document.getElementById('fpsBadge');
const roundBanner = document.getElementById('roundBanner');
const respawnOverlay = document.getElementById('respawnOverlay');
const respawnCount = document.getElementById('respawnCount');
const gadgetUsesLabel = document.getElementById('gadgetUsesLabel');
const superChargeLabel = document.getElementById('superChargeLabel');
const pipEls = [
  document.getElementById('pip0'),
  document.getElementById('pip1'),
  document.getElementById('pip2'),
];

// Resultado
const resultMode = document.getElementById('resultMode');
const resultTitle = document.getElementById('resultTitle');
const resultRewards = document.getElementById('resultRewards');
const resultSub = document.getElementById('resultSub');
const resultStats = document.getElementById('resultStats');
const resultRoadBtn = document.getElementById('resultRoadBtn');

// Estado de UI
let selectedHeroId = HEROES[0].id;
let selectedSkinId = 'base';
let selectedModeIdx = 0;
let selectedDiffIdx = 1; // Normal por defecto
let activeClassFilter = 'Todas';
let forceFallback = false;
let dropAnimating = false;
let lastResultApplied = false;

const assetLoader = new HeroAssetLoader();
const profileManager = new ProfileManager();
const input = new InputManager(canvas, joystickZone, joystickKnob, attackBtn);
input.setActionButtons(superBtn, gadgetBtn);

// Visibilidad dinámica del Gadget según el nivel del héroe (desbloqueo en Nv.5)
function syncGadgetVisibility(unlocked) {
  const show = Boolean(GADGETS_ENABLED && unlocked);
  gadgetBtn.hidden = !show;
  actionCluster.classList.toggle('gadgets-disabled', !show);
  input.setGadgetActive(show);
}
syncGadgetVisibility(false);

const game = new Game(canvas, assetLoader, input, {
  getPlayerLevel(heroId) {
    return profileManager.getHeroLevel(heroId);
  },
  isSkinUnlocked(heroId, skin) {
    return profileManager.isSkinUnlocked(heroId, skin);
  },
  onStateChange(state, snap) {
    syncScreens(state);
    if (state === 'playing') {
      lastResultApplied = false;
      syncGadgetVisibility(Boolean(snap?.player?.gadgetUnlocked));
    } else if (state === 'ended' && snap.matchResult && !lastResultApplied) {
      lastResultApplied = true;
      handleMatchEnded(snap.matchResult);
    } else if (state === 'lobby') {
      updateLobbyLabels();
    }
  },
  onHudUpdate(snap) {
    if (snap.state === 'playing') {
      updateHud(snap);
    }
  },
});

function formatTime(sec) {
  const m = Math.floor(sec / 60);
  const s = Math.max(0, sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function syncScreens(state) {
  lobbyScreen.hidden = state !== 'lobby';
  lobbyGifBg.hidden = state !== 'lobby';
  gameHud.hidden = state !== 'playing' && state !== 'paused';
  pauseScreen.hidden = state !== 'paused';
  resultScreen.hidden = state !== 'ended';
  if (state !== 'lobby') {
    heroesScreen.hidden = true;
    profileModal.hidden = true;
    trophyRoadModal.hidden = true;
    starDropModal.hidden = true;
    shopModal.hidden = true;
  }
}

function updateResourceBar() {
  const p = profileManager.profile;
  const total = profileManager.getTotalTrophies();
  const claimable = profileManager.getClaimableMilestones();

  profileNameLabel.textContent = p.name;
  saveDot.classList.toggle('local', profileManager.saveSource !== 'server');
  saveDot.title = profileManager.saveSource === 'server'
    ? `Guardado en ${profileManager.lastSavePath}`
    : 'Respaldo local (servidor /api/save no disponible)';

  coinsLabel.textContent = `${p.coins}`;
  gemsLabel.textContent = `${p.gems || 0}`;
  lobbyGemsMini.textContent = `${p.gems || 0} 💎`;
  shopGemsLabel.textContent = `${p.gems || 0}`;
  heroesCoinsLabel.textContent = `${p.coins}`;
  totalTrophiesLabel.textContent = `${total}`;
  pendingDropsLabel.textContent = `${p.pendingDrops}`;

  if (claimable.length > 0) {
    trophyRoadBadge.hidden = false;
    trophyRoadBadge.textContent = `${claimable.length}`;
  } else {
    trophyRoadBadge.hidden = true;
  }

  if (p.pendingDrops > 0) {
    dropsBadge.hidden = false;
    dropsBadge.textContent = `${p.pendingDrops}`;
    openDropBtn.classList.add('has-drops');
  } else {
    dropsBadge.hidden = true;
    openDropBtn.classList.remove('has-drops');
  }

  const nextMilestone = TROPHY_ROAD.find((m) => total < m.trophies);
  if (claimable.length > 0) {
    lobbyRoadHint.textContent = `¡${claimable.length} por reclamar!`;
  } else if (total < 100) {
    lobbyRoadHint.textContent = `${total}/100 🏆 Skin`;
  } else if (nextMilestone) {
    lobbyRoadHint.textContent = `Sig: ${nextMilestone.trophies} 🏆`;
  } else {
    lobbyRoadHint.textContent = '¡Completo!';
  }
}

function ensureValidSelectedSkin() {
  const hero = getHeroById(selectedHeroId);
  const found = hero.skins?.find((s) => s.id === selectedSkinId);
  if (!found || !profileManager.isSkinUnlocked(hero.id, found)) {
    selectedSkinId = 'base';
  }
}

function updateLobbyLabels() {
  ensureValidSelectedSkin();
  updateResourceBar();

  const hero = getHeroById(selectedHeroId);
  const skin = getActiveSkin(hero, selectedSkinId);
  const hp = profileManager.getHeroProgress(hero.id);
  const rank = getTrophyRank(hp.trophies);
  const mode = GAME_MODES[selectedModeIdx];
  const diff = BOT_DIFFICULTIES[selectedDiffIdx];

  lobbyHeroCaption.textContent = `${skin.name} · ${hero.className} · Nv.${hp.level} · ${hp.trophies} 🏆 (${rank.name})`;
  lobbyHeroLvLabel.textContent = `Nv.${hp.level} · ${hp.trophies} 🏆`;
  lobbyModeFormat.textContent = mode.format;
  lobbyModeName.textContent = mode.shortName;
  lobbyModeSub.textContent = 'Mapa y bioma aleatorios · Tocar para cambiar';
  lobbyDiffLabel.textContent = diff.name;

  if (hero.skins && hero.skins.length > 1) {
    const altSkin = hero.skins[1];
    const unlocked = profileManager.isSkinUnlocked(hero.id, altSkin);
    lobbySkinBtn.hidden = false;
    lobbySkinBtn.classList.toggle('locked', !unlocked);
    if (!unlocked) {
      lobbySkinIcon.textContent = '🔒';
      lobbySkinLabel.textContent = altSkin.unlockLabel || 'Bloqueada';
    } else {
      lobbySkinIcon.textContent = '✦';
      lobbySkinLabel.textContent = selectedSkinId === 'base' ? 'Skin 2' : 'Base';
    }
  } else {
    lobbySkinBtn.hidden = true;
  }

  game.setSelection({
    heroId: selectedHeroId,
    skinId: selectedSkinId,
    modeId: mode.id,
    difficulty: diff.id,
  });
}

function createThumbEl(hero, skin, big = false) {
  const entry = forceFallback ? null : assetLoader.getEntry(skin.headFile);
  if (entry && entry.status === 'loaded' && (entry.thumbUrl || entry.sprite)) {
    const img = document.createElement('img');
    img.src = entry.thumbUrl || assetLoader.getUrl(skin.headFile);
    img.alt = skin.name;
    img.draggable = false;
    return img;
  }
  const fb = document.createElement('span');
  fb.className = 'thumb-fallback';
  fb.style.background = hero.fallbackColor;
  if (big) fb.style.fontSize = '52px';
  fb.textContent = hero.initials;
  return fb;
}

function renderClassFilters() {
  classFilters.innerHTML = '';
  const options = ['Todas', ...ALL_CLASSES];
  for (const cls of options) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `filter-chip${activeClassFilter === cls ? ' active' : ''}`;
    btn.textContent = cls;
    btn.addEventListener('click', () => {
      activeClassFilter = cls;
      renderClassFilters();
      renderHeroStrip();
    });
    classFilters.appendChild(btn);
  }
}

function renderHeroFeature() {
  ensureValidSelectedSkin();
  const hero = getHeroById(selectedHeroId);
  const skin = getActiveSkin(hero, selectedSkinId);
  const prog = profileManager.getHeroProgress(hero.id);
  const rank = getTrophyRank(prog.trophies);
  const scaled = getScaledStats(hero, prog.level);
  const nextScaled = prog.level < MAX_HERO_LEVEL ? getScaledStats(hero, prog.level + 1) : null;
  const upgradeCost = getUpgradeCost(prog.level);

  heroesTitle.textContent = `HÉROES (${HEROES.length} ACTIVOS)`;
  heroesCoinsLabel.textContent = `${profileManager.profile.coins}`;

  featureArtBox.innerHTML = '';
  featureArtBox.appendChild(createThumbEl(hero, skin, true));

  featureClass.textContent = hero.className;
  featureClass.style.color = CLASS_COLORS[hero.className] || '#38bdf8';
  featureName.textContent = skin.name;

  featureBadges.innerHTML = `
    <span class="mini-badge level">Nivel ${prog.level}/${MAX_HERO_LEVEL}</span>
    <span class="mini-badge rank" style="border-color:${rank.color};color:${rank.color}">${rank.icon} ${rank.name} · ${prog.trophies} 🏆</span>
  `;

  skinSwitcher.innerHTML = '';
  if (hero.skins && hero.skins.length > 1) {
    for (const s of hero.skins) {
      const unlocked = profileManager.isSkinUnlocked(hero.id, s);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `skin-opt-btn${selectedSkinId === s.id ? ' active' : ''}${!unlocked ? ' locked' : ''}`;
      if (!unlocked) {
        const isShopSkin = s.unlockSource === 'shop';
        btn.textContent = isShopSkin ? `🔒 ${s.priceGems || 15} 💎` : `🔒 ${s.unlockLabel || '100 🏆'}`;
        btn.title = isShopSkin
          ? 'Comprá esta skin en la Tienda'
          : 'Desbloqueá esta skin en el Camino de Trofeos';
        btn.addEventListener('click', () => {
          game.sound.playClick();
          heroesScreen.hidden = true;
          if (isShopSkin) openShopModal();
          else openTrophyRoad();
        });
      } else {
        btn.textContent = s.id === 'base' ? 'Skin Base' : s.name;
        btn.addEventListener('click', () => {
          game.sound.playClick();
          selectedSkinId = s.id;
          updateLobbyLabels();
          renderHeroFeature();
          renderHeroStrip();
        });
      }
      skinSwitcher.appendChild(btn);
    }
  }

  const dmgSuffix =
    hero.id === 'gilgamesh'
      ? ' ×3'
      : hero.id === 'scathach' || hero.id === 'mata_hari' || hero.id === 'beowulf' || hero.id === 'atalanta'
        ? ' ×2'
        : '';
  const hpDelta = nextScaled ? ` <span style="color:#4ade80;font-size:11px">(+${nextScaled.hp - scaled.hp})</span>` : '';
  const dmgDelta = nextScaled ? ` <span style="color:#4ade80;font-size:11px">(+${nextScaled.damage - scaled.damage})</span>` : '';

  featureStats.innerHTML = `
    <div class="stat-box"><div class="stat-label">Vida (Nv.${prog.level})</div><div class="stat-val">${scaled.hp} HP${hpDelta}</div></div>
    <div class="stat-box"><div class="stat-label">Daño básico (Nv.${prog.level})</div><div class="stat-val">${scaled.damage}${dmgSuffix}${dmgDelta}</div></div>
    <div class="stat-box"><div class="stat-label">Velocidad</div><div class="stat-val">${hero.speedTier}</div></div>
    <div class="stat-box"><div class="stat-label">Alcance / Recarga</div><div class="stat-val">${hero.rangeTier} · ${hero.maxAmmo || 3} tiros · ${hero.reloadTime}s</div></div>
  `;

  if (prog.level >= MAX_HERO_LEVEL) {
    upgradeHeroBtn.disabled = true;
    upgradeHeroBtn.textContent = '★ NIVEL MÁXIMO (7)';
    upgradeNote.textContent = 'Bots igualados a tu nivel en cada partida.';
  } else {
    const canAfford = profileManager.profile.coins >= upgradeCost;
    upgradeHeroBtn.disabled = !canAfford;
    upgradeHeroBtn.textContent = `⬆ MEJORAR A NV.${prog.level + 1} · ${upgradeCost} 🪙`;
    const unlocksGadget = GADGETS_ENABLED && prog.level + 1 === GADGET_UNLOCK_LEVEL;
    upgradeNote.textContent = canAfford
      ? (unlocksGadget ? '+9% HP y daño · ¡DESBLOQUEA GADGET!' : '+9% HP y daño · Bots igualan tu nivel')
      : `Necesitás ${upgradeCost - profileManager.profile.coins} monedas más`;
  }

  const gadgetUnlocked = GADGETS_ENABLED && prog.level >= GADGET_UNLOCK_LEVEL;
  const gadgetLine = gadgetUnlocked
    ? `<div><strong>Gadget (Desbloqueado ✓):</strong> ${hero.abilities.gadget}</div>`
    : `<div style="color:#94a3b8"><strong>Gadget (🔒 Nivel ${GADGET_UNLOCK_LEVEL}):</strong> ${hero.abilities.gadget}</div>`;

  featureAbilities.innerHTML = `
    <div><strong>Básico:</strong> ${hero.abilities.basic}</div>
    <div><strong>Súper (${hero.abilities.superName}):</strong> ${hero.abilities.super}</div>
    ${gadgetLine}
  `;
}

function renderHeroStrip() {
  heroStrip.innerHTML = '';
  const list = activeClassFilter === 'Todas'
    ? HEROES
    : HEROES.filter((h) => h.className === activeClassFilter);

  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.style.color = '#94a3b8';
    empty.style.fontSize = '12px';
    empty.style.padding = '16px';
    empty.textContent = 'Todavía no hay héroes con PNG en esta clase.';
    heroStrip.appendChild(empty);
    return;
  }

  for (const hero of list) {
    const isSelected = hero.id === selectedHeroId;
    const skin = getActiveSkin(hero, isSelected ? selectedSkinId : 'base');
    const prog = profileManager.getHeroProgress(hero.id);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `hero-chip${isSelected ? ' selected' : ''}`;
    btn.style.setProperty('--class-color', CLASS_COLORS[hero.className] || '#38bdf8');

    const meta = document.createElement('div');
    meta.className = 'hero-chip-meta';
    meta.innerHTML = `<span class="hero-chip-lv">Nv.${prog.level}</span><span>${prog.trophies}🏆</span>`;

    const thumb = document.createElement('div');
    thumb.className = 'hero-thumb';
    thumb.appendChild(createThumbEl(hero, skin));

    if (hero.skins && hero.skins.length > 1) {
      const altUnlocked = profileManager.isSkinUnlocked(hero.id, hero.skins[1]);
      const dot = document.createElement('span');
      dot.className = 'skin-dot';
      dot.style.background = altUnlocked ? '#ef4444' : '#475569';
      dot.textContent = altUnlocked ? '2' : '🔒';
      thumb.appendChild(dot);
    }

    const name = document.createElement('span');
    name.className = 'hero-chip-name';
    name.textContent = hero.id === 'jack_destripador' ? 'Jack' : hero.name;

    btn.appendChild(meta);
    btn.appendChild(thumb);
    btn.appendChild(name);

    btn.addEventListener('click', () => {
      game.sound.playClick();
      selectedHeroId = hero.id;
      selectedSkinId = 'base';
      updateLobbyLabels();
      renderHeroFeature();
      renderHeroStrip();
    });

    heroStrip.appendChild(btn);
  }
}

// ============ PERFIL ============
async function openProfileModal(isFirstRun = false) {
  profileModal.hidden = false;
  profileNameInput.value = isFirstRun ? '' : profileManager.profile.name;
  updateProfilePreview();
  profileStatusLine.classList.remove('warn');
  profileStatusLine.textContent = isFirstRun
    ? '¡Bienvenido! Ingresá tu nombre para crear tu carpeta en saves/.'
    : profileManager.saveSource === 'server'
      ? `Conectado al servidor · Guardado en ${profileManager.lastSavePath}`
      : 'Servidor no detectado · usando respaldo local temporal.';

  const list = await profileManager.listServerProfiles();
  if (list.length > 0) {
    existingProfilesWrap.hidden = false;
    existingProfilesList.innerHTML = '';
    for (const pName of list) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'profile-chip-btn';
      chip.textContent = `👤 ${pName}`;
      chip.addEventListener('click', async () => {
        game.sound.playClick();
        profileNameInput.value = pName;
        await submitProfileName(pName);
      });
      existingProfilesList.appendChild(chip);
    }
  } else {
    existingProfilesWrap.hidden = true;
  }
  setTimeout(() => profileNameInput.focus(), 60);
}

function updateProfilePreview() {
  const safe = sanitizeProfileName(profileNameInput.value) || 'Jugador';
  profilePathPreview.textContent = `saves/${safe}/datos.json`;
}

async function submitProfileName(rawName) {
  const safe = sanitizeProfileName(rawName);
  if (!safe) {
    profileStatusLine.classList.add('warn');
    profileStatusLine.textContent = 'Ingresá un nombre válido (letras o números).';
    return;
  }
  profileStatusLine.classList.remove('warn');
  profileStatusLine.textContent = `Cargando saves/${safe}/datos.json...`;
  const res = await profileManager.loadOrCreateProfile(safe);
  if (!res.ok) {
    profileStatusLine.classList.add('warn');
    profileStatusLine.textContent = res.error || 'No se pudo cargar el perfil.';
    return;
  }
  updateLobbyLabels();
  if (!heroesScreen.hidden) {
    renderHeroFeature();
    renderHeroStrip();
  }
  if (res.source === 'server') {
    profileStatusLine.classList.remove('warn');
    profileStatusLine.textContent = `${res.existed ? 'Perfil cargado' : 'Perfil creado'} en ${res.path}`;
  } else {
    profileStatusLine.classList.add('warn');
    profileStatusLine.textContent = 'Guardado en respaldo local (abrí el juego con iniciar.bat para saves/ real).';
  }
  setTimeout(() => {
    profileModal.hidden = true;
  }, 550);
}

// ============ CAMINO DE TROFEOS ============
function openTrophyRoad() {
  trophyRoadModal.hidden = false;
  renderTrophyRoad();
}

function renderTrophyRoad() {
  const total = profileManager.getTotalTrophies();
  const claimed = profileManager.profile.claimedMilestones;
  const maxMilestone = TROPHY_ROAD[TROPHY_ROAD.length - 1]?.trophies || 100;
  const nextMilestone = TROPHY_ROAD.find((m) => total < m.trophies);

  roadTotalTrophies.textContent = `${total}`;
  roadProgressFill.style.width = `${Math.min(100, Math.round((total / maxMilestone) * 100))}%`;
  roadNextLabel.textContent = nextMilestone ? `Sig: ${nextMilestone.trophies} 🏆` : '¡Todos alcanzados!';

  trophyRoadList.innerHTML = '';
  for (const m of TROPHY_ROAD) {
    const isClaimed = claimed.includes(m.id);
    const isReached = total >= m.trophies;

    const row = document.createElement('div');
    row.className = `road-item${m.featured ? ' featured' : ''}${isReached && !isClaimed ? ' reached' : ''}${isClaimed ? ' claimed' : ''}`;

    const tBox = document.createElement('div');
    tBox.className = 'road-trophies';
    tBox.textContent = `${m.trophies} 🏆`;

    const iconBox = document.createElement('div');
    iconBox.className = 'road-icon-box';
    if (m.unlockSkin) {
      const hero = getHeroById(m.unlockSkin.heroId);
      const skin = getActiveSkin(hero, m.unlockSkin.skinId);
      iconBox.appendChild(createThumbEl(hero, skin, false));
    } else {
      iconBox.textContent = m.icon;
    }

    const info = document.createElement('div');
    info.className = 'road-info';
    info.innerHTML = `
      <div class="road-info-title">${m.title}</div>
      <div class="road-info-sub">${m.featured ? '¡Skin exclusiva de Rey Arturo!' : 'Recompensa del Camino de Trofeos'}</div>
    `;

    const btn = document.createElement('button');
    btn.type = 'button';
    if (isClaimed) {
      btn.className = 'road-claim-btn claimed';
      btn.textContent = '✓ RECLAMADO';
      btn.disabled = true;
    } else if (isReached) {
      btn.className = 'road-claim-btn ready';
      btn.textContent = 'RECLAMAR';
      btn.addEventListener('click', async () => {
        const res = await profileManager.claimMilestone(m.id);
        if (res.ok) {
          if (m.unlockSkin) game.sound.playUnlock();
          else game.sound.playCoin();
          renderTrophyRoad();
          updateLobbyLabels();
          if (!heroesScreen.hidden) {
            renderHeroFeature();
            renderHeroStrip();
          }
        }
      });
    } else {
      btn.className = 'road-claim-btn locked';
      btn.textContent = `🔒 ${m.trophies - total} 🏆`;
      btn.disabled = true;
    }

    row.appendChild(tBox);
    row.appendChild(iconBox);
    row.appendChild(info);
    row.appendChild(btn);
    trophyRoadList.appendChild(row);
  }
}

// ============ DROPS DE LEYENDA ============
function resetDropStage() {
  const count = profileManager.profile.pendingDrops;
  dropOrbBtn.style.background = '';
  dropOrbBtn.style.boxShadow = '';
  dropOrbIcon.textContent = count > 0 ? '🎁' : '📭';
  dropOrbBtn.disabled = count <= 0;
  dropRarityLabel.style.color = '#f0abfc';
  dropRarityLabel.textContent = count > 0 ? 'Tocá el Drop para abrir' : 'Sin Drops disponibles';
  dropRewardText.textContent = count > 0 ? '' : 'Ganás 1 Drop cada 2 victorias o al subir en Trofeos.';
  openAnotherDropBtn.hidden = true;
  dropCounterFoot.textContent = `Disponibles: ${count}`;
}

function openStarDropModal() {
  starDropModal.hidden = false;
  resetDropStage();
}

async function triggerOpenDrop() {
  if (dropAnimating || profileManager.profile.pendingDrops <= 0) return;
  dropAnimating = true;
  dropOrbBtn.disabled = true;
  dropOrbBtn.classList.add('shaking');
  game.sound.playClick();

  setTimeout(async () => {
    dropOrbBtn.classList.remove('shaking');
    const res = await profileManager.openStarDrop();
    dropAnimating = false;
    if (!res.ok) {
      resetDropStage();
      return;
    }
    const { rarity, coins, bonusDrop } = res.reward;
    game.sound.playDropOpen(rarity.id);
    dropOrbBtn.style.background = `radial-gradient(circle at 35% 30%, #ffffff, ${rarity.color} 55%, #0f172a)`;
    dropOrbBtn.style.boxShadow = `0 0 42px ${rarity.glow}, 0 8px 0 rgba(0,0,0,0.48)`;
    dropOrbIcon.textContent = rarity.id === 'legendario' ? '👑' : rarity.id === 'epico' ? '💎' : rarity.id === 'raro' ? '✨' : '🪙';
    dropRarityLabel.style.color = rarity.color;
    dropRarityLabel.textContent = `¡${rarity.name.toUpperCase()}!`;
    dropRewardText.textContent = bonusDrop
      ? `+${coins} Monedas 🪙  + 1 Drop Extra 🎁`
      : `+${coins} Monedas 🪙`;

    const left = profileManager.profile.pendingDrops;
    dropCounterFoot.textContent = `Disponibles: ${left}`;
    openAnotherDropBtn.hidden = left <= 0;
    updateLobbyLabels();
  }, 420);
}

// ============ HUD EN PARTIDA ============
function updateHud(snap) {
  fpsBadge.textContent = `${snap.fps} FPS`;
  hudModeLabel.textContent = `${snap.modeName} · ${snap.mapName}`;
  hudTimerLabel.textContent = formatTime(snap.timeLeft);

  if (snap.modeId === 'gemas') {
    const cd = snap.gemCountdownTeam ? ` · ⏱ ${snap.gemCountdown}s` : '';
    hudScoreLabel.textContent = `◆ ${snap.blueGems}  —  ${snap.redGems} ◆${cd}`;
    objectiveBanner.classList.toggle('countdown', Boolean(snap.gemCountdownTeam));
  } else if (snap.modeId === 'duelo') {
    hudScoreLabel.textContent = `Rondas: ${snap.blueRounds} — ${snap.redRounds}`;
    objectiveBanner.classList.remove('countdown');
  } else if (snap.modeId === 'altares') {
    const badges = (snap.altarsState || [])
      .map((a) => `${a.label}${a.lockedBy === 'blue' ? '🔵' : a.lockedBy === 'red' ? '🔴' : '·'}`)
      .join(' ');
    hudScoreLabel.textContent = `${snap.blueAltar} — ${snap.redAltar} (${badges})`;
    objectiveBanner.classList.remove('countdown');
  } else if (snap.modeId === 'balon') {
    hudScoreLabel.textContent = `⚽ ${snap.blueGoals || 0}  —  ${snap.redGoals || 0} ⚽`;
    objectiveBanner.classList.remove('countdown');
  } else if (snap.modeId === 'showdown') {
    hudScoreLabel.textContent = `Vivos: ${snap.aliveCount}/10`;
    objectiveBanner.classList.remove('countdown');
  }

  if (snap.eventToast) {
    eventToast.hidden = false;
    eventToast.textContent = snap.eventToast;
  } else {
    eventToast.hidden = true;
  }

  if (snap.roundBanner) {
    roundBanner.hidden = false;
    roundBanner.textContent = snap.roundBanner;
  } else {
    roundBanner.hidden = true;
  }

  const p = snap.player;
  if (!p) return;

  if (!p.alive && snap.modeId !== 'showdown' && snap.modeId !== 'duelo') {
    respawnOverlay.hidden = false;
    respawnCount.textContent = `${Math.max(1, p.respawnTimer)}`;
  } else {
    respawnOverlay.hidden = true;
  }

  // Barra de vida + estado de regeneración pasiva
  const hpPct = Math.max(0, Math.min(100, Math.round((p.hp / Math.max(1, p.maxHp)) * 100)));
  hudHpFill.style.width = `${hpPct}%`;
  hudHpStrip.classList.toggle('regenerating', Boolean(p.isRegenerating));
  if (p.isRegenerating) {
    hudHpText.textContent = `${Math.max(0, p.hp)} / ${p.maxHp}`;
    hudRegenTag.hidden = false;
    hudRegenTag.textContent = '+ REGEN';
  } else if (p.hp < p.maxHp && p.regenCountdown > 0) {
    hudHpText.textContent = `${Math.max(0, p.hp)} / ${p.maxHp}`;
    hudRegenTag.hidden = false;
    hudRegenTag.textContent = `${p.regenCountdown.toFixed(1)}s`;
  } else {
    hudHpText.textContent = `${Math.max(0, p.hp)} / ${p.maxHp}`;
    hudRegenTag.hidden = true;
  }

  // Munición dinámica (ej. Circe tiene 2 barras, el resto 3)
  const maxAmmo = Math.max(1, Math.min(3, Math.round(p.maxAmmo || 3)));
  for (let i = 0; i < 3; i++) {
    const pipWrap = pipEls[i].parentElement;
    if (pipWrap) pipWrap.style.display = i < maxAmmo ? '' : 'none';
    const fill = Math.max(0, Math.min(1, p.ammo - i));
    pipEls[i].style.width = `${Math.round(fill * 100)}%`;
  }

  // Súper + anillo de progreso radial
  superBtn.style.setProperty('--super-deg', `${Math.round((p.superCharge / 100) * 360)}deg`);
  superChargeLabel.textContent = p.superCharge >= 100 ? 'LISTA' : `${p.superCharge}%`;
  superBtn.classList.toggle('ready', p.superCharge >= 100);

  // Gadget (visible y activo al alcanzar Nivel 5)
  syncGadgetVisibility(Boolean(p.gadgetUnlocked));
  if (GADGETS_ENABLED && p.gadgetUnlocked) {
    const gReady = p.gadgetUses > 0 && p.gadgetCooldown <= 0;
    gadgetUsesLabel.textContent = p.gadgetCooldown > 0
      ? `${p.gadgetCooldown.toFixed(1)}s`
      : `${p.gadgetUses}×`;
    gadgetBtn.classList.toggle('disabled', !gReady);
  }
}

async function handleMatchEnded(res) {
  // Primero renderizamos datos inmediatos, luego aplicamos recompensas reales y guardamos en saves/
  renderResult(res, null);
  const reward = await profileManager.applyMatchResult({
    heroId: res.heroId || selectedHeroId,
    modeId: res.modeId || GAME_MODES[selectedModeIdx].id,
    victory: res.victory,
    placement: res.placement,
  });
  if (reward.trophyDelta > 0) {
    game.sound.playTrophyGain();
  } else if (reward.trophyDelta < 0) {
    game.sound.playTrophyLoss();
  }
  if (reward.gemsEarned > 0) {
    setTimeout(() => game.sound.playGem(), 180);
  }
  renderResult(res, reward);
  updateLobbyLabels();
}

function renderResult(res, reward) {
  resultMode.textContent = `${res.modeName} · ${res.mapName} · ${res.biomeName} · Nv.${res.level || 1} · IA ${res.difficulty || 'normal'}`;
  resultTitle.textContent = res.title;
  resultTitle.classList.toggle('defeat', !res.victory);

  if (reward) {
    const sign = reward.trophyDelta > 0 ? '+' : '';
    const tClass = reward.trophyDelta > 0 ? 'gain' : reward.trophyDelta < 0 ? 'loss' : '';
    const chips = [
      `<span class="reward-chip ${tClass}">${sign}${reward.trophyDelta} 🏆 (${reward.newTrophies})</span>`,
      `<span class="reward-chip coins">+${reward.coinsEarned} 🪙</span>`,
    ];
    if (reward.gemsEarned > 0) {
      chips.push(`<span class="reward-chip gems">+${reward.gemsEarned} 💎</span>`);
    }
    if (reward.firstWinBonus) {
      chips.push(`<span class="reward-chip drop">1ª Victoria +🎁</span>`);
    }
    if (reward.dropsEarned > 0) {
      chips.push(`<span class="reward-chip drop">+${reward.dropsEarned} Drop${reward.dropsEarned > 1 ? 's' : ''} 🎁</span>`);
    } else {
      chips.push(`<span class="reward-chip">Drop: ${reward.winStreakForDrop}/${WINS_PER_DROP} victorias</span>`);
    }
    if (reward.reachedShadowKing) {
      chips.push(`<span class="reward-chip gain">⚔ ¡Rey de las Sombras listo!</span>`);
    }
    resultRewards.innerHTML = chips.join('');
    resultRoadBtn.hidden = reward.claimableCount <= 0;
    if (reward.claimableCount > 0) {
      resultRoadBtn.textContent = reward.reachedShadowKing
        ? '⚔ RECLAMAR SKIN'
        : `🏆 RECLAMAR (${reward.claimableCount})`;
    }
  } else {
    resultRewards.innerHTML = '';
    resultRoadBtn.hidden = true;
  }

  const rosterLine = res.blueRoster?.length
    ? `<div style="margin-top:8px;font-size:11px;color:#94a3b8;">Azul: ${res.blueRoster.join(', ')}<br/>Rojo: ${res.redRoster.join(', ')}</div>`
    : '';
  resultSub.innerHTML = `${res.heroName ? `${res.heroName} — ` : ''}${res.subtitle}${rosterLine}`;
  resultStats.innerHTML = `
    <div class="stat-box"><div class="stat-label">Eliminaciones</div><div class="stat-val">${res.kills}</div></div>
    <div class="stat-box"><div class="stat-label">Caídas</div><div class="stat-val">${res.deaths}</div></div>
    <div class="stat-box"><div class="stat-label">Daño</div><div class="stat-val">${res.damageDealt || 0}</div></div>
    <div class="stat-box"><div class="stat-label">Duración</div><div class="stat-val">${formatTime(res.timePlayed || 0)}</div></div>
  `;
}

// Audio: desbloqueo automático + mute (botón o tecla M)
function syncMuteButtons() {
  const icon = game.sound.muted ? '🔇' : '🔊';
  muteBtn.textContent = icon;
  hudMuteBtn.textContent = icon;
}

function toggleMute() {
  game.sound.unlock();
  game.sound.toggleMute();
  syncMuteButtons();
}

muteBtn.addEventListener('click', toggleMute);
hudMuteBtn.addEventListener('click', toggleMute);

window.addEventListener('pointerdown', () => game.sound.unlock(), { once: true });
window.addEventListener('keydown', (e) => {
  game.sound.unlock();
  if (e.code === 'KeyM' && document.activeElement !== profileNameInput) toggleMute();
});

// Eventos de UI
document.getElementById('openHeroesBtn').addEventListener('click', () => {
  game.sound.playClick();
  heroesScreen.hidden = false;
  renderClassFilters();
  renderHeroFeature();
  renderHeroStrip();
});

document.getElementById('closeHeroesBtn').addEventListener('click', () => {
  game.sound.playClick();
  heroesScreen.hidden = true;
});

upgradeHeroBtn.addEventListener('click', async () => {
  game.sound.unlock();
  const res = await profileManager.upgradeHero(selectedHeroId);
  if (res.ok) {
    game.sound.playUpgrade();
    updateLobbyLabels();
    renderHeroFeature();
    renderHeroStrip();
  }
});

document.getElementById('openProfileBtn').addEventListener('click', () => {
  game.sound.playClick();
  openProfileModal(false);
});

document.getElementById('closeProfileBtn').addEventListener('click', () => {
  game.sound.playClick();
  profileModal.hidden = true;
});

profileNameInput.addEventListener('input', updateProfilePreview);

profileForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  game.sound.unlock();
  game.sound.playClick();
  await submitProfileName(profileNameInput.value);
});

// ============ TIENDA DE SKINS (GEMAS) ============
function openShopModal() {
  shopModal.hidden = false;
  shopStatusLine.textContent = '';
  shopStatusLine.classList.remove('warn');
  renderShop();
}

function renderShop() {
  const gems = profileManager.profile.gems || 0;
  shopGemsLabel.textContent = `${gems}`;

  shopPricesBar.innerHTML = Object.values(SKIN_RARITY_META)
    .map((r) => `<span class="price-tier-chip" style="border-color:${r.color};color:${r.color}">${r.name}: ${r.priceGems} 💎</span>`)
    .join('');

  // Exclusivas de Camino de Trofeos (Rey de las Sombras a 100 copas)
  shopTrophyExclusive.innerHTML = '';
  for (const item of TROPHY_ROAD_EXCLUSIVE_SKINS) {
    const hero = getHeroById(item.heroId);
    const skin = getActiveSkin(hero, item.skinId);
    const unlocked = profileManager.isSkinUnlocked(item.heroId, skin);

    const card = document.createElement('div');
    card.className = `shop-card featured${unlocked ? ' owned' : ''}`;

    const art = document.createElement('div');
    art.className = 'shop-art';
    art.appendChild(createThumbEl(hero, skin, false));

    const rTag = document.createElement('span');
    rTag.className = 'shop-rarity-tag';
    rTag.style.color = item.rarityMeta.color;
    rTag.textContent = item.rarityMeta.name;

    const name = document.createElement('div');
    name.className = 'shop-skin-name';
    name.textContent = item.name;

    const sub = document.createElement('div');
    sub.className = 'shop-skin-sub';
    sub.textContent = `${item.heroName} · ${item.trophiesRequired} 🏆`;

    const btn = document.createElement('button');
    btn.type = 'button';
    if (unlocked) {
      btn.className = 'shop-buy-btn owned';
      btn.textContent = '✓ DESBLOQUEADA';
      btn.disabled = true;
    } else {
      btn.className = 'shop-buy-btn road';
      btn.textContent = 'VER EN CAMINO';
      btn.addEventListener('click', () => {
        game.sound.playClick();
        shopModal.hidden = true;
        openTrophyRoad();
      });
    }

    card.appendChild(art);
    card.appendChild(rTag);
    card.appendChild(name);
    card.appendChild(sub);
    card.appendChild(btn);
    shopTrophyExclusive.appendChild(card);
  }

  // Skins comprables con Gemas
  const items = getShopSkins();
  shopSkinsGrid.innerHTML = '';
  if (items.length === 0) {
    const empty = document.createElement('div');
    empty.className = 'shop-empty-note';
    empty.innerHTML = 'Próximamente se sumarán nuevas skins acá.<br/>Subí su PNG a <code>assets/heroes/</code> y agregala en <code>src/data/heroes.js</code> con <code>unlockSource: \'shop\'</code> y su rareza.';
    shopSkinsGrid.appendChild(empty);
    return;
  }

  for (const item of items) {
    const hero = getHeroById(item.heroId);
    const skin = getActiveSkin(hero, item.skinId);
    const owned = profileManager.isSkinUnlocked(item.heroId, skin);
    const canBuy = gems >= item.priceGems;

    const card = document.createElement('div');
    card.className = `shop-card${owned ? ' owned' : ''}`;

    const art = document.createElement('div');
    art.className = 'shop-art';
    art.appendChild(createThumbEl(hero, skin, false));

    const rTag = document.createElement('span');
    rTag.className = 'shop-rarity-tag';
    rTag.style.color = item.rarityMeta.color;
    rTag.textContent = item.rarityMeta.name;

    const name = document.createElement('div');
    name.className = 'shop-skin-name';
    name.textContent = item.name;

    const sub = document.createElement('div');
    sub.className = 'shop-skin-sub';
    sub.textContent = item.heroName;

    const btn = document.createElement('button');
    btn.type = 'button';
    if (owned) {
      btn.className = 'shop-buy-btn owned';
      btn.textContent = '✓ ADQUIRIDA';
      btn.disabled = true;
    } else {
      btn.className = 'shop-buy-btn';
      btn.disabled = !canBuy;
      btn.textContent = `COMPRAR · ${item.priceGems} 💎`;
      btn.addEventListener('click', async () => {
        game.sound.unlock();
        const res = await profileManager.buyShopSkin(item);
        if (res.ok) {
          game.sound.playPurchase();
          shopStatusLine.classList.remove('warn');
          shopStatusLine.textContent = `¡Compraste ${item.name}! Ya podés equiparla en Héroes.`;
          updateLobbyLabels();
          renderShop();
          if (!heroesScreen.hidden) {
            renderHeroFeature();
            renderHeroStrip();
          }
        } else {
          shopStatusLine.classList.add('warn');
          shopStatusLine.textContent = res.reason || 'No se pudo completar la compra.';
        }
      });
    }

    card.appendChild(art);
    card.appendChild(rTag);
    card.appendChild(name);
    card.appendChild(sub);
    card.appendChild(btn);
    shopSkinsGrid.appendChild(card);
  }
}

document.getElementById('openShopBtn').addEventListener('click', () => {
  game.sound.playClick();
  openShopModal();
});

document.getElementById('openShopSideBtn').addEventListener('click', () => {
  game.sound.playClick();
  openShopModal();
});

document.getElementById('closeShopBtn').addEventListener('click', () => {
  game.sound.playClick();
  shopModal.hidden = true;
});

document.getElementById('openTrophyRoadBtn').addEventListener('click', () => {
  game.sound.playClick();
  openTrophyRoad();
});

document.getElementById('openTrophySideBtn').addEventListener('click', () => {
  game.sound.playClick();
  openTrophyRoad();
});

document.getElementById('closeTrophyRoadBtn').addEventListener('click', () => {
  game.sound.playClick();
  trophyRoadModal.hidden = true;
});

openDropBtn.addEventListener('click', () => {
  game.sound.playClick();
  openStarDropModal();
});

document.getElementById('closeDropBtn').addEventListener('click', () => {
  game.sound.playClick();
  starDropModal.hidden = true;
});

doneDropBtn.addEventListener('click', () => {
  game.sound.playClick();
  starDropModal.hidden = true;
});

dropOrbBtn.addEventListener('click', () => {
  game.sound.unlock();
  triggerOpenDrop();
});

openAnotherDropBtn.addEventListener('click', () => {
  game.sound.playClick();
  resetDropStage();
});

document.getElementById('cycleModeBtn').addEventListener('click', () => {
  game.sound.playClick();
  selectedModeIdx = (selectedModeIdx + 1) % GAME_MODES.length;
  updateLobbyLabels();
});

document.getElementById('cycleDiffBtn').addEventListener('click', () => {
  game.sound.playClick();
  selectedDiffIdx = (selectedDiffIdx + 1) % BOT_DIFFICULTIES.length;
  updateLobbyLabels();
});

lobbySkinBtn.addEventListener('click', () => {
  game.sound.playClick();
  const hero = getHeroById(selectedHeroId);
  if (!hero.skins || hero.skins.length < 2) return;
  const altSkin = hero.skins[1];
  if (!profileManager.isSkinUnlocked(hero.id, altSkin)) {
    if (altSkin.unlockSource === 'shop') openShopModal();
    else openTrophyRoad();
    return;
  }
  selectedSkinId = selectedSkinId === 'base' ? altSkin.id : 'base';
  updateLobbyLabels();
});

fallbackToggleBtn.addEventListener('click', () => {
  game.sound.playClick();
  forceFallback = !forceFallback;
  game.setForceFallback(forceFallback);
  fallbackToggleBtn.classList.toggle('active', forceFallback);
  fallbackToggleBtn.textContent = forceFallback ? 'Respaldo: ON' : 'Probar respaldo';
  renderHeroFeature();
  renderHeroStrip();
});

document.getElementById('playBtn').addEventListener('click', () => {
  game.sound.unlock();
  game.sound.playClick();
  game.startMatch();
});

document.getElementById('pauseBtn').addEventListener('click', () => {
  game.sound.playClick();
  game.togglePause();
});

document.getElementById('resumeBtn').addEventListener('click', () => {
  game.sound.playClick();
  game.togglePause();
});

document.getElementById('pauseRestartBtn').addEventListener('click', () => {
  game.sound.unlock();
  game.sound.playClick();
  game.startMatch();
});

document.getElementById('pauseLobbyBtn').addEventListener('click', () => {
  game.sound.playClick();
  game.returnToLobby();
});

document.getElementById('exitMatchBtn').addEventListener('click', () => {
  game.sound.playClick();
  game.returnToLobby();
});

document.getElementById('rematchBtn').addEventListener('click', () => {
  game.sound.unlock();
  game.sound.playClick();
  game.startMatch();
});

document.getElementById('resultLobbyBtn').addEventListener('click', () => {
  game.sound.playClick();
  game.returnToLobby();
});

resultRoadBtn.addEventListener('click', () => {
  game.sound.playClick();
  game.returnToLobby();
  openTrophyRoad();
});

assetLoader.onChange((stats) => {
  const missingTxt = stats.missing > 0 ? ` · ${stats.missing} respaldo` : '';
  statusBadge.textContent = `PNG: ${stats.loaded}/${stats.total}${missingTxt}`;
  statusBadge.classList.toggle('status-warn', stats.missing > 0);
  statusBadge.classList.toggle('status-ok', stats.missing === 0 && stats.loaded === stats.total);
  if (!heroesScreen.hidden) {
    renderHeroFeature();
    renderHeroStrip();
  }
  if (!trophyRoadModal.hidden) {
    renderTrophyRoad();
  }
  if (!shopModal.hidden) {
    renderShop();
  }
});

// Inicialización + carga automática del último perfil o pedido en primera entrada
async function bootstrap() {
  updateLobbyLabels();
  syncScreens('lobby');
  assetLoader.preloadHeroes(HEROES);
  assetLoader.preloadUiAssets(UI_ASSETS).then(() => {
    assetLoader.applyUiButtonSkins({
      playBtn: document.getElementById('playBtn'),
      heroesBtn: document.getElementById('openHeroesBtn'),
      shopBtn: document.getElementById('openShopSideBtn'),
      rewardsBtn: document.getElementById('openTrophySideBtn'),
      dropIcon: dropPillImg,
    });
    if (dropPillImg && !dropPillImg.hidden) {
      dropPillEmoji.hidden = true;
      dropOrbImg.src = dropPillImg.src;
      dropOrbImg.hidden = false;
      dropOrbIcon.hidden = true;
    }
  });
  game.start();

  const lastUser = profileManager.getLastSavedUser();
  if (lastUser) {
    await profileManager.loadOrCreateProfile(lastUser);
    updateLobbyLabels();
  } else {
    openProfileModal(true);
  }
}

bootstrap();
