import { NextResponse } from 'next/server';
import { readSession, getUserById, loadState, saveState, nowSec, uid, addListing, getOpenListing, buyListing, waterNeighbor } from '../../../lib/db';
import {
  CROPS, PRODUCTS, ITEMS, ANIMALS, STRUCTURES, FARMER_ROLES, UPGRADES, PETS, ACHIEVEMENTS,
  defaultState, ensureState, progress, gainXp, runNpc, makeOrders, farmStats,
  getStructureFootprint, getHomeCapacityInfo, getFarmModifiers, effectiveBuildCost,
  achievementValue, evaluateStory,
} from '../../../lib/game';

const err = (m, s = 400) => NextResponse.json({ error: m }, { status: s });

function getUnlockedSet(state) {
  return new Set((state.farm?.cells || []).slice(0, state.farm?.unlocked || 0).map(c => c.id));
}

function tryPlaceFootprint(state, structureType, anchorId, ignoreCells = new Set()) {
  const unlockedIds = getUnlockedSet(state);
  const footprint = getStructureFootprint(anchorId, structureType);
  for (const id of footprint) {
    if (!unlockedIds.has(id)) return null;
    if (!ignoreCells.has(id) && state.structures[id]) return null;
    if (structureType !== 'field' && state.plots[id]) return null;
  }
  const gid = uid();
  for (const id of footprint) {
    if (structureType !== 'field') delete state.plots[id];
    state.structures[id] = structureType;
    state.structureGroups[id] = gid;
  }
  return footprint;
}

function getGroupCells(state, cellId) {
  const gid = state.structureGroups?.[cellId];
  if (!gid) return [cellId];
  const members = Object.keys(state.structureGroups).filter(id => state.structureGroups[id] === gid);
  return members.length ? members : [cellId];
}

