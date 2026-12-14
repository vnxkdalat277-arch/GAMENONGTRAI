export const CROPS = {
  rau: { name: 'Rau xanh', icon: '🥬', growSec: 120, seedCost: 2, sell: 6, xp: 2 },
  lua: { name: 'Lúa', icon: '🌾', growSec: 300, seedCost: 3, sell: 10, xp: 3 },
  ca_chua: { name: 'Cà chua', icon: '🍅', growSec: 1800, seedCost: 5, sell: 22, xp: 6 },
  dau: { name: 'Dâu tây', icon: '🍓', growSec: 3600, seedCost: 8, sell: 40, xp: 10 },
  ca_phe: { name: 'Cà phê', icon: '☕', growSec: 14400, seedCost: 15, sell: 90, xp: 25 },
};
export const PRODUCTS = {
  bot_lua: { name: 'Bột lúa', icon: '🌾', from: 'lua', need: 3, sell: 45, xp: 8 },
  sot_ca_chua: { name: 'Sốt cà chua', icon: '🥫', from: 'ca_chua', need: 3, sell: 95, xp: 14 },
  mut_dau: { name: 'Mứt dâu', icon: '🍓', from: 'dau', need: 3, sell: 170, xp: 22 },
  ca_phe_rang: { name: 'Cà phê rang', icon: '☕', from: 'ca_phe', need: 2, sell: 260, xp: 35 },
};
export const ITEMS = { ...Object.fromEntries(Object.entries(CROPS).map(([k, v]) => [k, { name: v.name, icon: v.icon, sell: v.sell }])), ...PRODUCTS };
export function defaultState() {
  return {
    profile: { coins: 100, xp: 0, level: 1, timeBankSec: 0 },
    farm: null, // {polygon:[{lat,lng}], center:{lat,lng}, areaM2, cells:[{id,x,y,lat,lng}], unlocked:50}
    plots: {}, // cellId -> {crop, plantedAt, boostUntil, watered}
    inventory: { rau: 0, lua: 0, ca_chua: 0, dau: 0, ca_phe: 0, bot_lua: 0, sot_ca_chua: 0, mut_dau: 0, ca_phe_rang: 0, phan_huu_co: 2 },
    buildings: { may_xay: false, bep: false, xuong_rang: false },
    stats: { harvested: 0, helped: 0 },
  };
}
export function progress(plot, now) {
  const crop = CROPS[plot.crop];
  if (!crop) return 1;
  let elapsed = now - plot.plantedAt;
  if (plot.boostUntil && plot.boostUntil > plot.plantedAt) elapsed += Math.min(now, plot.boostUntil) - plot.plantedAt; // x2 while boosted
  if (plot.watered) elapsed += crop.growSec * 0.2;
  return Math.min(1, elapsed / crop.growSec);
}
export function gainXp(state, xp) {
  state.profile.xp += xp;
  state.profile.level = 1 + Math.floor(Math.sqrt(state.profile.xp / 50));
}
