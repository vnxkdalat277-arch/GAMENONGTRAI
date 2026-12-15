// ---- Real-World Farm Pixel — Core Game Data, Balance, Story & Economy ----

export const CROPS = {
  rau:         { name: 'Rau xanh',    icon: '🥬', growSec: 45,  seedCost: 2,  sell: 6,   xp: 2,  color: 0x58b368, fruit: 0x2e7d32, level: 1, food: true },
  lua:         { name: 'Lúa',         icon: '🌾', growSec: 90,  seedCost: 3,  sell: 11,  xp: 3,  color: 0xd9b84a, fruit: 0xf2d16b, level: 1, food: true },
  khoai:       { name: 'Khoai lang',  icon: '🍠', growSec: 150, seedCost: 4,  sell: 17,  xp: 5,  color: 0x6aa84f, fruit: 0xb565d8, level: 2, food: true },
  ca_rot:      { name: 'Cà rốt',      icon: '🥕', growSec: 180, seedCost: 5,  sell: 21,  xp: 6,  color: 0x5da244, fruit: 0xe67e22, level: 2, food: true },
  ca_chua:     { name: 'Cà chua',     icon: '🍅', growSec: 240, seedCost: 6,  sell: 26,  xp: 7,  color: 0x4e9b47, fruit: 0xe23b2e, level: 3, food: true },
  ngo:         { name: 'Ngô',         icon: '🌽', growSec: 270, seedCost: 6,  sell: 29,  xp: 8,  color: 0x7ab648, fruit: 0xf6c945, level: 3, food: true },
  ot:          { name: 'Ớt đỏ',       icon: '🌶️', growSec: 360, seedCost: 8,  sell: 39,  xp: 11, color: 0x4e9b47, fruit: 0xe74c3c, level: 4, food: false },
  dau:         { name: 'Dâu tây',     icon: '🍓', growSec: 420, seedCost: 9,  sell: 46,  xp: 12, color: 0x3f9142, fruit: 0xe5486c, level: 4, food: true },
  huong_duong: { name: 'Hướng dương', icon: '🌻', growSec: 480, seedCost: 10, sell: 54,  xp: 14, color: 0x5da244, fruit: 0xf1c40f, level: 5, food: false },
  bi_do:       { name: 'Bí đỏ',       icon: '🎃', growSec: 540, seedCost: 12, sell: 64,  xp: 16, color: 0x4e9b47, fruit: 0xe67e22, level: 5, food: true },
  dua_hau:     { name: 'Dưa hấu',     icon: '🍉', growSec: 660, seedCost: 14, sell: 80,  xp: 20, color: 0x3e8f47, fruit: 0x27ae60, level: 6, food: true },
  ca_phe:      { name: 'Cà phê',      icon: '☕', growSec: 840, seedCost: 18, sell: 108, xp: 26, color: 0x2f6b3a, fruit: 0xc0392b, level: 7, food: false },
};

export const PRODUCTS = {
  bot_lua:     { name: 'Bột lúa',     icon: '🌾', from: 'lua',     need: 3, sell: 52,  xp: 10, building: 'may_xay',    level: 2 },
  sot_ca_chua: { name: 'Sốt cà chua', icon: '🥫', from: 'ca_chua', need: 3, sell: 115, xp: 16, building: 'bep',        level: 3 },
  mut_dau:     { name: 'Mứt dâu',     icon: '🍓', from: 'dau',     need: 3, sell: 200, xp: 24, building: 'bep',        level: 4 },
  ca_phe_rang: { name: 'Cà phê rang', icon: '☕', from: 'ca_phe',  need: 2, sell: 310, xp: 38, building: 'xuong_rang', level: 7 },
};

// Nhóm vật nuôi gắn với các khu chuồng/ao mở (không mái nhà) có sức chứa thực tế:
// - coop (2×2 = 16 m²): chứa 6 gia cầm (gà, vịt)
// - pond (2×2 = 16 m²): chứa 12 cá ao
// - chuong_heo (2×2 = 16 m²): chứa 4 heo
// - barn (3×2 = 24 m²): chứa 4 gia súc lớn (bò sữa, dê, cừu)
// - khu_chan_nuoi (2×2 = 16 m²): bãi cỏ thả rông mở rộng +3 chỗ cho gà/vịt/bò/dê/cừu
export const ANIMALS = {
  ga:  { home: 'coop',       name: 'Gà mái', icon: '🐔', cost: 28,  product: 'trung',     productName: 'Trứng gà',  cycleSec: 180, sell: 10, xp: 4,  max: 36, level: 1 },
  vit: { home: 'coop',       name: 'Vịt cỏ', icon: '🦆', cost: 36,  product: 'trung_vit', productName: 'Trứng vịt', cycleSec: 220, sell: 14, xp: 5,  max: 30, level: 2 },
  ca:  { home: 'pond',       name: 'Cá ao',  icon: '🐟', cost: 22,  product: 'ca_tuoi',   productName: 'Cá tươi',   cycleSec: 260, sell: 18, xp: 6,  max: 60, level: 2 },
  de:  { home: 'barn',       name: 'Dê núi', icon: '🐐', cost: 80,  product: 'sua_de',    productName: 'Sữa dê',    cycleSec: 340, sell: 28, xp: 8,  max: 20, level: 3 },
  cuu: { home: 'barn',       name: 'Cừu bông', icon: '🐑', cost: 90, product: 'len',      productName: 'Len cừu',   cycleSec: 420, sell: 36, xp: 10, max: 20, level: 4 },
  heo: { home: 'chuong_heo', name: 'Heo hồng', icon: '🐷', cost: 95, product: 'thit_heo', productName: 'Thịt heo',  cycleSec: 480, sell: 48, xp: 12, max: 20, level: 3 },
  bo:  { home: 'barn',       name: 'Bò sữa', icon: '🐄', cost: 120, product: 'sua',       productName: 'Sữa bò',    cycleSec: 420, sell: 40, xp: 11, max: 20, level: 5 },
};

export const ITEMS = {
  ...Object.fromEntries(Object.entries(CROPS).map(([k, v]) => [k, { name: v.name, icon: v.icon, sell: v.sell, level: v.level }])),
  ...Object.fromEntries(Object.entries(PRODUCTS).map(([k, v]) => [k, { name: v.name, icon: v.icon, sell: v.sell, level: v.level }])),
  trung:     { name: 'Trứng gà',        icon: '🥚', sell: 10, level: 1 },
  trung_vit: { name: 'Trứng vịt',       icon: '🥚', sell: 14, level: 2 },
  ca_tuoi:   { name: 'Cá tươi',         icon: '🐟', sell: 18, level: 2 },
  sua_de:    { name: 'Sữa dê',          icon: '🥛', sell: 28, level: 3 },
  len:       { name: 'Len cừu',         icon: '🧶', sell: 36, level: 4 },
  thit_heo:  { name: 'Thịt heo',        icon: '🥩', sell: 48, level: 3 },
  sua:       { name: 'Sữa bò',          icon: '🥛', sell: 40, level: 5 },
  thuc_an:   { name: 'Thức ăn vật nuôi', icon: '🌾', sell: 5,  level: 1 },
};