export async function POST(req) {
  const userId = readSession(req);
  if (!userId) return err('Bạn đăng nhập trước nhé.', 401);
  const user = await getUserById(userId);
  const body = await req.json().catch(() => ({}));
  const state = ensureState((await loadState(userId)) || defaultState());
  const now = nowSec();
  const { type } = body;

  runNpc(state, now);
  const mods = getFarmModifiers(state);

  if (type === 'setFarm') {
    const { polygon, center, areaM2, cells } = body;
    if (!Array.isArray(polygon) || polygon.length < 3 || !Array.isArray(cells) || !cells.length) {
      return err('Vườn chưa hợp lệ, hãy chọn lại điểm trên bản đồ.');
    }
    const cleanCells = cells.slice(0, 5000);
    state.farm = {
      polygon: polygon.slice(0, 100),
      center,
      areaM2: Math.round(areaM2),
      cells: cleanCells,
      unlocked: Math.min(cleanCells.length, 64),
    };
    state.plots = {};
    state.structures = {};
    state.structureGroups = {};
    state.animalCells = {};
  } else if (type === 'clearFarm') {
    state.farm = null;
    state.plots = {};
    state.structures = {};
    state.structureGroups = {};
    state.animalCells = {};
  } else if (type === 'buyAnimal') {
    const a = ANIMALS[body.animal];
    if (!a) return err('Vật nuôi chưa hợp lệ.');
    if (state.profile.level < (a.level || 1)) return err(`${a.name} mở khóa ở cấp ${a.level}.`);
    const cap = getHomeCapacityInfo(state, a.home);
    if (cap.free < 1) {
      const homeName = STRUCTURES[a.home]?.name || 'chuồng mở';
      return err(`Hết chỗ trong ${homeName} (${cap.used}/${cap.capacity} con). Hãy xây thêm ${homeName} hoặc Bãi cỏ thả rông.`);
    }
    if ((state.animals[body.animal] || 0) >= a.max) return err(`Đàn ${a.name.toLowerCase()} đã đạt tối đa ${a.max} con.`);
    if (state.profile.coins < a.cost) return err(`Cần ${a.cost} xu để mua ${a.name.toLowerCase()}.`);
    state.profile.coins -= a.cost;
    state.animals[body.animal] = (state.animals[body.animal] || 0) + 1;
    // Tặng bữa ăn làm quen 20 phút cho đàn mới về chuồng để trải nghiệm mượt ngay từ lần đầu.
    if (!state.fedUntil[body.animal] || state.fedUntil[body.animal] < now) {
      state.fedUntil[body.animal] = now + 1200;
    }
    const cycle = Math.max(60, Math.round(a.cycleSec / mods.animalSpeed));
    if (!state.animalReadyAt[body.animal] || state.animalReadyAt[body.animal] < now) {
      state.animalReadyAt[body.animal] = now + cycle;
    }
    gainXp(state, 5);
  } else if (type === 'collectAnimal') {
    const a = ANIMALS[body.animal];
    const count = state.animals[body.animal] || 0;
    if (!a || !count) return err('Chưa nuôi loài này.');
    if (now >= (state.fedUntil?.[body.animal] || 0)) return err(`Đàn ${a.name.toLowerCase()} đang đói, hãy cho ăn trước nhé.`);
    if (now < (state.animalReadyAt[body.animal] || 0)) return err(`${a.productName} chưa sẵn sàng.`);
    const yieldQty = Math.max(1, Math.round(count * mods.animalYieldMult));
    state.inventory[a.product] = (state.inventory[a.product] || 0) + yieldQty;
    const cycle = Math.max(60, Math.round(a.cycleSec / mods.animalSpeed));
    state.animalReadyAt[body.animal] = now + cycle;
    gainXp(state, a.xp);
  } else if (type === 'plant') {
    const crop = CROPS[body.crop];
    const ids = (body.cellIds || []).slice(0, 100);
    if (!crop || !state.farm) return err('Chưa chọn cây hoặc chưa có vườn.');
    if (state.profile.level < (crop.level || 1)) return err(`${crop.name} mở khóa ở cấp ${crop.level}.`);
    const unlockedIds = getUnlockedSet(state);
    const valid = ids.filter(id => unlockedIds.has(id) && !state.plots[id] && (!state.structures[id] || state.structures[id] === 'field'));
    const cost = valid.length * crop.seedCost;
    if (!valid.length) return err('Ô này chưa mở khóa, đã có cây hoặc đang có công trình.');
    if (state.profile.coins < cost) return err(`Cần ${cost} xu mua hạt giống ${crop.name.toLowerCase()}.`);
    state.profile.coins -= cost;
    const autoWater = !!state.upgrades?.tuoi_tu_dong;
    for (const id of valid) {
      state.plots[id] = { crop: body.crop, plantedAt: now, boostFrom: 0, boostUntil: 0, watered: autoWater };
    }
  } else if (type === 'care') {
    const plot = state.plots[body.cellId];
    if (!plot) return err('Ô này chưa có cây.');
    if (body.kind === 'water') {
      if (plot.watered) return err('Ô này đã được tưới nước rồi.');
      plot.watered = true;
    } else if (body.kind === 'fertilize') {
      if ((state.inventory.phan_huu_co || 0) < 1) return err('Kho hết phân hữu cơ (thu hoạch từ 5 ô chín sẽ nhận thêm).');
      state.inventory.phan_huu_co--;
      plot.boostFrom = now;
      plot.boostUntil = Math.max(plot.boostUntil || 0, now + 300);
      state.soilHealth = Math.min(100, (state.soilHealth ?? 85) + 2);
    }
    gainXp(state, 1);
  } else if (type === 'harvest') {
    const ids = (body.cellIds || []).slice(0, 100);
    let done = 0;
    for (const id of ids) {
      const plot = state.plots[id];
      if (!plot || progress(plot, now, mods.growthSpeed) < 1) continue;
      const qty = state.structures[id] === 'field' ? 3 : 2;
      state.inventory[plot.crop] = (state.inventory[plot.crop] || 0) + qty;
      gainXp(state, CROPS[plot.crop].xp);
      delete state.plots[id];
      done++;
    }
    if (!done) return err('Cây chưa chín.');
    state.stats.harvested += done;
    if (done >= 4) state.inventory.phan_huu_co = (state.inventory.phan_huu_co || 0) + Math.floor(done / 4);
    if (state.farmStyle === 'tang_toc') state.soilHealth = Math.max(15, (state.soilHealth ?? 85) - Math.ceil(done / 8));
    else state.soilHealth = Math.min(100, (state.soilHealth ?? 85) + 1);
  } else if (type === 'sell') {
    const item = ITEMS[body.item];
    const have = state.inventory[body.item] || 0;
    const qty = body.qty === 'all' ? have : Math.max(1, Math.min(9999, Number(body.qty) || 1));
    if (!item || have < qty || qty < 1) return err('Kho chưa đủ món này.');
    state.inventory[body.item] -= qty;
    const gained = Math.round(item.sell * qty * mods.sellMultiplier);
    state.profile.coins += gained;
  } else if (type === 'sellAll') {
    let total = 0;
    for (const [key, item] of Object.entries(ITEMS)) {
      if (key === 'thuc_an') continue; // Giữ lại thức ăn vật nuôi khi bấm bán nhanh nông sản!
      const qty = state.inventory[key] || 0;
      if (qty > 0) {
        total += Math.round(item.sell * qty * mods.sellMultiplier);
        state.inventory[key] = 0;
      }
    }
    if (!total) return err('Kho chưa có nông sản nào để bán.');
    state.profile.coins += total;
  } else if (type === 'placeStructure') {
    const def = STRUCTURES[body.structure];
    if (!def || !state.farm) return err('Công trình chưa hợp lệ hoặc chưa có vườn.');
    if (state.profile.level < def.level) return err(`${def.name} mở khóa ở cấp ${def.level}.`);
    const cost = effectiveBuildCost(state, body.structure);
    if (state.profile.coins < cost) return err(`Cần ${cost} xu để xây ${def.name.toLowerCase()}.`);
    const placed = tryPlaceFootprint(state, body.structure, body.cellId);
    if (!placed) {
      return err(`${def.name} cần khoảng đất trống ${def.w}×${def.h} ô (${def.w * 2}m×${def.h * 2}m) đã mở khóa và không vướng cây/công trình khác.`);
    }
    state.profile.coins -= cost;
    if (body.structure in state.buildings) state.buildings[body.structure] = true;
    gainXp(state, def.xp);
  } else if (type === 'placeStructures') {
    const def = STRUCTURES[body.structure];
    if (!def || !state.farm) return err('Công trình chưa hợp lệ hoặc chưa có vườn.');
    if (state.profile.level < def.level) return err(`${def.name} mở khóa ở cấp ${def.level}.`);
    const cost = effectiveBuildCost(state, body.structure);
    const unlockedIds = getUnlockedSet(state);
    const picked = [...new Set(body.cellIds || [])].slice(0, 200);
    const pickedSet = new Set(picked);
    let built = 0;

    if ((def.w || 1) === 1 && (def.h || 1) === 1) {
      for (const id of picked) {
        if (state.profile.coins < cost) break;
        if (!unlockedIds.has(id) || state.structures[id]) continue;
        if (body.structure !== 'field' && state.plots[id]) continue;
        if (body.structure !== 'field') delete state.plots[id];
        state.structures[id] = body.structure;
        state.structureGroups[id] = uid();
        state.profile.coins -= cost;
        built++;
      }
    } else {
      for (const anchor of picked) {
        if (state.profile.coins < cost) break;
        const fp = getStructureFootprint(anchor, body.structure);
        if (!fp.every(id => pickedSet.has(id) && unlockedIds.has(id) && !state.structures[id] && !state.plots[id])) continue;
        const gid = uid();
        for (const id of fp) { state.structures[id] = body.structure; state.structureGroups[id] = gid; }
        state.profile.coins -= cost;
        built++;
      }
    }

    if (!built) {
      return err(state.profile.coins < cost
        ? `Cần ${cost} xu để xây ${def.name.toLowerCase()}.`
        : `Chưa đủ khoảng đất trống ${def.w}×${def.h} ô liên tiếp trong vùng đã chọn.`);
    }
    if (body.structure in state.buildings) state.buildings[body.structure] = true;
    gainXp(state, def.xp * built);
  } else if (type === 'moveStructure') {
    const cur = state.structures[body.cellId];
    if (!cur || !state.farm) return err('Ô này chưa có công trình để di chuyển.');
    const own = getGroupCells(state, body.cellId);
    if (own.some(id => state.plots[id])) return err('Khu ruộng đang có cây, hãy thu hoạch trước khi di chuyển.');
    const ownSet = new Set(own);
    const unlockedIds = getUnlockedSet(state);
    const dest = getStructureFootprint(body.toCellId, cur);
    const canPlace = dest.every(id => unlockedIds.has(id) && (ownSet.has(id) || !state.structures[id]) && (cur === 'field' || !state.plots[id]));
    if (!canPlace) {
      const def = STRUCTURES[cur];
      return err(`Nơi đích chưa đủ ${def.w}×${def.h} ô trống đã mở khóa để đặt ${def.name.toLowerCase()}.`);
    }
    for (const id of own) { delete state.structures[id]; delete state.structureGroups[id]; }
    const ngid = uid();
    for (const id of dest) { state.structures[id] = cur; state.structureGroups[id] = ngid; }
  } else if (type === 'removeStructure') {
    const cur = state.structures[body.cellId];
    if (!cur) return err('Ô này chưa có công trình để phá dỡ.');
    const own = getGroupCells(state, body.cellId);
    if (own.some(id => state.plots[id])) return err('Công trình đang có cây trồng, thu hoạch xong rồi phá dỡ nhé.');
    for (const id of own) { delete state.structures[id]; delete state.structureGroups[id]; }
    state.profile.coins += Math.floor((STRUCTURES[cur]?.cost || 0) * mods.refundRate);
    if (cur in state.buildings && !Object.values(state.structures).includes(cur)) state.buildings[cur] = false;
  } else if (type === 'removeStructures') {
    const seedIds = [...new Set(body.cellIds || [])].slice(0, 200).filter(id => state.structures[id]);
    const visited = new Set();
    let removed = 0;
    for (const id of seedIds) {
      if (visited.has(id) || !state.structures[id]) continue;
      const cur = state.structures[id];
      const own = getGroupCells(state, id);
      own.forEach(x => visited.add(x));
      if (own.some(x => state.plots[x])) continue;
      for (const x of own) { delete state.structures[x]; delete state.structureGroups[x]; }
      state.profile.coins += Math.floor((STRUCTURES[cur]?.cost || 0) * mods.refundRate);
      if (cur in state.buildings && !Object.values(state.structures).includes(cur)) state.buildings[cur] = false;
      removed++;
    }
    if (!removed) return err('Chưa có công trình trống hợp lệ để phá dỡ.');
  } else if (type === 'setNpc') {
    state.npc.enabled = !!body.enabled;
    if (body.crop === 'auto' || CROPS[body.crop]) state.npc.crop = body.crop;
    if (['balanced', 'stock', 'sell'].includes(body.mode)) state.npc.mode = body.mode;
    if (state.npc.enabled) runNpc(state, now);
  } else if (type === 'unlock') {
    if (!state.farm) return err('Chưa có vườn.');
    const add = 16;
    const cost = 50 + Math.floor(state.farm.unlocked / 16) * 20;
    if (state.farm.unlocked >= state.farm.cells.length) return err('Mảnh vườn thật của bạn đã mở hết toàn bộ ô đất rồi!');
    if (state.profile.coins < cost) return err(`Cần ${cost} xu để khai hoang thêm ${add} ô đất.`);
    state.profile.coins -= cost;
    state.farm.unlocked = Math.min(state.farm.cells.length, state.farm.unlocked + add);
    gainXp(state, 8);
  } else if (type === 'build') {
    const costs = { may_xay: 140, bep: 240, xuong_rang: 380 };
    const lvReq = { may_xay: 2, bep: 3, xuong_rang: 5 };
    if (!(body.building in costs) || state.buildings[body.building]) return err('Xưởng này đã có hoặc chưa hợp lệ.');
    if (state.profile.level < lvReq[body.building]) return err(`Cần cấp ${lvReq[body.building]} để mở xưởng này.`);
    const cost = effectiveBuildCost(state, body.building);
    if (state.profile.coins < cost) return err(`Cần ${cost} xu.`);
    state.profile.coins -= cost;
    state.buildings[body.building] = true;
    gainXp(state, 18);
  } else if (type === 'process') {
    const product = PRODUCTS[body.product];
    if (!product) return err('Sản phẩm chế biến chưa hợp lệ.');
    if (!state.buildings[product.building]) return err(`Cần xây ${STRUCTURES[product.building]?.name || 'xưởng chế biến'} trước.`);
    if ((state.inventory[product.from] || 0) < product.need) return err(`Cần ${product.need} ${ITEMS[product.from].name.toLowerCase()} trong kho.`);
    state.inventory[product.from] -= product.need;
    state.inventory[body.product] = (state.inventory[body.product] || 0) + 1;
    gainXp(state, product.xp);
  } else if (type === 'listMarket') {
    const item = ITEMS[body.item];
    const qty = Math.max(1, Math.min(999, Number(body.qty) || 1));
    const price = Math.max(1, Math.min(item ? item.sell * 3 : 9999, Number(body.price) || 0));
    if (!item || (state.inventory[body.item] || 0) < qty || !price) return err('Chưa đủ hàng hoặc giá chưa hợp lệ.');
    state.inventory[body.item] -= qty;
    await saveState(userId, state);
    await addListing({
      id: uid(), seller_id: userId, seller_name: user.username,
      item_id: body.item, quantity: qty, price,
      seller_lat: state.farm?.center?.lat ?? null, seller_lng: state.farm?.center?.lng ?? null,
      created_at: now,
    });
    return NextResponse.json({ ok: true, state, serverNow: now });
  } else if (type === 'buyMarket') {
    // Sửa lỗi cũ: kiểm tra tồn tại & đủ xu TRƯỚC khi khóa bán món hàng!
    const preview = await getOpenListing(body.listingId);
    if (!preview) return err('Món này vừa có người mua mất rồi.', 409);
    const total = Number(preview.price) * Number(preview.quantity);
    if (preview.seller_id !== userId && state.profile.coins < total) {
      return err(`Cần ${total} xu để mua đơn hàng này.`);
    }
    const listing = await buyListing(body.listingId, userId);
    if (!listing) return err('Món này vừa có người mua mất rồi.', 409);
    if (listing.seller_id !== userId) state.profile.coins -= total;
    state.inventory[listing.item_id] = (state.inventory[listing.item_id] || 0) + Number(listing.quantity);
  } else if (type === 'helpNeighbor') {
    if (!body.targetId || body.targetId === userId) return err('Hãy chọn vườn hàng xóm khác để ghé tưới giúp.');
    const lastHelped = state.helpedAt?.[body.targetId] || 0;
    if (now - lastHelped < 3600) {
      const waitMin = Math.ceil((3600 - (now - lastHelped)) / 60);
      return err(`Bạn vừa tưới giúp vườn này rồi, quay lại sau ${waitMin} phút nhé.`);
    }
    if (!(await waterNeighbor(body.targetId))) return err('Chưa tìm thấy vườn hàng xóm này.');
    state.helpedAt[body.targetId] = now;
    state.stats.helped++;
    state.profile.coins += 15;
    gainXp(state, 5);
  } else if (type === 'fulfillOrder') {
    const order = state.orders.find(o => o.id === body.orderId);
    if (!order) return err('Đơn hàng này không còn.');
    if ((state.inventory[order.item] || 0) < order.qty) {
      return err(`Kho cần ${order.qty} ${ITEMS[order.item]?.name?.toLowerCase() || 'món'} để giao đơn.`);
    }
    state.inventory[order.item] -= order.qty;
    state.profile.coins += Math.round(order.reward * (1 + Math.min(0.2, (mods.sellMultiplier - 1) * 0.5)));
    gainXp(state, order.xp);
    state.stats.ordersDone = (state.stats.ordersDone || 0) + 1;
    state.orders = state.orders.filter(o => o.id !== order.id);
    state.orders.push(...makeOrders(state.profile.level).slice(0, 1));
  } else if (type === 'refreshOrders') {
    state.orders = makeOrders(state.profile.level);
  } else if (type === 'claimAchievement') {
    const a = ACHIEVEMENTS.find(x => x.id === body.id);
    if (!a || state.claimed.includes(a.id)) return err('Thành tựu này đã nhận hoặc chưa hợp lệ.');
    if (achievementValue(state, a.id) < a.target) return err('Chưa đạt mốc thành tựu này.');
    state.claimed.push(a.id);
    state.profile.coins += a.reward;
    gainXp(state, 18);
  } else if (type === 'claimStory') {
    const chapters = evaluateStory(state);
    const ch = chapters.find(c => c.id === body.id);
    if (!ch || !ch.unlocked) return err('Hãy hoàn thành chương trước đó trước nhé.');
    if (ch.done) return err('Bạn đã nhận thưởng chương này rồi.');
    if (!ch.ready) return err('Còn mục tiêu chưa xong trong chương này.');
    state.claimedStories.push(ch.id);
    state.profile.coins += ch.rewardCoins;
    gainXp(state, ch.rewardXp);
    for (const [k, qty] of Object.entries(ch.rewardItems || {})) {
      state.inventory[k] = (state.inventory[k] || 0) + qty;
    }
  } else if (type === 'hireFarmer') {
    const stats = farmStats(state);
    const maxTeam = Math.max(3, stats.housingResidents + 2);
    if (state.farmers.length >= maxTeam) {
      return err(`Cần xây thêm nhà ở (Nhà gỗ / Khu nhà làng) để đón thêm nông dân (tối đa ${maxTeam} người).`);
    }
    const cost = 45 + (state.farmers.length - 1) * 25;
    if (state.profile.coins < cost) return err(`Cần ${cost} xu để mời thêm nông dân về làng.`);
    state.profile.coins -= cost;
    const names = ['Bình', 'Chi', 'Dũng', 'Hà', 'Khôi', 'Lan', 'Minh', 'Ngọc', 'Phúc', 'Quân', 'Thảo', 'Tuấn', 'Vy', 'Lâm'];
    const role = FARMER_ROLES[body.role] ? body.role : 'trong_trot';
    state.farmers.push({
      name: 'Nông dân ' + names[state.farmers.length % names.length],
      age: 20 + Math.floor(Math.random() * 14),
      role,
      skill: 1,
      founder: false,
    });
    gainXp(state, 10);
  } else if (type === 'setFarmerRole') {
    if (!state.farmers[body.index] || !FARMER_ROLES[body.role]) return err('Vai trò chưa hợp lệ.');
    state.farmers[body.index].role = body.role;
  } else if (type === 'setFarmStyle') {
    state.farmStyle = body.style === 'tang_toc' ? 'tang_toc' : 'ben_vung';
  } else if (type === 'buyUpgrade') {
    const u = UPGRADES[body.upgrade];
    if (!u || state.upgrades[body.upgrade]) return err('Nâng cấp này đã mở hoặc chưa hợp lệ.');
    if (state.profile.coins < u.cost) return err(`Cần ${u.cost} xu để mua ${u.name.toLowerCase()}.`);
    state.profile.coins -= u.cost;
    state.upgrades[body.upgrade] = true;
    gainXp(state, 24);
    if (body.upgrade === 'tuoi_tu_dong') {
      state.soilHealth = Math.min(100, (state.soilHealth ?? 85) + 12);
      for (const p of Object.values(state.plots)) if (p) p.watered = true;
    }
  } else if (type === 'dailyReward') {
    const today = new Date(now * 1000).toISOString().slice(0, 10);
    if (state.dailyClaimed === today) return err('Hôm nay bạn đã nhận quà điểm danh rồi.');
    state.dailyClaimed = today;
    state.streak = (state.streak || 0) + 1;
    const bonus = Math.min(80, state.streak * 10);
    state.profile.coins += 80 + bonus;
    state.inventory.phan_huu_co = (state.inventory.phan_huu_co || 0) + 1;
    state.inventory.thuc_an = (state.inventory.thuc_an || 0) + 2;
    gainXp(state, 14);
  } else if (type === 'luckySpin') {
    if (state.profile.coins < 20) return err('Cần 20 xu để quay may mắn.');
    state.profile.coins -= 20;
    const prizes = [5, 15, 25, 40, 75, 150];
    const prize = prizes[Math.floor(Math.random() * prizes.length)];
    state.profile.coins += prize;
    gainXp(state, 3);
    await saveState(userId, state);
    return NextResponse.json({ ok: true, state, serverNow: now, prize });
  } else if (type === 'buyPet') {
    const pet = PETS[body.pet];
    if (!pet) return err('Thú cưng chưa hợp lệ.');
    if (state.pet === body.pet) return err(`Bạn đang nuôi ${pet.name} rồi.`);
    if (state.profile.coins < pet.cost) return err(`Cần ${pet.cost} xu để đón ${pet.name}.`);
    state.profile.coins -= pet.cost;
    state.pet = body.pet;
    gainXp(state, 14);
  } else if (type === 'craftFeed') {
    // Cho phép chế bằng 1 rau + 1 ngô (ra 4 phần) HOẶC 1 rau + 1 lúa (ra 3 phần) để cấp 1 không bị kẹt!
    if ((state.inventory.rau || 0) >= 1 && (state.inventory.ngo || 0) >= 1) {
      state.inventory.rau--;
      state.inventory.ngo--;
      state.inventory.thuc_an = (state.inventory.thuc_an || 0) + 4;
      gainXp(state, 4);
    } else if ((state.inventory.rau || 0) >= 1 && (state.inventory.lua || 0) >= 1) {
      state.inventory.rau--;
      state.inventory.lua--;
      state.inventory.thuc_an = (state.inventory.thuc_an || 0) + 3;
      gainXp(state, 3);
    } else {
      return err('Chế thức ăn cần (1 rau xanh + 1 lúa) hoặc (1 rau xanh + 1 ngô).');
    }
  } else if (type === 'feedAnimal') {
    const a = ANIMALS[body.animal];
    const count = state.animals[body.animal] || 0;
    if (!a || !count) return err('Chưa nuôi loài này.');
    const need = Math.max(1, Math.ceil(count / 2)); // 2 con chỉ cần 1 phần thức ăn cho 1 giờ — cân bằng, dễ chịu!
    if ((state.inventory.thuc_an || 0) < need) return err(`Cần ${need} thức ăn cho đàn ${a.name.toLowerCase()} (${count} con).`);
    state.inventory.thuc_an -= need;
    state.fedUntil[body.animal] = now + 3600;
    const cycle = Math.max(60, Math.round(a.cycleSec / mods.animalSpeed));
    if (!state.animalReadyAt[body.animal] || state.animalReadyAt[body.animal] < now) {
      state.animalReadyAt[body.animal] = now + cycle;
    }
    gainXp(state, 2);
  } else {
    return err('Thao tác chưa hợp lệ.');
  }

  state.diaryPages = Math.max(state.diaryPages || 1, Math.min(12, 1 + Math.floor((state.stats.harvested || 0) / 15) + (state.claimedStories?.length || 0) * 2));
  await saveState(userId, state);
  return NextResponse.json({ ok: true, state, serverNow: now });
}
