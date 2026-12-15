import { NextResponse } from 'next/server';
import { readSession, getUserById, loadState, saveState, nowSec, uid, addListing, buyListing, waterNeighbor } from '../../../lib/db';
import { CROPS, PRODUCTS, ITEMS, ANIMALS, STRUCTURES, defaultState, ensureState, progress, gainXp, runNpc, makeOrders, ACHIEVEMENTS, farmStats, UPGRADES, PETS } from '../../../lib/game';


const cellXY = id => { const [x,y]=String(id).split('_').map(Number); return {x:x||0,y:y||0}; };
function nearestEmpty(state, anchorId, count, ignore=new Set()) {
  const unlocked = state.farm.cells.slice(0, state.farm.unlocked);
  const anchor = unlocked.find(c=>c.id===anchorId); if(!anchor) return [];
  const a=cellXY(anchorId);
  return unlocked.filter(c=>!ignore.has(c.id) && !state.structures[c.id] && !state.animalCells?.[c.id])
    .sort((u,v)=>{const U=cellXY(u.id),V=cellXY(v.id);return ((U.x-a.x)**2+(U.y-a.y)**2)-((V.x-a.x)**2+(V.y-a.y)**2);})
    .slice(0,count).map(c=>c.id);
}
function placeGroup(state, structure, anchorId) {
  // Pixel: một công trình gọn đúng 1 ô đã chọn, không xây lấn ra ngoài.
  if (state.structures[anchorId] || state.animalCells?.[anchorId]) return null;
  if (!state.farm.cells.slice(0, state.farm.unlocked).some(c => c.id === anchorId)) return null;
  delete state.plots[anchorId];
  state.structures[anchorId] = structure;
  state.structureGroups[anchorId] = uid();
  return [anchorId];
}

const err = (m, s = 400) => NextResponse.json({ error: m }, { status: s });