// Nhóm danh mục xây dựng để thanh công cụ gọn gàng, dễ tìm.
export const STRUCTURE_CATEGORIES = [
  { id: 'all',            name: 'Tất cả',       icon: '✨' },
  { id: 'nong_nghiep',    name: 'Nông nghiệp',  icon: '🌱' },
  { id: 'chan_nuoi',      name: 'Chuồng mở',    icon: '🐾' },
  { id: 'nha_xuong',      name: 'Nhà & Xưởng',  icon: '🏠' },
  { id: 'lang_canh_quan', name: 'Làng & Cảnh',  icon: '🌸' },
];

// Mỗi ô đất = 2m × 2m (4 m²). Công trình có kích thước thực tế (w × h ô):
// - Chuồng vật nuôi đều KHÔNG CÓ MÁI NHÀ (openAir: true), quây rào thoáng nhìn rõ vật nuôi bên trong.
// - Độ lớn chuồng thực tế: Chuồng gà vịt 2×2 (16 m², 6 con), Chuồng heo 2×2 (16 m², 4 con),
//   Ao cá 2×2 (16 m², 12 con), Bãi chuồng bò/dê/cừu 3×2 (24 m², 4 con).
export const STRUCTURES = {
  // Nông nghiệp
  field:         { name: 'Khu ruộng',      icon: '🌱', cost: 5,   level: 1, xp: 2,  appeal: 1,  zone: 'Nông nghiệp', cat: 'nong_nghiep',    w: 1, h: 1, size: 1, desc: 'Đất ruộng cày luống (2×2m), thu hoạch +1 nông sản' },
  nha_kinh:      { name: 'Nhà kính',       icon: '🪴', cost: 260, level: 3, xp: 30, appeal: 9,  zone: 'Nông nghiệp', cat: 'nong_nghiep',    w: 2, h: 2, size: 4, desc: 'Vòm kính 4×4m, tăng +12% tốc độ lớn cây toàn farm (tối đa +36%)' },

  // Chuồng trại mở — KHÔNG MÁI NHÀ
  coop:          { name: 'Sân rào gà vịt', icon: '🐔', cost: 45,  level: 1, xp: 10, appeal: 4,  zone: 'Chuồng mở',   cat: 'chan_nuoi',      w: 2, h: 2, size: 4, openAir: true, capacity: 6,  desc: 'Chuồng rào thoáng không mái (4×4m), chứa 6 gà hoặc vịt' },
  pond:          { name: 'Ao cá sen',      icon: '🐟', cost: 55,  level: 2, xp: 12, appeal: 8,  zone: 'Chuồng mở',   cat: 'chan_nuoi',      w: 2, h: 2, size: 4, openAir: true, capacity: 12, desc: 'Ao nước trong có cầu gỗ & hoa sen (4×4m), nuôi 12 cá' },
  chuong_heo:    { name: 'Chuồng heo bùn', icon: '🐷', cost: 90,  level: 3, xp: 16, appeal: 3,  zone: 'Chuồng mở',   cat: 'chan_nuoi',      w: 2, h: 2, size: 4, openAir: true, capacity: 4,  desc: 'Sân quây gỗ không mái có vũng bùn (4×4m), chứa 4 heo' },
  barn:          { name: 'Bãi chăn bò cừu',icon: '🐄', cost: 140, level: 3, xp: 24, appeal: 7,  zone: 'Chuồng mở',   cat: 'chan_nuoi',      w: 3, h: 2, size: 6, openAir: true, capacity: 4,  desc: 'Bãi rào rộng không mái có đống rơm (6×4m), chứa 4 bò/dê/cừu' },
  khu_chan_nuoi: { name: 'Bãi cỏ thả rông',icon: '🌿', cost: 65,  level: 2, xp: 10, appeal: 6,  zone: 'Chuồng mở',   cat: 'chan_nuoi',      w: 2, h: 2, size: 4, openAir: true, capacity: 3,  desc: 'Bãi rào cỏ thoáng không mái (4×4m), +3 sức chứa gia cầm/gia súc' },

  // Nhà ở & Xưởng chế biến
  house:         { name: 'Nhà gỗ nông dân',icon: '🏠', cost: 70,  level: 1, xp: 18, appeal: 10, zone: 'Nhà ở',       cat: 'nha_xuong',      w: 2, h: 2, size: 4, residents: 3,  desc: 'Nhà gỗ mái đỏ ấm cúng (4×4m), thêm 3 cư dân' },
  nha_dan:       { name: 'Khu nhà làng',   icon: '🏘️', cost: 180, level: 2, xp: 28, appeal: 13, zone: 'Nhà ở',       cat: 'nha_xuong',      w: 3, h: 2, size: 6, residents: 6,  desc: 'Cụm 2 nhà mái ngọc (6×4m), thêm 6 cư dân' },
  chung_cu:      { name: 'Căn hộ cao nguyên',icon: '🏢',cost: 520,level: 5, xp: 50, appeal: 15, zone: 'Nhà ở',       cat: 'nha_xuong',      w: 3, h: 2, size: 6, residents: 14, desc: 'Nhà tập thể pastel 2 tầng (6×4m), thêm 14 cư dân' },
  warehouse:     { name: 'Kho nông sản',   icon: '🏚️', cost: 75,  level: 1, xp: 14, appeal: 4,  zone: 'Xưởng',       cat: 'nha_xuong',      w: 2, h: 2, size: 4, desc: 'Kho gỗ 4×4m, tăng +5% giá bán nông sản mỗi kho (tối đa +15%)' },
  may_xay:       { name: 'Cối xay gió',    icon: '⚙️', cost: 140, level: 2, xp: 18, appeal: 6,  zone: 'Chế biến',    cat: 'nha_xuong',      w: 2, h: 2, size: 4, desc: 'Tháp cối xay 4×4m, mở chế biến Bột lúa' },
  bep:           { name: 'Bếp nông trại',  icon: '🍳', cost: 240, level: 3, xp: 24, appeal: 6,  zone: 'Chế biến',    cat: 'nha_xuong',      w: 2, h: 2, size: 4, desc: 'Bếp gỗ thơm lừng (4×4m), mở chế biến Sốt cà chua & Mứt dâu' },
  xuong_rang:    { name: 'Xưởng rang cà phê',icon: '☕',cost: 380,level: 5, xp: 34, appeal: 7,  zone: 'Chế biến',    cat: 'nha_xuong',      w: 2, h: 2, size: 4, desc: 'Xưởng gạch 4×4m, mở chế biến Cà phê rang cao cấp' },

  // Làng quê & Cảnh quan
  path:          { name: 'Đường mòn',      icon: '🛤️', cost: 3,   level: 1, xp: 1,  appeal: 1,  zone: 'Giao thông',  cat: 'lang_canh_quan', w: 1, h: 1, size: 1, desc: 'Đường đá sỏi (2×2m), nối các khu để nông dân đi nhanh' },
  fence:         { name: 'Hàng rào gỗ',    icon: '🪵', cost: 4,   level: 1, xp: 1,  appeal: 1,  zone: 'Trang trí',   cat: 'lang_canh_quan', w: 1, h: 1, size: 1, desc: 'Rào gỗ thấp (2×2m) viền lối đi và khu vườn' },
  flower:        { name: 'Luống hoa',      icon: '🌸', cost: 8,   level: 1, xp: 2,  appeal: 4,  zone: 'Cảnh quan',   cat: 'lang_canh_quan', w: 1, h: 1, size: 1, desc: 'Hoa pastel (2×2m) gọi bướm và tăng hạnh phúc làng' },
  tree:          { name: 'Cây ăn quả',     icon: '🌳', cost: 12,  level: 1, xp: 3,  appeal: 5,  zone: 'Cảnh quan',   cat: 'lang_canh_quan', w: 1, h: 1, size: 1, desc: 'Cây bóng mát (2×2m), giữ ẩm & hồi phục sức khỏe đất' },
  cong_vien:     { name: 'Công viên làng', icon: '🎡', cost: 220, level: 2, xp: 26, appeal: 18, zone: 'Cảnh quan',   cat: 'lang_canh_quan', w: 3, h: 2, size: 6, desc: 'Công viên hoa, ghế gỗ & xích đu (6×4m), tăng mạnh hạnh phúc' },
  cho:           { name: 'Chợ nông sản',   icon: '🏪', cost: 320, level: 3, xp: 34, appeal: 12, zone: 'Làng quê',    cat: 'lang_canh_quan', w: 3, h: 2, size: 6, desc: 'Sạp chợ mái sọc (6×4m), tăng +10% giá bán toàn nông trại' },
  truong:        { name: 'Trường làng',    icon: '🏫', cost: 400, level: 4, xp: 40, appeal: 15, zone: 'Làng quê',    cat: 'lang_canh_quan', w: 3, h: 2, size: 6, desc: 'Trường học (6×4m), tăng hạnh phúc & nông dân lên tay nghề nhanh' },
  tram_y_te:     { name: 'Trạm y tế',      icon: '🏥', cost: 350, level: 4, xp: 34, appeal: 13, zone: 'Làng quê',    cat: 'lang_canh_quan', w: 2, h: 2, size: 4, desc: 'Trạm y tế làng (4×4m), giảm 50% phạt khi thiếu lương thực' },
};

