export const CROPS = {
  rau: { name: 'Rau xanh', icon: '🥬', growSec: 45, seedCost: 2, sell: 6, xp: 2, color: 0x58b368, fruit: 0x2e7d32, level: 1 },
  lua: { name: 'Lúa', icon: '🌾', growSec: 90, seedCost: 3, sell: 10, xp: 3, color: 0xd9b84a, fruit: 0xf2d16b, level: 1 },
  ca_chua: { name: 'Cà chua', icon: '🍅', growSec: 240, seedCost: 5, sell: 22, xp: 6, color: 0x4e9b47, fruit: 0xe23b2e, level: 3 },
  dau: { name: 'Dâu tây', icon: '🍓', growSec: 420, seedCost: 8, sell: 40, xp: 10, color: 0x3f9142, fruit: 0xe5486c, level: 4 },
  ca_phe: { name: 'Cà phê', icon: '☕', growSec: 900, seedCost: 15, sell: 90, xp: 25, color: 0x2f6b3a, fruit: 0xc0392b, level: 7 },
  khoai: { name: 'Khoai lang', icon: '🍠', growSec: 180, seedCost: 4, sell: 16, xp: 5, color: 0x6aa84f, fruit: 0xb565d8, level: 2 },
  ngo: { name: 'Ngô', icon: '🌽', growSec: 300, seedCost: 6, sell: 28, xp: 8, color: 0x7ab648, fruit: 0xf6c945, level: 3 },
  bi_do: { name: 'Bí đỏ', icon: '🎃', growSec: 600, seedCost: 10, sell: 55, xp: 15, color: 0x4e9b47, fruit: 0xe67e22, level: 6 },
  ca_rot: { name: 'Cà rốt', icon: '🥕', growSec: 240, seedCost: 5, sell: 20, xp: 6, color: 0x5da244, fruit: 0xe67e22, level: 2 },
  ot: { name: 'Ớt', icon: '🌶️', growSec: 420, seedCost: 8, sell: 40, xp: 11, color: 0x4e9b47, fruit: 0xe74c3c, level: 4 },
  dua_hau: { name: 'Dưa hấu', icon: '🍉', growSec: 720, seedCost: 12, sell: 70, xp: 18, color: 0x3e8f47, fruit: 0x27ae60, level: 6 },
  huong_duong: { name: 'Hướng dương', icon: '🌻', growSec: 480, seedCost: 9, sell: 48, xp: 13, color: 0x5da244, fruit: 0xf1c40f, level: 5 },
};
export const PRODUCTS = {
  bot_lua: { name: 'Bột lúa', icon: '🌾', from: 'lua', need: 3, sell: 45, xp: 8 },
  sot_ca_chua: { name: 'Sốt cà chua', icon: '🥫', from: 'ca_chua', need: 3, sell: 95, xp: 14 },
  mut_dau: { name: 'Mứt dâu', icon: '🍓', from: 'dau', need: 3, sell: 170, xp: 22 },
  ca_phe_rang: { name: 'Cà phê rang', icon: '☕', from: 'ca_phe', need: 2, sell: 260, xp: 35 },
};
export const ANIMALS = {
  ga: { home: 'coop', name: 'Gà', icon: '🐔', cost: 30, product: 'trung', productName: 'Trứng gà', cycleSec: 180, sell: 9, xp: 3, max: 30, level: 1 },
  bo: { home: 'barn', name: 'Bò sữa', icon: '🐄', cost: 120, product: 'sua', productName: 'Sữa bò', cycleSec: 420, sell: 32, xp: 8, max: 12, level: 5 },
  vit: { home: 'coop', name: 'Vịt', icon: '🦆', cost: 40, product: 'trung_vit', productName: 'Trứng vịt', cycleSec: 240, sell: 14, xp: 4, max: 24, level: 2 },
  de: { home: 'barn', name: 'Dê', icon: '🐐', cost: 90, product: 'sua_de', productName: 'Sữa dê', cycleSec: 360, sell: 26, xp: 7, max: 16, level: 3 },
  heo: { name: 'Heo', icon: '🐷', cost: 100, product: 'thit_heo', productName: 'Thịt heo', cycleSec: 600, sell: 60, xp: 12, max: 12, level: 5, home: 'chuong_heo' },
  ca: { name: 'Cá ao', icon: '🐟', cost: 30, product: 'ca_tuoi', productName: 'Cá tươi', cycleSec: 300, sell: 24, xp: 6, max: 50, level: 2, home: 'pond' },
  cuu: { home: 'barn', name: 'Cừu', icon: '🐑', cost: 80, product: 'len', productName: 'Len cừu', cycleSec: 540, sell: 38, xp: 9, max: 16, level: 4 },
};
export const ITEMS = {
  ...Object.fromEntries(Object.entries(CROPS).map(([k, v]) => [k, { name: v.name, icon: v.icon, sell: v.sell }])),
  ...PRODUCTS,
  trung: { name: 'Trứng gà', icon: '🥚', sell: 9 },
  sua: { name: 'Sữa bò', icon: '🥛', sell: 32 },
  trung_vit: { name: 'Trứng vịt', icon: '🥚', sell: 14 },
  sua_de: { name: 'Sữa dê', icon: '🥛', sell: 26 },
  len: { name: 'Len cừu', icon: '🧶', sell: 38 },
  thit_heo: { name: 'Thịt heo', icon: '🥩', sell: 60 },
  ca_tuoi: { name: 'Cá tươi', icon: '🐟', sell: 24 },
  thuc_an: { name: 'Thức ăn vật nuôi', icon: '🌾', sell: 5 },
};
// ---- Xây dựng / phân vùng kiểu city-builder (zoning) ----
// Người chơi đặt vùng và công trình lên từng ô đất đã mở khóa, như quy hoạch
// một thị trấn nhỏ: khu ruộng, đường, nhà, chuồng, kho, xưởng, ao, cây xanh.
// Mọi sprite đều tự vẽ bằng mã (pixel-art nguyên bản), không dùng asset ngoài.
// Riêng 'field' (khu ruộng) vẫn gieo trồng được và thu hoạch thêm 1 sản phẩm;
// các công trình khác chiếm ô nên không gieo lên được.
export const STRUCTURES = {
  field:      { name: 'Khu ruộng',     icon: '🌱', cost: 5,   level: 1, xp: 2,  appeal: 1, zone: 'Nông nghiệp', desc: 'Vùng trồng trọt quy hoạch, thu hoạch +1 sản phẩm', size: 1 },
  path:       { name: 'Đường mòn',     icon: '🛤️', cost: 3,   level: 1, xp: 1,  appeal: 1, zone: 'Giao thông',  desc: 'Đường đá nối các khu trong nông trại', size: 1 },
  fence:      { name: 'Hàng rào',      icon: '🪵', cost: 4,   level: 1, xp: 1,  appeal: 1, zone: 'Trang trí',   desc: 'Rào gỗ quây vườn, chuồng trại', size: 1 },
  flower:     { name: 'Luống hoa',     icon: '🌸', cost: 8,   level: 1, xp: 2,  appeal: 4, zone: 'Cảnh quan',   desc: 'Hoa pastel làm nông trại xinh và vui hơn', size: 1 },
  tree:       { name: 'Cây ăn quả',    icon: '🌳', cost: 12,  level: 1, xp: 3,  appeal: 5, zone: 'Cảnh quan',   desc: 'Cây tán tròn dễ thương, cho bóng mát', size: 1 },
  pond:       { name: 'Ao cá',         icon: '🐟', cost: 40,  level: 2, xp: 8,  appeal: 6, zone: 'Cảnh quan',   desc: 'Ao nước trong, sen và cá bơi', size: 1 },
  coop:       { name: 'Chuồng gà',     icon: '🐔', cost: 40,  level: 1, xp: 10, appeal: 3, zone: 'Chăn nuôi',   desc: 'Nhà nhỏ xinh cho đàn gà', size: 1 },
  house:      { name: 'Nhà nông dân',  icon: '🏠', cost: 60, level: 1, xp: 20, appeal: 10, zone: 'Nông dân',     desc: 'Nhà mái đỏ, thêm 3 nông dân nông trại', size: 1 },
  warehouse:  { name: 'Kho chứa',      icon: '🏚️', cost: 60, level: 1, xp: 15, appeal: 4, zone: 'Công nghiệp', desc: 'Kho gỗ chứa nông sản', size: 1 },
  barn:       { name: 'Chuồng bò',     icon: '🐄', cost: 150, level: 3, xp: 22, appeal: 6, zone: 'Chăn nuôi',   desc: 'Chuồng lớn mái cong cho bò sữa', size: 1 },
  may_xay:    { name: 'Máy xay',       icon: '⚙️', cost: 150, level: 2, xp: 15, appeal: 3, zone: 'Chế biến',    desc: 'Xay lúa thành bột, mở chế biến bột lúa', size: 1 },
  bep:        { name: 'Bếp chế biến',  icon: '🍳', cost: 250, level: 3, xp: 20, appeal: 4, zone: 'Chế biến',    desc: 'Nấu sốt cà chua và mứt dâu', size: 1 },
  xuong_rang: { name: 'Xưởng rang',    icon: '☕', cost: 400, level: 4, xp: 30, appeal: 5, zone: 'Chế biến',    desc: 'Rang cà phê thơm cả nông trại', size: 1 },
  nha_dan: { name: 'Nhà nông dân', icon: '🏘️', cost: 100, level: 1, xp: 25, appeal: 12, zone: 'Nông dân', desc: 'Khu nhà dân, thêm 6 nông dân', size: 1, residents: 6 },
  chung_cu: { name: 'Chung cư mini', icon: '🏢', cost: 600, level: 4, xp: 45, appeal: 14, zone: 'Nông dân', desc: 'Thêm 15 nông dân', size: 1, residents: 15 },
  nha_kinh: { name: 'Nhà kính', icon: '🪴', cost: 300, level: 3, xp: 30, appeal: 8, zone: 'Sản xuất', desc: 'Khu sản xuất rau hoa trong nhà kính', size: 1 },
  cho: { name: 'Chợ nông sản', icon: '🏪', cost: 350, level: 3, xp: 35, appeal: 12, zone: 'Chức năng', desc: 'Nơi NPC bán nông sản cho khách', size: 1 },
  truong: { name: 'Trường học', icon: '🏫', cost: 450, level: 3, xp: 40, appeal: 15, zone: 'Chức năng', desc: 'Trường cho con em nông dân', size: 1 },
  tram_y_te: { name: 'Trạm y tế', icon: '🏥', cost: 400, level: 3, xp: 35, appeal: 13, zone: 'Chức năng', desc: 'Chăm sóc sức khỏe nông dân', size: 1 },
  chuong_heo: { name: 'Chuồng heo', icon: '🐷', cost: 80, level: 3, xp: 12, appeal: 2, zone: 'Chăn nuôi', desc: 'Một chuồng chứa 1 con heo', size: 1 },
  khu_chan_nuoi: { name: 'Khu chăn nuôi', icon: '🐄', cost: 30, level: 1, xp: 5, appeal: 2, zone: 'Chăn nuôi', desc: 'Khu quy hoạch cho vật nuôi, mỗi con một ô', size: 1 },
  cong_vien: { name: 'Công viên', icon: '🎡', cost: 250, level: 2, xp: 25, appeal: 18, zone: 'Cảnh quan', desc: 'Khu vui chơi cho nông dân', size: 1 },
};
// Chỉ số thị trấn nông trại: nông dân, số công trình, điểm thu hút, hạnh phúc.
export function farmStats(state) {
  const structures = state?.structures || {};
  const counts = {};
  let appeal = 0, buildings = 0;
  for (const t of Object.values(structures)) {
    if (!STRUCTURES[t]) continue;
    counts[t] = (counts[t] || 0) + 1;
    appeal += STRUCTURES[t].appeal;
    if (!['field', 'path', 'fence', 'flower', 'tree', 'pond'].includes(t)) buildings++;
  }
  const residents = 1 + (counts.house || 0) * 2 + (counts.nha_dan || 0) * 6 + (counts.chung_cu || 0) * 15;
  const planted = Object.keys(state?.plots || {}).length;
  const animals = (state?.animals?.ga || 0) + (state?.animals?.bo || 0);
  const happiness = Math.max(5, Math.min(100, Math.round(
    45 + appeal * 0.9 + (counts.path || 0) * 1.2 + (counts.tree || 0) * 1.5
    + (counts.flower || 0) * 1.5 - Math.max(0, buildings - (counts.path || 0)) * 1.5
    + Math.min(10, planted * 0.3))));
  return { counts, appeal, buildings, residents, planted, animals, happiness,
    total: Object.values(counts).reduce((a, b) => a + b, 0) };
}
export function defaultState() {
  return {
    profile: { coins: 100, xp: 0, level: 1, timeBankSec: 0 },
    farm: null, // {polygon:[{lat,lng}], center:{lat,lng}, areaM2, cells:[{id,lat,lng}], unlocked:50}
    plots: {}, // cellId -> {crop, plantedAt, boostFrom, boostUntil, watered}
    structures: {}, // cellId -> loại công trình/vùng đã xây (zoning)
    inventory: { rau: 0, lua: 0, ca_chua: 0, dau: 0, ca_phe: 0, khoai: 0, ngo: 0, bi_do: 0, huong_duong: 0, bot_lua: 0, sot_ca_chua: 0, mut_dau: 0, ca_phe_rang: 0, trung: 0, sua: 0, trung_vit: 0, sua_de: 0, len: 0, phan_huu_co: 2 },
    buildings: { may_xay: false, bep: false, xuong_rang: false },
    animals: { ga: 2, bo: 0, vit: 0, de: 0, cuu: 0, heo: 0, ca: 0 },
    animalCells: {}, // cellId -> loại vật nuôi, mỗi con một ô
    structureGroups: {}, // cellId -> groupId của công trình nhiều ô
    animalReadyAt: { ga: 0, bo: 0, vit: 0, de: 0, cuu: 0, heo: 0, ca: 0 }, fedUntil: {},
    stats: { harvested: 0, helped: 0 },
    npc: { enabled: true, crop: 'auto', lastRun: 0, log: '' },
    orders: [], claimed: [], streak: 0, lastVisitDay: '', farmStyle: 'ben_vung', soilHealth: 80, farmers: [{ name: 'Nông dân An', age: 28, role: 'trong_trot', skill: 1 }], lastAgeDay: 0, diaryPages: 1, upgrades: {}, dailyClaimed: '', pet: '', lastFoodDay: 0, foodShortage: 0, salaryShortage: 0,
  };
}
// Vá trạng thái cũ (trước bản 3D) để không mất dữ liệu người chơi.
export function ensureState(state) {
  const d = defaultState();
  if (!state || typeof state !== 'object') return d;
  state.profile = { ...d.profile, ...(state.profile || {}) };
  state.plots = state.plots || {};
  // Nông trại cũ chưa có zoning: thêm structures rỗng, giữ nguyên mọi dữ liệu cũ.
  state.structures = (state.structures && typeof state.structures === 'object') ? state.structures : {};
  for (const [id, t] of Object.entries(state.structures)) if (!STRUCTURES[t]) delete state.structures[id];
  state.inventory = { ...d.inventory, ...(state.inventory || {}) };
  state.buildings = { ...d.buildings, ...(state.buildings || {}) };
  state.animals = { ...d.animals, ...(state.animals || {}) };
  state.animalCells = state.animalCells || {};
  state.structureGroups = state.structureGroups || {};
  state.animalReadyAt = { ...d.animalReadyAt, ...(state.animalReadyAt || {}) };
  state.stats = { ...d.stats, ...(state.stats || {}) };
  state.npc = { ...d.npc, ...(state.npc || {}) };
  state.orders = state.orders || []; state.claimed = state.claimed || [];
  state.farmStyle = state.farmStyle || 'ben_vung'; state.soilHealth = state.soilHealth ?? 80;
  state.diaryPages = state.diaryPages || 1; state.upgrades = state.upgrades || {};
  state.fedUntil = state.fedUntil || {};
  state.lastFoodDay = state.lastFoodDay || 0; state.foodShortage = state.foodShortage || 0; state.salaryShortage = state.salaryShortage || 0;
  state.farmers = state.farmers || [{ name: 'Nông dân An', age: 28, role: 'trong_trot', skill: 1 }];
  if (!state.orders.length) state.orders = makeOrders(state.profile.level);
  if (state.farm?.cells?.length) state.farm.unlocked = state.farm.cells.length;
  if (state.npc.crop !== 'auto' && !CROPS[state.npc.crop]) state.npc.crop = 'auto';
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

// NPC tự vận hành hoàn toàn: tự chọn cây luân canh, gieo, tưới,
// thu hoạch rồi bán, kể cả nhiều chu kỳ khi người chơi vắng mặt.
// Người chơi chỉ quy hoạch đất và xây dựng theo ý mình.
export function foodNeed(state) {
  const animals = Object.values(state.animals || {}).reduce((a, b) => a + b, 0);
  return { farmers: (state.farmers?.length || 1) * 2, animals, total: (state.farmers?.length || 1) * 2 + animals };
}
export function foodStock(state) {
  return ['rau','ca_chua','ngo','ca_rot','ot','dua_hau','thuc_an'].reduce((sum, k) => sum + (state.inventory?.[k] || 0), 0);
}
export function salaryNeed(state) {
  return (state.farmers || []).reduce((sum, f) => sum + 10 + (f.skill || 1) * 2, 0);
}
export function runNpc(state, now) {
  const day = Math.floor(now / 86400);
  if (state.lastFoodDay && day > state.lastFoodDay) {
    let need = foodNeed(state).total * Math.min(7, day - state.lastFoodDay);
    for (const k of ['thuc_an','rau','ca_chua','ngo','ca_rot','ot','dua_hau']) {
      const take = Math.min(state.inventory[k] || 0, need);
      state.inventory[k] -= take; need -= take;
      if (!need) break;
    }
    state.foodShortage = need;
    const salary = salaryNeed(state) * Math.min(7, day - state.lastFoodDay);
    const paid = Math.min(state.profile.coins, salary);
    state.profile.coins -= paid;
    state.salaryShortage = salary - paid;
    if (need > 0) state.soilHealth = Math.max(0, state.soilHealth - Math.min(10, need));
  }
  state.lastFoodDay = day;
  const gameDay = Math.floor(now / 360);
  if (state.lastAgeDay && gameDay > state.lastAgeDay) {
    const years = Math.floor((gameDay - state.lastAgeDay) / 30);
    if (years > 0) { for (const f of state.farmers || []) { f.age += years; f.skill = Math.min(10, f.skill + years); } state.lastAgeDay = gameDay; }
  } else if (!state.lastAgeDay) state.lastAgeDay = gameDay;
  if (!state?.npc?.enabled || !state.farm) return false;
  const capacity = Math.max(12, farmStats(state).residents * (12 + Math.min(18, (state.profile.level - 1) * 2)));
  const unlocked = state.farm.cells.slice(0, state.farm.unlocked);
  const cropKeys = Object.keys(CROPS);
  const pickCrop = cellId => {
    if (state.npc.crop !== 'auto' && CROPS[state.npc.crop]) return state.npc.crop;
    let h = 0; for (const ch of cellId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    // Luân canh đa dạng, ưu tiên cây lời theo thời gian mà vẫn đủ xu giống.
    const ranked = cropKeys.filter(k => state.profile.coins >= CROPS[k].seedCost)
      .sort((a,b)=>((CROPS[b].sell*2-CROPS[b].seedCost)/CROPS[b].growSec)-((CROPS[a].sell*2-CROPS[a].seedCost)/CROPS[a].growSec));
    return ranked.length ? ranked[h % Math.min(4, ranked.length)] : 'rau';
  };
  let harvested = 0, planted = 0, earned = 0, changed = false;
  for (const cell of unlocked) {
    let plot = state.plots[cell.id];
    let cycles = 0;
    while (plot && progress(plot, now) >= 1 && cycles < 30) {
      const qty = state.structures[cell.id] === 'field' ? 3 : 2;
      earned += CROPS[plot.crop].sell * qty;
      gainXp(state, CROPS[plot.crop].xp);
      harvested++; cycles++; changed = true;
      if (state.structures[cell.id] !== 'field') { delete state.plots[cell.id]; plot = null; break; }
      const nextCrop = pickCrop(cell.id + cycles);
      const maturedAt = plot.plantedAt + CROPS[plot.crop].growSec;
      if (state.profile.coins + earned < CROPS[nextCrop].seedCost) { delete state.plots[cell.id]; plot = null; break; }
      earned -= CROPS[nextCrop].seedCost;
      plot = { crop: nextCrop, plantedAt: Math.min(maturedAt, now), boostFrom: 0, boostUntil: 0, watered: true };
      state.plots[cell.id] = plot; planted++;
      if (now - plot.plantedAt < CROPS[nextCrop].growSec) break;
    }
    if (plot && !plot.watered) { plot.watered = true; changed = true; }
  }
  state.stats.harvested += harvested;
  for (const [k, a] of Object.entries(ANIMALS)) {
    const count = state.animals?.[k] || 0;
    if (count && now < (state.fedUntil?.[k] || 0) && now >= (state.animalReadyAt?.[k] || 0)) {
      const rounds = Math.min(20, 1 + Math.floor((now - state.animalReadyAt[k]) / a.cycleSec));
      earned += a.sell * count * rounds; gainXp(state, a.xp * rounds);
      state.animalReadyAt[k] += a.cycleSec * rounds; changed = true;
    }
  }
  if (state.farmStyle === 'tang_toc') { earned = Math.round(earned * 1.3); state.soilHealth = Math.max(0, (state.soilHealth ?? 80) - Math.ceil(harvested / 10)); } else state.soilHealth = Math.min(100, (state.soilHealth ?? 80) + (harvested ? 1 : 0));
  state.profile.coins += earned;
  let active = Object.keys(state.plots).length;
  for (const cell of unlocked) {
    if (active >= capacity) break;
    if (state.plots[cell.id]) continue;
    if (state.structures[cell.id] !== 'field') continue;
    const key = pickCrop(cell.id), crop = CROPS[key];
    if (state.profile.coins < crop.seedCost) break;
    state.profile.coins -= crop.seedCost;
    state.plots[cell.id] = { crop: key, plantedAt: now, boostFrom: 0, boostUntil: 0, watered: true };
    planted++; active++; changed = true;
  }
  if (changed) {
    state.npc.lastRun = now;
    state.npc.log = `NPC tự thu ${harvested} lượt, bán và gieo lại ${planted} ô, lời ròng ${earned} xu.`;
  }
  return changed;
}

export const LEVEL_UNLOCKS = [
  { level: 1, icon: '🌱', name: 'Khu ruộng, đường, nhà dân, NPC tự làm việc' },
  { level: 2, icon: '🍠', name: 'Khoai lang, vịt, công viên, mở thêm đất' },
  { level: 3, icon: '🏪', name: 'Cà chua, ngô, dê, nhà kính, chợ, trường học, trạm y tế' },
  { level: 4, icon: '🍓', name: 'Dâu tây, cừu, chung cư mini, bếp chế biến' },
  { level: 5, icon: '🌻', name: 'Hướng dương, bò sữa' },
  { level: 6, icon: '🎃', name: 'Bí đỏ, NPC chăm thêm ô' },
  { level: 7, icon: '☕', name: 'Cà phê và xưởng rang' },
  { level: 10, icon: '🏙️', name: 'Thị trấn nông trại: NPC đông hơn, hạnh phúc tăng nhanh' },
];

export function makeOrders(level = 1) {
  const pool = Object.keys(ITEMS).filter(k => k !== 'phan_huu_co');
  return Array.from({ length: 3 }, (_, i) => {
    const item = pool[(level * 3 + i * 5 + Math.floor(Math.random() * pool.length)) % pool.length];
    const qty = 3 + i * 2 + level;
    return { id: Math.random().toString(36).slice(2), item, qty, reward: Math.round(ITEMS[item].sell * qty * (1.6 + i * .35)), xp: 10 + i * 8 };
  });
}
export const ACHIEVEMENTS = [
  { id: 'harvest10', icon: '🌾', name: 'Thu hoạch 10 lượt', target: 10, reward: 80 },
  { id: 'harvest100', icon: '🚜', name: 'Thu hoạch 100 lượt', target: 100, reward: 500 },
  { id: 'residents10', icon: '🏘️', name: 'Có 10 nông dân', target: 10, reward: 300 },
  { id: 'level5', icon: '⭐', name: 'Đạt cấp 5', target: 5, reward: 250 },
  { id: 'level10', icon: '🏙️', name: 'Đạt cấp 10', target: 10, reward: 1000 },
];

export const FARMER_ROLES = { trong_trot: '🌱 Trồng trọt', chan_nuoi: '🐄 Chăn nuôi', ban_hang: '🏪 Bán hàng', xay_dung: '🏗️ Xây dựng' };
export const LONG_GOALS = [
  { icon: '🌱', name: 'Mảnh đất đầu tiên', desc: 'Quy hoạch đường đi, khu trồng trọt và khu chăn nuôi' },
  { icon: '👨‍🌾', name: 'Đội nông dân', desc: 'Thuê 10 nông dân, mỗi người một nhiệm vụ riêng' },
  { icon: '🏘️', name: 'Làng nông trại', desc: 'Có chợ, trường học, trạm y tế và công viên' },
  { icon: '🌳', name: 'Farm bền vững', desc: 'Giữ sức khỏe đất trên 80% qua nhiều mùa vụ' },
  { icon: '🏙️', name: 'Thị trấn cao nguyên', desc: 'Đạt cấp 10 và 30 nông dân sinh sống, làm việc' },
];

export const STORY_CHAPTERS = [
  { icon: '✉️', name: 'Chương 1: Lá thư của ông', desc: 'Sếp bỏ phố về mảnh đất thừa kế ở cao nguyên. Trồng lứa đầu tiên, quy hoạch đường và khu ruộng.', goal: 'Thu hoạch 10 lượt' },
  { icon: '📖', name: 'Chương 2: Trang nhật ký thất lạc', desc: 'Đất bạc màu dần, nhật ký của ông nhắc giống cây cổ và cách giữ đất lành.', goal: 'Thu hoạch 100 lượt, giữ sức khỏe đất trên 70%' },
  { icon: '🏪', name: 'Chương 3: Chợ làng trở lại', desc: 'Nông sản sạch của farm kéo khách và nông dân quay về, đối thủ thương lái ép giá phải lùi bước.', goal: 'Có 10 nông dân và chợ nông sản' },
  { icon: '🌳', name: 'Chương 4: Trái tim cao nguyên', desc: 'Mảnh đất hồi sinh thành điểm đến, farm bền vững nuôi cả vùng.', goal: 'Đạt cấp 10, 30 nông dân' },
];
export const UPGRADES = {
  tuoi_tu_dong: { icon: '💧', name: 'Hệ thống tưới tự động', cost: 300, desc: 'Nông dân chăm thêm ô, đất khỏe hơn' },
  cong_cu_tot: { icon: '🛠️', name: 'Công cụ tốt', cost: 250, desc: 'Tay nghề nông dân tăng nhanh' },
  nha_kho_lon: { icon: '🏚️', name: 'Nhà kho lớn', cost: 400, desc: 'Chứa và bán hàng tốt hơn' },
  den_duong: { icon: '🏮', name: 'Đèn đường làng', cost: 200, desc: 'Farm sáng đèn, khách ghé nhiều hơn' },
};

export const PETS = { cho: { icon: '🐶', name: 'Chó giữ farm', cost: 150 }, meo: { icon: '🐱', name: 'Mèo bắt chuột', cost: 120 }, chim: { icon: '🦜', name: 'Chim báo mùa', cost: 200 } };