export async function POST(req) {
  const userId = readSession(req);
  if (!userId) return err('Sếp đăng nhập trước giúp em ạ.', 401);
  const user = await getUserById(userId);
  const body = await req.json().catch(() => ({}));
  const state = ensureState((await loadState(userId)) || defaultState());
  const now = nowSec();
  const { type } = body;
  runNpc(state, now);

  if (type === 'setFarm') {
    const { polygon, center, areaM2, cells } = body;
    if (!Array.isArray(polygon) || polygon.length < 3 || !Array.isArray(cells) || !cells.length) return err('Vườn chưa hợp lệ ạ.');
    state.farm = { polygon: polygon.slice(0, 100), center, areaM2: Math.round(areaM2), cells: cells.slice(0, 5000), unlocked: cells.length };
    state.plots = {};
    state.structures = {};
  } else if (type === 'clearFarm') {
    state.farm = null;
    state.plots = {};
    state.structures = {};
  } else if (type === 'buyAnimal') {
    const a = ANIMALS[body.animal];
    if (!a) return err('Vật nuôi chưa hợp lệ ạ.');
    if (state.profile.level < (a.level || 1)) return err(`${a.name} mở khóa ở cấp ${a.level} ạ Sếp.`);
    const homeCount = Object.values(state.structures).filter(v => v === a.home).length;
    const perHome = a.home === 'pond' ? 10 : 1;
    state.boughtAnimals = state.boughtAnimals || {};
    if (state.boughtAnimalsVersion !== 2) { state.boughtAnimals = {}; state.boughtAnimalsVersion = 2; }
    if (state.boughtAnimals[body.animal] === undefined) state.boughtAnimals[body.animal] = 0;
    if (state.boughtAnimals[body.animal] >= homeCount * perHome) return err(`Cần xây thêm ${STRUCTURES[a.home]?.name || 'chuồng'} ạ, mỗi công trình chứa ${perHome} con ${a.name.toLowerCase()}.`);
    if ((state.animals[body.animal] || 0) >= a.max) return err(`Chuồng ${a.name.toLowerCase()} đã đầy ạ.`);
    if (state.profile.coins < a.cost) return err(`Cần ${a.cost} xu để mua ${a.name.toLowerCase()} ạ.`);
    const freeCell = state.farm?.cells.slice(0, state.farm.unlocked).find(c => !state.structures[c.id] && !state.plots[c.id] && !state.animalCells[c.id]);
    if (state.farm && !freeCell) return err('Hết ô trống cho vật nuôi ạ, mỗi con cần một ô ạ.');
    state.profile.coins -= a.cost;
    if (freeCell) state.animalCells[freeCell.id] = body.animal;
    state.animals[body.animal] = (state.animals[body.animal] || 0) + 1;
    state.boughtAnimals[body.animal] = (state.boughtAnimals[body.animal] || 0) + 1;
    if (!state.animalReadyAt[body.animal]) state.animalReadyAt[body.animal] = now + a.cycleSec;
    gainXp(state, 4);
  } else if (type === 'collectAnimal') {
    const a = ANIMALS[body.animal];
    const count = state.animals[body.animal] || 0;
    if (!a || !count) return err('Chưa có vật nuôi này ạ.');
    if (now >= (state.fedUntil?.[body.animal] || 0)) return err(`${a.name} chưa được cho ăn nên chưa cho kết quả ạ.`);
    if (now < (state.animalReadyAt[body.animal] || 0)) return err(`${a.productName} chưa sẵn sàng ạ.`);
    state.inventory[a.product] = (state.inventory[a.product] || 0) + count;
    state.animalReadyAt[body.animal] = now + a.cycleSec;
    gainXp(state, a.xp);
  } else if (type === 'plant') {
    const crop = CROPS[body.crop];
    const ids = (body.cellIds || []).slice(0, 100);
    if (!crop || !state.farm) return err('Chưa chọn cây hoặc chưa có vườn ạ.');
    if (state.profile.level < (crop.level || 1)) return err(`${crop.name} mở khóa ở cấp ${crop.level} ạ Sếp.`);
    const unlockedIds = new Set(state.farm.cells.slice(0, state.farm.unlocked).map(c => c.id));
    const valid = ids.filter(id => unlockedIds.has(id) && !state.plots[id] && (!state.structures[id] || state.structures[id] === 'field'));
    const cost = valid.length * crop.seedCost;
    if (!valid.length) return err('Ô này chưa mở khóa, đã có cây hoặc đang có công trình ạ.');
    if (state.profile.coins < cost) return err('Chưa đủ xu mua hạt giống ạ.');
    state.profile.coins -= cost;
    for (const id of valid) state.plots[id] = { crop: body.crop, plantedAt: now, boostFrom: 0, boostUntil: 0, watered: false };
  } else if (type === 'care') {
    const plot = state.plots[body.cellId];
    if (!plot) return err('Ô này chưa có cây ạ.');
    if (body.kind === 'water') plot.watered = true;
    if (body.kind === 'fertilize') {
      if ((state.inventory.phan_huu_co || 0) < 1) return err('Hết phân hữu cơ rồi ạ.');
      state.inventory.phan_huu_co--; plot.boostFrom = now; plot.boostUntil = now + 300;
    }
    gainXp(state, 1);
  } else if (type === 'harvest') {
    const ids = (body.cellIds || []).slice(0, 100);
    let done = 0;
    for (const id of ids) {
      const plot = state.plots[id];
      if (!plot || progress(plot, now) < 1) continue;
      state.inventory[plot.crop] = (state.inventory[plot.crop] || 0) + (state.structures[id] === 'field' ? 3 : 2);
      gainXp(state, CROPS[plot.crop].xp);
      delete state.plots[id]; done++;
    }
    if (!done) return err('Cây chưa chín ạ.');
    state.stats.harvested += done;
    state.inventory.phan_huu_co = (state.inventory.phan_huu_co || 0) + (done >= 5 ? 1 : 0);
  } else if (type === 'sell') {
    const item = ITEMS[body.item];
    const have = state.inventory[body.item] || 0;
    const qty = body.qty === 'all' ? have : Math.max(1, Math.min(9999, Number(body.qty) || 1));
    if (!item || have < qty || qty < 1) return err('Kho chưa đủ món này ạ.');
    state.inventory[body.item] -= qty;
    state.profile.coins += item.sell * qty;
  } else if (type === 'sellAll') {
    let total = 0;
    for (const [key, item] of Object.entries(ITEMS)) {
      const qty = state.inventory[key] || 0;
      if (qty > 0) { total += item.sell * qty; state.inventory[key] = 0; }
    }
    if (!total) return err('Kho chưa có vật phẩm nào để bán ạ.');
    state.profile.coins += total;
  } else if (type === 'placeStructure') {
    const def = STRUCTURES[body.structure];
    if (!def || !state.farm) return err('Công trình chưa hợp lệ hoặc chưa có vườn ạ.');
    if (state.profile.level < def.level) return err(`${def.name} cần cấp ${def.level} ạ Sếp.`);
    if (state.profile.coins < def.cost) return err(`Cần ${def.cost} xu để xây ${def.name.toLowerCase()} ạ.`);
    if (!placeGroup(state, body.structure, body.cellId)) return err(`Chưa đủ ${def.size || 1} ô trống gần đó cho ${def.name.toLowerCase()} ạ.`);
    state.profile.coins -= def.cost;
    if (body.structure in state.buildings) state.buildings[body.structure] = true;
    gainXp(state, def.xp);
  } else if (type === 'moveStructure') {
    const cur = state.structures[body.cellId];
    if (!cur || !state.farm) return err('Ô này chưa có công trình để di chuyển ạ.');
    const gid = state.structureGroups[body.cellId];
    const own = gid ? Object.keys(state.structureGroups).filter(id => state.structureGroups[id] === gid) : [body.cellId];
    const size = STRUCTURES[cur].size || own.length;
    for (const id of own) { delete state.structures[id]; delete state.structureGroups[id]; }
    const dest = nearestEmpty(state, body.toCellId, size);
    if (dest.length < size) {
      const rgid = uid();
      for (const id of own) { state.structures[id] = cur; state.structureGroups[id] = rgid; }
      return err('Chưa đủ ô trống ở nơi mới để di chuyển ạ.');
    }
    const ngid = uid();
    for (const id of dest) { delete state.plots[id]; state.structures[id] = cur; state.structureGroups[id] = ngid; }
  } else if (type === 'placeStructures') {
    const def = STRUCTURES[body.structure];
    if (!def || !state.farm) return err('Công trình chưa hợp lệ hoặc chưa có vườn ạ.');
    if (state.profile.level < def.level) return err(`${def.name} cần cấp ${def.level} ạ Sếp.`);
    // Chỉ xây trong đúng phần ô người chơi đã chọn: ô đã chọn chia thành từng
    // công trình theo kích thước, không xây tràn ra ngoài vùng chọn.
    const size = def.size || 1;
    const unlockedIds = new Set(state.farm.cells.slice(0, state.farm.unlocked).map(c => c.id));
    let remaining = [...new Set(body.cellIds || [])].slice(0, 200)
      .filter(id => unlockedIds.has(id) && !state.structures[id] && !state.animalCells?.[id]);
    let built = 0;
    while (remaining.length >= size && state.profile.coins >= def.cost) {
      const anchor = remaining[0];
      const a = cellXY(anchor);
      const group = [...remaining]
        .sort((u, v) => { const U = cellXY(u), V = cellXY(v); return ((U.x-a.x)**2+(U.y-a.y)**2) - ((V.x-a.x)**2+(V.y-a.y)**2); })
        .slice(0, size);
      const gid = uid();
      for (const id of group) { delete state.plots[id]; state.structures[id] = body.structure; state.structureGroups[id] = gid; }
      remaining = remaining.filter(id => !group.includes(id));
      state.profile.coins -= def.cost; built++;
    }
    if (!built) return err(state.profile.coins < def.cost
      ? `Cần ${def.cost} xu để xây ${def.name.toLowerCase()} ạ.`
      : `Chưa đủ ô trống trong phần đã chọn, mỗi ${def.name.toLowerCase()} cần ${size} ô ạ.`);
    if (body.structure in state.buildings) state.buildings[body.structure] = true;
    gainXp(state, def.xp * built);
  } else if (type === 'removeStructures') {
    const seedIds = [...new Set(body.cellIds || [])].slice(0, 200).filter(id => state.structures[id] && !state.plots[id]);
    const gids = new Set(seedIds.map(id=>state.structureGroups[id]).filter(Boolean));
    const ids = [...new Set([...seedIds, ...Object.keys(state.structureGroups).filter(id=>gids.has(state.structureGroups[id]))])].filter(id=>state.structures[id] && !state.plots[id]);
    if (!ids.length) return err('Chưa có công trình hợp lệ để phá dỡ ạ.');
    for (const id of ids) {
      const cur = state.structures[id]; delete state.structures[id]; delete state.structureGroups[id];
      state.profile.coins += Math.floor((STRUCTURES[cur]?.cost || 0) * 0.3);
      if (cur in state.buildings && !Object.values(state.structures).includes(cur)) state.buildings[cur] = false;
    }
  } else if (type === 'setNpc') {
    state.npc.enabled = !!body.enabled;
    if (body.crop === 'auto' || CROPS[body.crop]) state.npc.crop = body.crop;
    if (state.npc.enabled) runNpc(state, now);
  } else if (type === 'removeStructure') {
    const cur = state.structures[body.cellId];
    if (!cur) return err('Ô này chưa có công trình để phá dỡ ạ.');
    if (state.plots[body.cellId]) return err('Ô khu ruộng đang có cây ạ. Thu hoạch xong rồi phá dỡ nhé ạ.');
    // Phá dỡ nguyên công trình: chạm một ô của nhà nhiều ô là gỡ cả nhóm ô,
    // hoàn 30% một lần theo giá công trình, không để lại ô mồ côi.
    const gid = state.structureGroups?.[body.cellId];
    const own = gid ? Object.keys(state.structureGroups).filter(id => state.structureGroups[id] === gid) : [body.cellId];
    if (own.some(id => state.plots[id])) return err('Công trình đang có cây ạ. Thu hoạch xong rồi phá dỡ nhé ạ.');
    for (const id of own) { delete state.structures[id]; if (state.structureGroups) delete state.structureGroups[id]; }
    state.profile.coins += Math.floor((STRUCTURES[cur]?.cost || 0) * 0.3); // hoàn 30% vật liệu
    if (cur in state.buildings && !Object.values(state.structures).includes(cur)) state.buildings[cur] = false;
  } else if (type === 'unlock') {
    if (!state.farm) return err('Chưa có vườn ạ.');
    const add = 10, cost = 50 + state.farm.unlocked * 2;
    if (state.farm.unlocked >= state.farm.cells.length) return err('Vườn đã mở hết rồi ạ.');
    if (state.profile.level < 2) return err('Sếp lên cấp 2 để mở thêm đất nhé ạ.');
    if (state.profile.coins < cost) return err(`Cần ${cost} xu để mở thêm ${add} ô ạ.`);
    state.profile.coins -= cost;
    state.farm.unlocked = Math.min(state.farm.cells.length, state.farm.unlocked + add);
    gainXp(state, 5);
  } else if (type === 'build') {
    const costs = { may_xay: 150, bep: 250, xuong_rang: 400 };
    if (!(body.building in costs) || state.buildings[body.building]) return err('Công trình chưa hợp lệ ạ.');
    if (state.profile.coins < costs[body.building]) return err(`Cần ${costs[body.building]} xu ạ.`);
    state.profile.coins -= costs[body.building];
    state.buildings[body.building] = true;
    gainXp(state, 15);
  } else if (type === 'process') {
    const product = PRODUCTS[body.product];
    const needBuilding = { bot_lua: 'may_xay', sot_ca_chua: 'bep', mut_dau: 'bep', ca_phe_rang: 'xuong_rang' }[body.product];
    if (!product || !state.buildings[needBuilding]) return err('Chưa có công trình chế biến món này ạ.');
    if ((state.inventory[product.from] || 0) < product.need) return err('Chưa đủ nguyên liệu ạ.');
    state.inventory[product.from] -= product.need;
    state.inventory[body.product] = (state.inventory[body.product] || 0) + 1;
    gainXp(state, product.xp);
  } else if (type === 'listMarket') {
    const item = ITEMS[body.item];
    const qty = Math.max(1, Math.min(999, Number(body.qty) || 1));
    const price = Math.max(1, Math.min(item ? item.sell * 3 : 9999, Number(body.price) || 0));
    if (!item || (state.inventory[body.item] || 0) < qty || !price) return err('Chưa đủ hàng hoặc giá chưa hợp lệ ạ.');
    state.inventory[body.item] -= qty;
    await saveState(userId, state);
    await addListing({ id: uid(), seller_id: userId, seller_name: user.username, item_id: body.item, quantity: qty, price, seller_lat: state.farm?.center?.lat ?? null, seller_lng: state.farm?.center?.lng ?? null, created_at: now });
    return NextResponse.json({ ok: true, state, serverNow: now });
  } else if (type === 'buyMarket') {
    const listing = await buyListing(body.listingId, userId);
    if (!listing) return err('Món này vừa có người mua rồi ạ.', 409);
    const total = Number(listing.price) * Number(listing.quantity);
    if (state.profile.coins < total) return err('Chưa đủ xu ạ.');
    state.profile.coins -= total;
    state.inventory[listing.item_id] = (state.inventory[listing.item_id] || 0) + Number(listing.quantity);
  } else if (type === 'helpNeighbor') {
    if (!(await waterNeighbor(body.targetId))) return err('Chưa tìm thấy vườn hàng xóm ạ.');
    state.stats.helped++; gainXp(state, 3);
  } else if (type === 'fulfillOrder') {
    const order = state.orders.find(o => o.id === body.orderId);
    if (!order) return err('Đơn này không còn ạ.');
    if ((state.inventory[order.item] || 0) < order.qty) return err('Kho chưa đủ hàng cho đơn này ạ.');
    state.inventory[order.item] -= order.qty;
    state.profile.coins += order.reward; gainXp(state, order.xp);
    state.orders = state.orders.filter(o => o.id !== order.id);
    state.orders.push(...makeOrders(state.profile.level).slice(0, 1));
  } else if (type === 'refreshOrders') {
    state.orders = makeOrders(state.profile.level);
  } else if (type === 'claimAchievement') {
    const a = ACHIEVEMENTS.find(x => x.id === body.id);
    if (!a || state.claimed.includes(a.id)) return err('Thành tựu này chưa nhận được ạ.');
    const value = a.id.startsWith('harvest') ? state.stats.harvested : a.id === 'residents10' ? farmStats(state).residents : state.profile.level;
    if (value < a.target) return err('Chưa đạt thành tựu này ạ.');
    state.claimed.push(a.id); state.profile.coins += a.reward; gainXp(state, 15);
  } else if (type === 'hireFarmer') {
    if (state.profile.coins < 50) return err('Cần 50 xu để thuê nông dân ạ.');
    state.profile.coins -= 50;
    const names = ['Bình','Chi','Dũng','Hà','Khôi','Lan','Minh','Ngọc','Phúc','Quân','Thảo','Tuấn'];
    state.farmers.push({ name: 'Nông dân ' + names[state.farmers.length % names.length], age: 20 + Math.floor(Math.random()*15), role: body.role || 'trong_trot', skill: 1 });
  } else if (type === 'setFarmerRole') {
    if (state.farmers[body.index]) state.farmers[body.index].role = body.role;
  } else if (type === 'setFarmStyle') {
    state.farmStyle = body.style === 'tang_toc' ? 'tang_toc' : 'ben_vung';
  } else if (type === 'buyUpgrade') {
    const u = UPGRADES[body.upgrade];
    if (!u || state.upgrades[body.upgrade]) return err('Nâng cấp này chưa mua được ạ.');
    if (state.profile.coins < u.cost) return err(`Cần ${u.cost} xu ạ.`);
    state.profile.coins -= u.cost; state.upgrades[body.upgrade] = true; gainXp(state, 20);
    if (body.upgrade === 'tuoi_tu_dong') state.soilHealth = Math.min(100, state.soilHealth + 10);
  } else if (type === 'dailyReward') {
    const today = new Date(now * 1000).toISOString().slice(0, 10);
    if (state.dailyClaimed === today) return err('Hôm nay Sếp nhận quà rồi ạ.');
    state.dailyClaimed = today; state.profile.coins += 100; gainXp(state, 10);
  } else if (type === 'luckySpin') {
    if (state.profile.coins < 20) return err('Cần 20 xu quay may mắn ạ.');
    state.profile.coins -= 20;
    const prize = [0, 10, 30, 50, 100, 200][Math.floor(Math.random() * 6)];
    state.profile.coins += prize; gainXp(state, 2);
    await saveState(userId, state);
    return NextResponse.json({ ok: true, state, serverNow: now, prize });
  } else if (type === 'buyPet') {
    const pet = PETS[body.pet];
    if (!pet || state.profile.coins < pet.cost) return err('Chưa đủ xu mua thú cưng ạ.');
    state.profile.coins -= pet.cost; state.pet = body.pet; gainXp(state, 10);
  } else if (type === 'craftFeed') {
    if ((state.inventory.rau || 0) < 1 || (state.inventory.ngo || 0) < 1) return err('Chế thức ăn cần 1 rau xanh và 1 ngô ạ.');
    state.inventory.rau--; state.inventory.ngo--;
    state.inventory.thuc_an = (state.inventory.thuc_an || 0) + 3; gainXp(state, 3);
  } else if (type === 'feedAnimal') {
    const a = ANIMALS[body.animal]; const count = state.animals[body.animal] || 0;
    if (!a || !count) return err('Chưa có vật nuôi này ạ.');
    if ((state.inventory.thuc_an || 0) < count) return err(`Cần ${count} thức ăn cho đàn ${a.name.toLowerCase()} ạ.`);
    state.inventory.thuc_an -= count;
    state.fedUntil[body.animal] = now + 3600;
    if (!state.animalReadyAt[body.animal] || state.animalReadyAt[body.animal] < now) state.animalReadyAt[body.animal] = now + a.cycleSec;
  } else return err('Thao tác chưa hợp lệ ạ.');

  state.diaryPages = Math.max(state.diaryPages || 1, Math.min(12, 1 + Math.floor(state.stats.harvested / 25)));
  await saveState(userId, state);
  return NextResponse.json({ ok: true, state, serverNow: now });
}