export const FARMER_ROLES = {
  trong_trot: { name: 'Trồng trọt', icon: '🌱', desc: '+8 ô NPC chăm & giữ đất khỏe' },
  chan_nuoi:  { name: 'Chăn nuôi',  icon: '🐄', desc: 'Tự cho thú ăn khi kho có thức ăn & +10% sản lượng thú' },
  ban_hang:   { name: 'Bán hàng',   icon: '🏪', desc: '+5% giá bán nông sản (tối đa +25%)' },
  xay_dung:   { name: 'Xây dựng',   icon: '🏗️', desc: 'Giảm 4% chi phí xây (tối đa -20%) & phá dỡ hoàn 45%' },
};

export const UPGRADES = {
  tuoi_tu_dong: { icon: '💧', name: 'Tưới nhỏ giọt tự động', cost: 240, desc: 'Tự tưới mọi ô đất (+20% lớn nhanh) & hồi +10% sức khỏe đất' },
  cong_cu_tot:  { icon: '🛠️', name: 'Nông cụ cao cấp',       cost: 220, desc: 'NPC chăm thêm +40% số ô & thu hoạch nhận +15% XP' },
  nha_kho_lon:  { icon: '🏚️', name: 'Hệ thống bảo quản lạnh',cost: 340, desc: 'Tăng +15% giá bán nông sản & đồ chế biến' },
  den_duong:    { icon: '🏮', name: 'Đèn lồng đường làng',   cost: 180, desc: '+12 điểm thu hút & thắp sáng ấm áp nông trại khi đêm xuống' },
};

export const PETS = {
  cho:  { icon: '🐶', name: 'Cún Vàng',   cost: 130, desc: 'Đi tuần quanh farm · +6 hạnh phúc & bảo vệ đất' },
  meo:  { icon: '🐱', name: 'Mèo Mướp',   cost: 120, desc: 'Bắt chuột giữ chuồng · vật nuôi ra sản phẩm nhanh +12%' },
  chim: { icon: '🦜', name: 'Vẹt Xanh',   cost: 160, desc: 'Báo mùa gieo hạt · cây trồng lớn nhanh thêm +10%' },
};

// ---- Helpers cho công trình đa ô (tương thích hoàn toàn với dữ liệu cũ 1 ô) ----
export const parseCellId = id => {
  const [x, y] = String(id).split('_').map(Number);
  return { x: Number.isFinite(x) ? x : 0, y: Number.isFinite(y) ? y : 0 };
};

// Tính danh sách cellId mà công trình w × h sẽ chiếm khi đặt tại anchorId (căn giữa theo chiều ngang).
export function getStructureFootprint(anchorId, structureType) {
  const def = STRUCTURES[structureType];
  if (!def) return [anchorId];
  const w = def.w || 1, h = def.h || 1;
  const { x: ax, y: ay } = parseCellId(anchorId);
  const dx0 = -Math.floor((w - 1) / 2);
  const dy0 = -Math.floor((h - 1) / 2);
  const ids = [];
  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      ids.push(`${ax + (dx0 + dx) * 2}_${ay + (dy0 + dy) * 2}`);
    }
  }
  return ids;
}

// Gom nhóm các ô thành từng công trình độc lập (không đếm trùng công trình 2×2 / 3×2).
export function listStructureInstances(state) {
  const structures = state?.structures || {};
  const groups = state?.structureGroups || {};
  const byKey = new Map();
  for (const [cellId, type] of Object.entries(structures)) {
    if (!STRUCTURES[type]) continue;
    const gid = groups[cellId] || `single:${cellId}`;
    let inst = byKey.get(gid);
    if (!inst) {
      inst = { id: gid, type, cells: [] };
      byKey.set(gid, inst);
    }
    inst.cells.push(cellId);
  }
  return [...byKey.values()];
}

