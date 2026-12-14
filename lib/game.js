export const CROPS = {
  rau: { name: 'Rau xanh', icon: '🥬', growSec: 45, seedCost: 2, sell: 6, xp: 2, color: 0x58b368, fruit: 0x2e7d32 },
  lua: { name: 'Lúa', icon: '🌾', growSec: 90, seedCost: 3, sell: 10, xp: 3, color: 0xd9b84a, fruit: 0xf2d16b },
  ca_chua: { name: 'Cà chua', icon: '🍅', growSec: 240, seedCost: 5, sell: 22, xp: 6, color: 0x4e9b47, fruit: 0xe23b2e },
  dau: { name: 'Dâu tây', icon: '🍓', growSec: 420, seedCost: 8, sell: 40, xp: 10, color: 0x3f9142, fruit: 0xe5486c },
  ca_phe: { name: 'Cà phê', icon: '☕', growSec: 900, seedCost: 15, sell: 90, xp: 25, color: 0x2f6b3a, fruit: 0xc0392b },
};
export const PRODUCTS = {
  bot_lua: { name: 'Bột lúa', icon: '🌾', from: 'lua', need: 3, sell: 45, xp: 8 },
  sot_ca_chua: { name: 'Sốt cà chua', icon: '🥫', from: 'ca_chua', need: 3, sell: 95, xp: 14 },
  mut_dau: { name: 'Mứt dâu', icon: '🍓', from: 'dau', need: 3, sell: 170, xp: 22 },
  ca_phe_rang: { name: 'Cà phê rang', icon: '☕', from: 'ca_phe', need: 2, sell: 260, xp: 35 },
};
export const ANIMALS = {
  ga: { name: 'Gà', icon: '🐔', cost: 30, product: 'trung', productName: 'Trứng gà', cycleSec: 180, sell: 9, xp: 3, max: 30 },
  bo: { name: 'Bò sữa', icon: '🐄', cost: 120, product: 'sua', productName: 'Sữa bò', cycleSec: 420, sell: 32, xp: 8, max: 12 },
};
export const ITEMS = {
  ...Object.fromEntries(Object.entries(CROPS).map(([k, v]) => [k, { name: v.name, icon: v.icon, sell: v.sell }])),
  ...PRODUCTS,
  trung: { name: 'Trứng gà', icon: '🥚', sell: 9 },
  sua: { name: 'Sữa bò', icon: '🥛', sell: 32 },
};
export function defaultState() {
  return {
    profile: { coins: 100, xp: 0, level: 1, timeBankSec: 0 },
    farm: null, // {polygon:[{lat,lng}], center:{lat,lng}, areaM2, cells:[{id,lat,lng}], unlocked:50}
    plots: {}, // cellId -> {crop, plantedAt, boostFrom, boostUntil, watered}
    inventory: { rau: 0, lua: 0, ca_chua: 0, dau: 0, ca_phe: 0, bot_lua: 0, sot_ca_chua: 0, mut_dau: 0, ca_phe_rang: 0, trung: 0, sua: 0, phan_huu_co: 2 },
    buildings: { may_xay: false, bep: false, xuong_rang: false },
    animals: { ga: 2, bo: 0 },
    animalReadyAt: { ga: 0, bo: 0 },
    stats: { harvested: 0, helped: 0 },
  };
}
// Vá trạng thái cũ (trước bản 3D) để không mất dữ liệu người chơi.
export function ensureState(state) {
  const d = defaultState();
  if (!state || typeof state !== 'object') return d;
  state.profile = { ...d.profile, ...(state.profile || {}) };
  state.plots = state.plots || {};
  state.inventory = { ...d.inventory, ...(state.inventory || {}) };
  state.buildings = { ...d.buildings, ...(state.buildings || {}) };
  state.animals = { ...d.animals, ...(state.animals || {}) };
  state.animalReadyAt = { ...d.animalReadyAt, ...(state.animalReadyAt || {}) };
  state.stats = { ...d.stats, ...(state.stats || {}) };
  // Dọn dữ liệu thời tiết thật của bản cũ: game nay chạy nhịp riêng,
  // vườn/xu/cây đang trồng giữ nguyên, chỉ bỏ hệ số thời tiết.
  delete state.weather;
  for (const plot of Object.values(state.plots)) if (plot) delete plot.speedFactor;
  return state;
}
// Nhịp game riêng, không đồng bộ giờ/thời tiết thật: một ngày game dài
// 6 phút thật, phần lớn thời gian là ban ngày sáng đẹp, hoàng hôn và đêm
// chỉ lướt qua rất ngắn. Mốc tính từ giờ máy chủ nên không gian lận được.
export const GAME_DAY_SEC = 360;
export function gameClock(now) {
  const phase = (((now % GAME_DAY_SEC) + GAME_DAY_SEC) % GAME_DAY_SEC) / GAME_DAY_SEC;
  let label, icon;
  if (phase < 0.14) { label = 'Buổi sáng trong game'; icon = '🌅'; }
  else if (phase < 0.52) { label = 'Ban ngày trong game'; icon = '☀️'; }
  else if (phase < 0.78) { label = 'Buổi chiều trong game'; icon = '🌤️'; }
  else if (phase < 0.9) { label = 'Hoàng hôn trong game'; icon = '🌇'; }
  else { label = 'Đêm ngắn trong game'; icon = '🌙'; }
  return { phase, label, icon, daySec: GAME_DAY_SEC };
}
export function progress(plot, now) {
  const crop = CROPS[plot.crop];
  if (!crop) return 1;
  let elapsed = now - plot.plantedAt;
  if (plot.boostUntil && plot.boostUntil > plot.plantedAt) {
    // Bón phân / tưới giúp: tốc độ x2 trong khoảng boost. Ô cũ chưa có
    // boostFrom thì tính từ lúc gieo như trước, người chơi không bị thiệt.
    const from = Math.max(plot.plantedAt, plot.boostFrom || plot.plantedAt);
    elapsed += Math.max(0, Math.min(now, plot.boostUntil) - from);
  }
  if (plot.watered) elapsed += crop.growSec * 0.2;
  return Math.min(1, elapsed / crop.growSec);
}
export function gainXp(state, xp) {
  state.profile.xp += xp;
  state.profile.level = 1 + Math.floor(Math.sqrt(state.profile.xp / 50));
}
