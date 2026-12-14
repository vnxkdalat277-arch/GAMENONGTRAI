export const CROPS = {
  rau: { name: 'Rau xanh', icon: '🥬', growSec: 120, seedCost: 2, sell: 6, xp: 2, color: 0x58b368, fruit: 0x2e7d32 },
  lua: { name: 'Lúa', icon: '🌾', growSec: 300, seedCost: 3, sell: 10, xp: 3, color: 0xd9b84a, fruit: 0xf2d16b },
  ca_chua: { name: 'Cà chua', icon: '🍅', growSec: 1800, seedCost: 5, sell: 22, xp: 6, color: 0x4e9b47, fruit: 0xe23b2e },
  dau: { name: 'Dâu tây', icon: '🍓', growSec: 3600, seedCost: 8, sell: 40, xp: 10, color: 0x3f9142, fruit: 0xe5486c },
  ca_phe: { name: 'Cà phê', icon: '☕', growSec: 14400, seedCost: 15, sell: 90, xp: 25, color: 0x2f6b3a, fruit: 0xc0392b },
};
export const PRODUCTS = {
  bot_lua: { name: 'Bột lúa', icon: '🌾', from: 'lua', need: 3, sell: 45, xp: 8 },
  sot_ca_chua: { name: 'Sốt cà chua', icon: '🥫', from: 'ca_chua', need: 3, sell: 95, xp: 14 },
  mut_dau: { name: 'Mứt dâu', icon: '🍓', from: 'dau', need: 3, sell: 170, xp: 22 },
  ca_phe_rang: { name: 'Cà phê rang', icon: '☕', from: 'ca_phe', need: 2, sell: 260, xp: 35 },
};
export const ANIMALS = {
  ga: { name: 'Gà', icon: '🐔', cost: 30, product: 'trung', productName: 'Trứng gà', cycleSec: 600, sell: 9, xp: 3, max: 30 },
  bo: { name: 'Bò sữa', icon: '🐄', cost: 120, product: 'sua', productName: 'Sữa bò', cycleSec: 1800, sell: 32, xp: 8, max: 12 },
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
    plots: {}, // cellId -> {crop, plantedAt, boostUntil, watered, speedFactor}
    inventory: { rau: 0, lua: 0, ca_chua: 0, dau: 0, ca_phe: 0, bot_lua: 0, sot_ca_chua: 0, mut_dau: 0, ca_phe_rang: 0, trung: 0, sua: 0, phan_huu_co: 2 },
    buildings: { may_xay: false, bep: false, xuong_rang: false },
    animals: { ga: 2, bo: 0 },
    animalReadyAt: { ga: 0, bo: 0 },
    weather: null, // {temp, humidity, precip, code, isDay, utcOffset, factor, label, updatedAt}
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
  if (state.weather === undefined) state.weather = null;
  return state;
}
// Hệ số tốc độ lớn theo thời tiết thật tại vườn.
export function weatherFactor(w) {
  if (!w) return 1;
  if ((w.precip || 0) > 0.2 || [51, 53, 55, 61, 63, 65, 80, 81, 82, 95, 96, 99].includes(w.code)) return 1.25; // mưa thật: cây uống nước, lớn nhanh hơn
  if (w.temp != null && (w.temp < 10 || w.temp > 36)) return 0.9; // quá lạnh / quá nóng
  if (w.isDay && [0, 1].includes(w.code)) return 1.1; // nắng đẹp
  return 1;
}
export function weatherLabel(w) {
  if (!w) return 'Đang lấy thời tiết thật…';
  const rain = (w.precip || 0) > 0.2 || [51, 53, 55, 61, 63, 65, 80, 81, 82].includes(w.code);
  if ([95, 96, 99].includes(w.code)) return '⛈️ Giông tại vườn';
  if (rain) return '🌧️ Mưa thật tại vườn, cây lớn nhanh x1,25';
  if ([0, 1].includes(w.code)) return w.isDay ? '☀️ Nắng đẹp, cây lớn nhanh x1,1' : '🌙 Trời quang ban đêm';
  if ([2, 3].includes(w.code)) return '⛅ Nhiều mây';
  if ([45, 48].includes(w.code)) return '🌫️ Sương mù';
  return '🌤️ Thời tiết tại vườn';
}
export function progress(plot, now) {
  const crop = CROPS[plot.crop];
  if (!crop) return 1;
  let elapsed = now - plot.plantedAt;
  if (plot.boostUntil && plot.boostUntil > plot.plantedAt) elapsed += Math.min(now, plot.boostUntil) - plot.plantedAt; // bón phân x2
  if (plot.watered) elapsed += crop.growSec * 0.2;
  elapsed *= (plot.speedFactor || 1); // thời tiết thật lúc gieo
  return Math.min(1, elapsed / crop.growSec);
}
export function gainXp(state, xp) {
  state.profile.xp += xp;
  state.profile.level = 1 + Math.floor(Math.sqrt(state.profile.xp / 50));
}