export function countStructures(state) {
  const counts = {};
  for (const inst of listStructureInstances(state)) {
    counts[inst.type] = (counts[inst.type] || 0) + 1;
  }
  return counts;
}

// Sức chứa vật nuôi thực tế theo đúng loại chuồng mở đã xây.
export function animalHomeGroup(animalKey) {
  const home = ANIMALS[animalKey]?.home;
  if (home === 'coop') return 'coop';
  if (home === 'barn') return 'barn';
  if (home === 'chuong_heo') return 'chuong_heo';
  if (home === 'pond') return 'pond';
  return 'coop';
}

export function getHomeCapacityInfo(state, homeType) {
  const counts = countStructures(state);
  const homeCount = counts[homeType] || 0;
  const perHome = STRUCTURES[homeType]?.capacity || 4;
  const extraPasture = (homeType === 'coop' || homeType === 'barn') ? (counts.khu_chan_nuoi || 0) * (STRUCTURES.khu_chan_nuoi.capacity || 3) : 0;
  const capacity = homeCount * perHome + extraPasture;
  const members = Object.entries(ANIMALS).filter(([, a]) => a.home === homeType);
  const used = members.reduce((s, [k]) => s + (state?.animals?.[k] || 0), 0);
  return { homeType, homeCount, perHome, extraPasture, capacity, used, free: Math.max(0, capacity - used) };
}

// ---- Hệ số cân bằng động (đều có hiệu lực thật trong game) ----
export function getFarmModifiers(state) {
  const counts = countStructures(state);
  const farmers = state?.farmers || [];
  const roleCount = role => farmers.filter(f => f.role === role).length;
  const soil = state?.soilHealth ?? 80;
  const upgrades = state?.upgrades || {};

  const greenhouseBonus = Math.min(0.36, (counts.nha_kinh || 0) * 0.12);
  const petGrowBonus = state?.pet === 'chim' ? 0.10 : 0;
  const soilGrowBonus = soil >= 80 ? 0.10 : soil < 35 ? -0.15 : 0;
  const growthSpeed = Math.max(0.75, 1 + greenhouseBonus + petGrowBonus + soilGrowBonus);

  const warehouseBonus = Math.min(0.15, (counts.warehouse || 0) * 0.05);
  const marketBonus = (counts.cho || 0) > 0 ? 0.10 : 0;
  const coldStorageBonus = upgrades.nha_kho_lon ? 0.15 : 0;
  const sellerBonus = Math.min(0.25, roleCount('ban_hang') * 0.05);
  const styleBonus = state?.farmStyle === 'tang_toc' ? (soil < 35 ? 0.02 : 0.22) : (soil >= 80 ? 0.12 : 0);
  const sellMultiplier = 1 + warehouseBonus + marketBonus + coldStorageBonus + sellerBonus + styleBonus;

  const builderDiscount = Math.min(0.20, roleCount('xay_dung') * 0.04);
  const refundRate = roleCount('xay_dung') > 0 ? 0.45 : 0.35;

  const animalSpeed = 1 + (state?.pet === 'meo' ? 0.12 : 0) + Math.min(0.25, roleCount('chan_nuoi') * 0.08);
  const animalYieldMult = 1 + Math.min(0.5, roleCount('chan_nuoi') * 0.10);
  const xpMultiplier = upgrades.cong_cu_tot ? 1.15 : 1;

  return { growthSpeed, sellMultiplier, builderDiscount, refundRate, animalSpeed, animalYieldMult, xpMultiplier, roleCount };
}

export function effectiveBuildCost(state, structureKey) {
  const base = STRUCTURES[structureKey]?.cost || 0;
  const { builderDiscount } = getFarmModifiers(state);
  return Math.max(1, Math.round(base * (1 - builderDiscount)));
}

// Chỉ số thị trấn nông trại: cư dân, số công trình, điểm thu hút, hạnh phúc.
export function farmStats(state) {
  const instances = listStructureInstances(state);
  const counts = {};
  let appeal = 0, buildings = 0;
  for (const inst of instances) {
    const def = STRUCTURES[inst.type];
    if (!def) continue;
    counts[inst.type] = (counts[inst.type] || 0) + 1;
    appeal += def.appeal;
    if (!['field', 'path', 'fence', 'flower', 'tree'].includes(inst.type)) buildings++;
  }
  const upgrades = state?.upgrades || {};
  if (upgrades.den_duong) appeal += 12;
  const petHappiness = state?.pet === 'cho' ? 6 : 0;
  const housingResidents = 1 + (counts.house || 0) * 3 + (counts.nha_dan || 0) * 6 + (counts.chung_cu || 0) * 14;
  const hiredFarmers = state?.farmers?.length || 1;
  const residents = Math.max(housingResidents, hiredFarmers);
  const planted = Object.keys(state?.plots || {}).length;
  const animals = Object.values(state?.animals || {}).reduce((a, b) => a + (b || 0), 0);
  const shortagePenalty = (state?.foodShortage ? (counts.tram_y_te ? 5 : 10) : 0) + (state?.salaryShortage ? 6 : 0);
  const happiness = Math.max(15, Math.min(100, Math.round(
    50 + appeal * 0.85 + (counts.path || 0) * 1.1 + (counts.tree || 0) * 1.6
    + (counts.flower || 0) * 1.6 - Math.max(0, buildings - (counts.path || 0) * 1.5) * 1.1
    + Math.min(10, planted * 0.35) + petHappiness - shortagePenalty)));
  return {
    counts, appeal, buildings, residents, housingResidents, planted, animals, happiness,
    total: Object.keys(state?.structures || {}).length,
    instanceCount: instances.length,
  };
}

export function defaultState() {
  return {
    profile: { coins: 180, xp: 0, level: 1, timeBankSec: 0 },
    farm: null, // {polygon:[{lat,lng}], center:{lat,lng}, areaM2, cells:[{id,lat,lng}], unlocked:64}
    plots: {}, // cellId -> {crop, plantedAt, boostFrom, boostUntil, watered}
    structures: {}, // cellId -> structureType
    structureGroups: {}, // cellId -> groupId của công trình đa ô
    inventory: {
      rau: 4, lua: 2, ca_chua: 0, dau: 0, ca_phe: 0, khoai: 0, ngo: 2, bi_do: 0,
      ca_rot: 0, ot: 0, dua_hau: 0, huong_duong: 0,
      bot_lua: 0, sot_ca_chua: 0, mut_dau: 0, ca_phe_rang: 0,
      trung: 0, sua: 0, trung_vit: 0, sua_de: 0, len: 0, thit_heo: 0, ca_tuoi: 0,
      thuc_an: 6, phan_huu_co: 3,
    },
    buildings: { may_xay: false, bep: false, xuong_rang: false },
    animals: { ga: 0, bo: 0, vit: 0, de: 0, cuu: 0, heo: 0, ca: 0 },
    animalCells: {},
    animalReadyAt: { ga: 0, bo: 0, vit: 0, de: 0, cuu: 0, heo: 0, ca: 0 },
    fedUntil: {},
    stats: { harvested: 0, helped: 0, ordersDone: 0 },
    npc: { enabled: true, crop: 'auto', mode: 'balanced', lastRun: 0, log: '' },
    orders: [],
    claimed: [],
    claimedStories: [],
    helpedAt: {}, // targetUserId -> timestamp chống spam tưới giúp
    streak: 0,
    lastVisitDay: '',
    farmStyle: 'ben_vung',
    soilHealth: 85,
    farmers: [{ name: 'Nông dân An', age: 26, role: 'trong_trot', skill: 1, founder: true }],
    lastAgeDay: 0,
    diaryPages: 1,
    upgrades: {},
    dailyClaimed: '',
    pet: '',
    lastFoodDay: 0,
    foodShortage: 0,
    salaryShortage: 0,
  };
}

// Vá trạng thái cũ mượt mà, tuyệt đối không làm mất dữ liệu người chơi cũ.
export function ensureState(state) {
  const d = defaultState();
  if (!state || typeof state !== 'object') return d;
  state.profile = { ...d.profile, ...(state.profile || {}) };
  state.plots = state.plots || {};
  state.structures = (state.structures && typeof state.structures === 'object') ? state.structures : {};
  for (const [id, t] of Object.entries(state.structures)) if (!STRUCTURES[t]) delete state.structures[id];
  state.structureGroups = (state.structureGroups && typeof state.structureGroups === 'object') ? state.structureGroups : {};
  for (const id of Object.keys(state.structureGroups)) if (!state.structures[id]) delete state.structureGroups[id];
  state.inventory = { ...d.inventory, ...(state.inventory || {}) };
  state.buildings = { ...d.buildings, ...(state.buildings || {}) };
  // Đồng bộ buildings với các xưởng chế biến đã đặt trên sân
  for (const k of ['may_xay', 'bep', 'xuong_rang']) {
    if (Object.values(state.structures).includes(k)) state.buildings[k] = true;
  }
  state.animals = { ...d.animals, ...(state.animals || {}) };
  state.animalCells = state.animalCells || {};
  state.animalReadyAt = { ...d.animalReadyAt, ...(state.animalReadyAt || {}) };
  state.fedUntil = state.fedUntil || {};
  state.stats = { ...d.stats, ...(state.stats || {}) };
  state.npc = { ...d.npc, ...(state.npc || {}) };
  if (!['balanced', 'stock', 'sell'].includes(state.npc.mode)) state.npc.mode = 'balanced';
  state.orders = Array.isArray(state.orders) ? state.orders : [];
  state.claimed = Array.isArray(state.claimed) ? state.claimed : [];
  state.claimedStories = Array.isArray(state.claimedStories) ? state.claimedStories : [];
  state.helpedAt = (state.helpedAt && typeof state.helpedAt === 'object') ? state.helpedAt : {};
  state.farmStyle = state.farmStyle === 'tang_toc' ? 'tang_toc' : 'ben_vung';
  state.soilHealth = Math.max(0, Math.min(100, Number(state.soilHealth ?? 85)));
  state.diaryPages = state.diaryPages || 1;
  state.upgrades = state.upgrades || {};
  state.lastFoodDay = state.lastFoodDay || 0;
  state.foodShortage = state.foodShortage || 0;
  state.salaryShortage = state.salaryShortage || 0;
  state.farmers = Array.isArray(state.farmers) && state.farmers.length
    ? state.farmers.map((f, i) => ({
        name: f.name || 'Nông dân An',
        age: f.age || 26,
        role: FARMER_ROLES[f.role] ? f.role : 'trong_trot',
        skill: Math.max(1, Math.min(10, f.skill || 1)),
        founder: i === 0 ? true : !!f.founder,
      }))
    : d.farmers;

  if (!state.orders.length) state.orders = makeOrders(state.profile.level);

  // Giữ mở khóa đất cân bằng: tối thiểu 64 ô ban đầu, nhưng không bao giờ khóa lại ô cũ đã dùng.
  if (state.farm?.cells?.length) {
    const totalCells = state.farm.cells.length;
    const cellIdx = new Map(state.farm.cells.map((c, i) => [c.id, i]));
    let maxUsed = -1;
    for (const id of [...Object.keys(state.plots), ...Object.keys(state.structures)]) {
      const idx = cellIdx.get(id);
      if (idx != null && idx > maxUsed) maxUsed = idx;
    }
    const baseUnlock = Math.min(totalCells, Math.max(64, maxUsed + 1));
    const current = Number(state.farm.unlocked) || baseUnlock;
    state.farm.unlocked = Math.min(totalCells, Math.max(baseUnlock, current));
  }

  if (state.npc.crop !== 'auto' && !CROPS[state.npc.crop]) state.npc.crop = 'auto';
  delete state.weather;
  for (const plot of Object.values(state.plots)) if (plot) delete plot.speedFactor;
  return state;
}

// Nhịp ngày game riêng: 1 ngày game = 6 phút (360 giây), sáng đẹp dài, hoàng hôn & đêm ngắn lướt qua.
export const GAME_DAY_SEC = 360;
export function gameClock(now) {
  const phase = (((now % GAME_DAY_SEC) + GAME_DAY_SEC) % GAME_DAY_SEC) / GAME_DAY_SEC;
  let label, icon;
  if (phase < 0.14)      { label = 'Bình minh cao nguyên'; icon: '🌅'; }
  else if (phase < 0.54) { label = 'Ban ngày nắng đẹp';    icon: '☀️'; }
  else if (phase < 0.78) { label = 'Buổi chiều dịu mát';   icon: '🌤️'; }
  else if (phase < 0.90) { label = 'Hoàng hôn vàng';       icon: '🌇'; }
  else                   { label = 'Đêm ngắn sao sáng';    icon: '🌙'; }
  return { phase, label, icon, daySec: GAME_DAY_SEC };
}

export function progress(plot, now, growthSpeed = 1) {
  const crop = CROPS[plot.crop];
  if (!crop) return 1;
  let elapsed = Math.max(0, now - plot.plantedAt) * growthSpeed;
  if (plot.boostUntil && plot.boostUntil > plot.plantedAt) {
    const from = Math.max(plot.plantedAt, plot.boostFrom || plot.plantedAt);
    elapsed += Math.max(0, Math.min(now, plot.boostUntil) - from) * growthSpeed;
  }
  if (plot.watered) elapsed += crop.growSec * 0.2;
  return Math.min(1, elapsed / crop.growSec);
}

export function gainXp(state, xp) {
  const { xpMultiplier } = getFarmModifiers(state);
  state.profile.xp += Math.max(1, Math.round(xp * xpMultiplier));
  state.profile.level = 1 + Math.floor(Math.sqrt(state.profile.xp / 50));
}

// ---- Áp lực lương thực & lương nông dân công bằng (không bóp nghẹt người mới) ----
export function foodNeed(state) {
  const hiredCount = Math.max(0, (state?.farmers?.length || 1) - 1);
  const animals = Object.values(state?.animals || {}).reduce((a, b) => a + (b || 0), 0);
  const farmerFood = hiredCount; // Chủ farm tự lo, mỗi nông dân thuê thêm ăn 1 phần/ngày
  const animalFood = Math.ceil(animals / 2); // 2 vật nuôi cần 1 phần ăn chung/ngày
  return { farmers: farmerFood, animals: animalFood, total: farmerFood + animalFood };
}

export function foodStock(state) {
  return ['thuc_an', 'rau', 'lua', 'khoai', 'ca_rot', 'ca_chua', 'ngo', 'dau', 'bi_do', 'dua_hau']
    .reduce((sum, k) => sum + (state?.inventory?.[k] || 0), 0);
}

export function salaryNeed(state) {
  // Chủ farm đầu tiên (founder) không nhận lương; chỉ nông dân thuê thêm mới tốn lương nhẹ.
  return (state?.farmers || []).reduce((sum, f, i) => (i === 0 || f.founder ? sum : sum + 8 + (f.skill || 1) * 2), 0);
}

// ---- NPC tự vận hành cân bằng (có chừa nông sản vào kho + tự cho thú ăn nếu có nông dân chăn nuôi) ----
export function runNpc(state, now) {
  let changed = false;
  const day = Math.floor(now / 86400);
  if (state.lastFoodDay && day > state.lastFoodDay) {
    const days = Math.min(5, day - state.lastFoodDay);
    const needObj = foodNeed(state);
    let need = needObj.total * days;
    if (need > 0) {
      for (const k of ['thuc_an', 'rau', 'lua', 'khoai', 'ca_rot', 'ngo', 'ca_chua', 'bi_do', 'dua_hau', 'dau']) {
        const take = Math.min(state.inventory[k] || 0, need);
        if (take > 0) { state.inventory[k] -= take; need -= take; changed = true; }
        if (!need) break;
      }
    }
    state.foodShortage = need;
    const salary = salaryNeed(state) * days;
    if (salary > 0) {
      const paid = Math.min(state.profile.coins, salary);
      state.profile.coins -= paid;
      state.salaryShortage = salary - paid;
      changed = true;
    } else state.salaryShortage = 0;

    if (need > 0) {
      const hasClinic = countStructures(state).tram_y_te > 0;
      const loss = Math.min(hasClinic ? 4 : 8, need);
      state.soilHealth = Math.max(15, (state.soilHealth ?? 85) - loss);
    }
    state.lastFoodDay = day;
  } else if (!state.lastFoodDay) {
    state.lastFoodDay = day;
  }

  // Nông dân trưởng thành dần theo ngày game; có Trường làng tăng tốc độ lên tay nghề.
  const gameDay = Math.floor(now / GAME_DAY_SEC);
  const schoolStep = countStructures(state).truong > 0 ? 22 : 30;
  if (state.lastAgeDay && gameDay > state.lastAgeDay) {
    const years = Math.floor((gameDay - state.lastAgeDay) / schoolStep);
    if (years > 0) {
      for (const f of state.farmers || []) {
        f.age = Math.min(75, f.age + years);
        f.skill = Math.min(10, (f.skill || 1) + years);
      }
      state.lastAgeDay = gameDay;
      changed = true;
    }
  } else if (!state.lastAgeDay) {
    state.lastAgeDay = gameDay;
  }

  if (!state?.npc?.enabled || !state.farm) return changed;

  const mods = getFarmModifiers(state);
  const counts = countStructures(state);
  const stats = farmStats(state);
  const cropFarmers = mods.roleCount('trong_trot');
  const animalFarmers = mods.roleCount('chan_nuoi');
  const toolMult = state.upgrades?.cong_cu_tot ? 1.4 : 1;
  const shortageScale = (state.foodShortage > 0 || state.salaryShortage > 0) ? 0.75 : 1;
  const capacity = Math.max(
    10,
    Math.round((stats.residents * (8 + Math.min(12, (state.profile.level - 1) * 1.5)) + cropFarmers * 8) * toolMult * shortageScale)
  );

  const unlocked = state.farm.cells.slice(0, state.farm.unlocked);
  const availableCrops = Object.keys(CROPS).filter(k => (CROPS[k].level || 1) <= state.profile.level);
  const pickCrop = cellId => {
    if (state.npc.crop !== 'auto' && CROPS[state.npc.crop] && (CROPS[state.npc.crop].level || 1) <= state.profile.level) {
      return state.npc.crop;
    }
    // Nếu kho đang thiếu rau/ngô để làm thức ăn & lương thực, ưu tiên luân canh thêm rau & ngô!
    let h = 0;
    for (const ch of cellId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    if ((state.inventory.rau || 0) < 6 && h % 3 === 0) return 'rau';
    if (availableCrops.includes('ngo') && (state.inventory.ngo || 0) < 4 && h % 4 === 0) return 'ngo';
    const ranked = availableCrops
      .filter(k => state.profile.coins >= CROPS[k].seedCost)
      .sort((a, b) => ((CROPS[b].sell * 2 - CROPS[b].seedCost) / CROPS[b].growSec) - ((CROPS[a].sell * 2 - CROPS[a].seedCost) / CROPS[a].growSec));
    return ranked.length ? ranked[h % Math.min(4, ranked.length)] : 'rau';
  };

  let harvested = 0, planted = 0, earned = 0, stocked = 0;
  const npcMode = state.npc.mode || 'balanced';

  for (const cell of unlocked) {
    let plot = state.plots[cell.id];
    let cycles = 0;
    while (plot && progress(plot, now, mods.growthSpeed) >= 1 && cycles < 24) {
      const cropDef = CROPS[plot.crop];
      if (!cropDef) { delete state.plots[cell.id]; plot = null; break; }
      const totalQty = state.structures[cell.id] === 'field' ? 3 : 2;
      let keepQty = 0;
      if (npcMode === 'stock') keepQty = totalQty;
      else if (npcMode === 'balanced') {
        // Luôn chừa 1 sản phẩm vào kho (33–50%) để đủ ăn, chế thức ăn & trả đơn hàng; phần còn lại bán lấy xu!
        keepQty = 1;
      }
      const sellQty = totalQty - keepQty;
      if (keepQty > 0) {
        state.inventory[plot.crop] = (state.inventory[plot.crop] || 0) + keepQty;
        stocked += keepQty;
      }
      if (sellQty > 0) {
        earned += Math.round(cropDef.sell * sellQty * mods.sellMultiplier);
      }
      gainXp(state, cropDef.xp);
      harvested++; cycles++; changed = true;

      if (state.structures[cell.id] !== 'field') { delete state.plots[cell.id]; plot = null; break; }
      const nextCrop = pickCrop(cell.id + cycles);
      const maturedAt = plot.plantedAt + Math.round(cropDef.growSec / mods.growthSpeed);
      if (state.profile.coins + earned < CROPS[nextCrop].seedCost) { delete state.plots[cell.id]; plot = null; break; }
      earned -= CROPS[nextCrop].seedCost;
      plot = { crop: nextCrop, plantedAt: Math.min(maturedAt, now), boostFrom: 0, boostUntil: 0, watered: true };
      state.plots[cell.id] = plot; planted++;
      if (progress(plot, now, mods.growthSpeed) < 1) break;
    }
    if (plot && !plot.watered && (state.upgrades?.tuoi_tu_dong || state.npc.enabled)) {
      plot.watered = true;
      changed = true;
    }
  }
  state.stats.harvested += harvested;

  // Nông dân Chăn nuôi tự cho vật nuôi ăn nếu kho còn thức ăn!
  if (animalFarmers > 0) {
    for (const [k, a] of Object.entries(ANIMALS)) {
      const count = state.animals?.[k] || 0;
      if (count > 0 && now >= (state.fedUntil?.[k] || 0) && (state.inventory.thuc_an || 0) >= count) {
        state.inventory.thuc_an -= count;
        state.fedUntil[k] = now + 3600;
        if (!state.animalReadyAt[k] || state.animalReadyAt[k] < now) state.animalReadyAt[k] = now + Math.round(a.cycleSec / mods.animalSpeed);
        changed = true;
      }
    }
  }

  // Thu sản phẩm vật nuôi đang được cho ăn
  for (const [k, a] of Object.entries(ANIMALS)) {
    const count = state.animals?.[k] || 0;
    const cycle = Math.max(60, Math.round(a.cycleSec / mods.animalSpeed));
    if (count && now < (state.fedUntil?.[k] || 0) && now >= (state.animalReadyAt?.[k] || 0)) {
      const rounds = Math.min(16, 1 + Math.floor((now - state.animalReadyAt[k]) / cycle));
      const qty = Math.max(1, Math.round(count * rounds * mods.animalYieldMult));
      if (npcMode === 'stock') {
        state.inventory[a.product] = (state.inventory[a.product] || 0) + qty;
        stocked += qty;
      } else if (npcMode === 'balanced') {
        const keep = Math.max(1, Math.floor(qty * 0.35));
        state.inventory[a.product] = (state.inventory[a.product] || 0) + keep;
        stocked += keep;
        earned += Math.round(a.sell * (qty - keep) * mods.sellMultiplier);
      } else {
        earned += Math.round(a.sell * qty * mods.sellMultiplier);
      }
      gainXp(state, a.xp * rounds);
      state.animalReadyAt[k] = (state.animalReadyAt[k] || now) + cycle * rounds;
      changed = true;
    }
  }

  // Cập nhật sức khỏe đất theo phong cách canh tác + số cây xanh + nâng cấp tưới
  const treeRegen = Math.min(3, Math.floor((counts.tree || 0) / 3));
  if (harvested > 0) {
    if (state.farmStyle === 'tang_toc') {
      const drain = Math.max(1, Math.ceil(harvested / 6) - treeRegen - (state.pet === 'cho' ? 1 : 0));
      state.soilHealth = Math.max(15, (state.soilHealth ?? 85) - drain);
    } else {
      const heal = 1 + treeRegen + (state.upgrades?.tuoi_tu_dong ? 1 : 0);
      state.soilHealth = Math.min(100, (state.soilHealth ?? 85) + heal);
    }
  }

  state.profile.coins = Math.max(0, state.profile.coins + earned);

  // Gieo vào các ô Khu ruộng trống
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

  if (changed && (harvested || planted || earned || stocked)) {
    state.npc.lastRun = now;
    state.npc.log = `NPC thu ${harvested} lượt, cất kho ${stocked} món, gieo ${planted} ô, lãi ${earned} xu.`;
  }
  return changed;
}

export const LEVEL_UNLOCKS = [
  { level: 1, icon: '🌱', name: 'Rau, lúa, sân gà vịt mở, nhà gỗ, kho & NPC tự làm' },
  { level: 2, icon: '🦆', name: 'Khoai, cà rốt, vịt, ao cá sen, bãi thả rông, cối xay, công viên' },
  { level: 3, icon: '🐄', name: 'Cà chua, ngô, dê, heo bùn, bãi chăn bò cừu, nhà kính, bếp, chợ' },
  { level: 4, icon: '🍓', name: 'Ớt, dâu tây, cừu bông, trường làng, trạm y tế' },
  { level: 5, icon: '🌻', name: 'Hướng dương, bí đỏ, bò sữa, căn hộ, xưởng rang cà phê' },
  { level: 6, icon: '🍉', name: 'Dưa hấu & mở rộng đội nông dân chuyên môn' },
  { level: 7, icon: '☕', name: 'Cà phê cao nguyên & Cà phê rang đặc sản' },
];

// Chỉ tạo đơn hàng từ các vật phẩm phù hợp cấp độ hiện tại của người chơi!
export function makeOrders(level = 1) {
  const pool = Object.entries(ITEMS)
    .filter(([k, v]) => k !== 'phan_huu_co' && k !== 'thuc_an' && (v.level || 1) <= Math.max(1, level))
    .map(([k]) => k);
  const safePool = pool.length ? pool : ['rau', 'lua', 'trung'];
  return Array.from({ length: 3 }, (_, i) => {
    const item = safePool[(level * 3 + i * 5 + Math.floor(Math.random() * safePool.length)) % safePool.length];
    const qty = Math.max(2, 2 + i * 2 + Math.floor(level / 2));
    return {
      id: Math.random().toString(36).slice(2),
      item,
      qty,
      reward: Math.round(ITEMS[item].sell * qty * (1.55 + i * 0.25)),
      xp: 12 + i * 8 + level * 2,
    };
  });
}

export const ACHIEVEMENTS = [
  { id: 'harvest10',   icon: '🌾', name: 'Mùa gặt đầu tiên (10 lượt)',   target: 10,  reward: 80  },
  { id: 'harvest80',   icon: '🚜', name: 'Bội thu cao nguyên (80 lượt)', target: 80,  reward: 350 },
  { id: 'orders5',     icon: '📦', name: 'Thương lái tin cậy (5 đơn)',   target: 5,   reward: 220 },
  { id: 'residents10', icon: '🏘️', name: 'Xóm nhỏ ấm cúng (10 cư dân)',  target: 10,  reward: 280 },
  { id: 'level5',      icon: '⭐', name: 'Chủ trại lành nghề (Cấp 5)',   target: 5,   reward: 300 },
  { id: 'level8',      icon: '🏙️', name: 'Thị trấn cao nguyên (Cấp 8)',  target: 8,   reward: 800 },
];

export function achievementValue(state, id) {
  if (id.startsWith('harvest')) return state?.stats?.harvested || 0;
  if (id.startsWith('orders')) return state?.stats?.ordersDone || 0;
  if (id === 'residents10') return farmStats(state).residents;
  return state?.profile?.level || 1;
}

// ---- Cốt truyện 4 Chương liên kết trực tiếp với hành động trong game ----
export const STORY_CHAPTERS = [
  {
    id: 'ch1',
    icon: '✉️',
    name: 'Chương 1: Lá thư từ mảnh đất cũ',
    letter: '“Cháu ơi, ông để lại cho cháu mảnh vườn nhỏ ở cao nguyên. Đừng vội xây ồn ào — hãy cày vài luống rau, mở lối đi sỏi nhỏ rồi nghe tiếng gà gáy mỗi sớm.”',
    rewardCoins: 120,
    rewardXp: 25,
    rewardText: '+120 xu · +25 XP · +3 phân hữu cơ',
    rewardItems: { phan_huu_co: 3 },
  },
  {
    id: 'ch2',
    icon: '🐾',
    name: 'Chương 2: Sân chuồng đón nắng',
    letter: '“Ông thích những khoảng sân rào gỗ thoáng nắng, để gà vịt mổ thóc và đàn thú tự do hít thở gió trời. Cháu nhớ giữ đất lành trên 75% và giao vài đơn hàng cho khách làng nhé.”',
    rewardCoins: 260,
    rewardXp: 50,
    rewardText: '+260 xu · +50 XP · +6 thức ăn thú',
    rewardItems: { thuc_an: 6 },
  },
  {
    id: 'ch3',
    icon: '🏪',
    name: 'Chương 3: Nhịp chợ quê trở lại',
    letter: '“Khi nông sản sạch của cháu thơm khắp đồi, bà con sẽ về dựng nhà, cùng nhau mở chợ nông sản và xây cối xay, bếp nấu. Làng mình sẽ vui trở lại!”',
    rewardCoins: 500,
    rewardXp: 90,
    rewardText: '+500 xu · +90 XP · +4 phân hữu cơ',
    rewardItems: { phan_huu_co: 4 },
  },
  {
    id: 'ch4',
    icon: '🌳',
    name: 'Chương 4: Trái tim cao nguyên',
    letter: '“Từ một mảnh vườn thật trên bản đồ, cháu đã dựng nên thị trấn nông nghiệp xanh mát, nơi con người, cây trái và vật nuôi sống hòa thuận bên nhau.”',
    rewardCoins: 1200,
    rewardXp: 160,
    rewardText: '+1.200 xu · +160 XP · Danh hiệu Thị trấn Cao Nguyên',
    rewardItems: { phan_huu_co: 8, thuc_an: 10 },
  },
];

export function evaluateStory(state) {
  const counts = countStructures(state);
  const stats = farmStats(state);
  const claimed = new Set(state?.claimedStories || []);
  const totalPens = (counts.coop || 0) + (counts.pond || 0) + (counts.chuong_heo || 0) + (counts.barn || 0) + (counts.khu_chan_nuoi || 0);
  const workshops = (counts.may_xay || 0) + (counts.bep || 0) + (counts.xuong_rang || 0);

  const specs = [
    [
      { label: 'Quy hoạch ít nhất 4 ô Khu ruộng', cur: counts.field || 0, target: 4 },
      { label: 'Đặt ít nhất 2 ô Đường mòn', cur: counts.path || 0, target: 2 },
      { label: 'Thu hoạch 10 lượt nông sản', cur: state?.stats?.harvested || 0, target: 10 },
    ],
    [
      { label: 'Xây ít nhất 1 chuồng mở hoặc ao cá', cur: totalPens, target: 1 },
      { label: 'Nuôi ít nhất 2 vật nuôi', cur: stats.animals, target: 2 },
      { label: 'Hoàn thành 2 đơn hàng thương lái', cur: state?.stats?.ordersDone || 0, target: 2 },
      { label: 'Giữ sức khỏe đất từ 75% trở lên', cur: Math.round(state?.soilHealth ?? 85), target: 75 },
    ],
    [
      { label: 'Có ít nhất 8 cư dân trong làng', cur: stats.residents, target: 8 },
      { label: 'Xây Chợ nông sản', cur: counts.cho || 0, target: 1 },
      { label: 'Xây ít nhất 1 xưởng chế biến', cur: workshops, target: 1 },
      { label: 'Thu hoạch 60 lượt nông sản', cur: state?.stats?.harvested || 0, target: 60 },
    ],
    [
      { label: 'Đạt cấp độ 7', cur: state?.profile?.level || 1, target: 7 },
      { label: 'Có ít nhất 18 cư dân', cur: stats.residents, target: 18 },
      { label: 'Hạnh phúc làng đạt từ 75%', cur: stats.happiness, target: 75 },
      { label: 'Sức khỏe đất đạt từ 80%', cur: Math.round(state?.soilHealth ?? 85), target: 80 },
    ],
  ];

  return STORY_CHAPTERS.map((ch, idx) => {
    const tasks = specs[idx].map(t => ({ ...t, done: t.cur >= t.target }));
    const ready = tasks.every(t => t.done);
    const done = claimed.has(ch.id);
    const unlocked = idx === 0 || claimed.has(STORY_CHAPTERS[idx - 1].id);
    return { ...ch, tasks, ready, done, unlocked };
  });
}

export const LONG_GOALS = [
  { icon: '🌱', name: 'Mảnh đất đầu tiên', desc: 'Quy hoạch đường đi, khu trồng trọt và sân rào vật nuôi mở' },
  { icon: '👨‍🌾', name: 'Đội nông dân', desc: 'Thuê và phân vai nông dân trồng trọt, chăn nuôi, bán hàng, xây dựng' },
  { icon: '🏘️', name: 'Làng nông trại', desc: 'Có chợ nông sản, công viên, trường làng và trạm y tế' },
  { icon: '🌳', name: 'Farm bền vững', desc: 'Giữ sức khỏe đất trên 80% qua nhiều mùa vụ' },
  { icon: '🏙️', name: 'Thị trấn cao nguyên', desc: 'Hoàn thành cả 4 chương nhật ký của ông' },
];
