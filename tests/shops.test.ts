import assert from 'node:assert/strict';
import { test } from 'node:test';
import { validLook } from '../shared/avatar';
import { Game } from '../server/game';
import { Store } from '../server/store';
import { FURNITURE, FURNITURE_LIST, MATERIALS, MATERIALS_LIST } from '../shared/catalogue';
import { GARMENTS, shopSource } from '../shared/clothing';
import { findPath } from '../shared/pathfinding';
import { PETS } from '../shared/pets';
import { blockedTiles, itemsAt } from '../shared/placement';
import { PUBLIC_LAYOUTS, PUBLIC_PLACE, SHAPES, stairLanding, WALL_ROW_HEIGHT } from '../shared/rooms';
import { SETTLEMENTS } from '../shared/settlements';
import { SHOPS, SHOP_COUNTER, SHOPKEEPER_TILE, shopForStock, stockKey, type StockItem } from '../shared/shops';
import { VILLAGE_STREETS } from '../shared/village';
import { windowDef, windowPane } from '../shared/windows';
import { highStreetBuilding } from '../shared/furniture/village';
import { assertUniqueIds, requests, signIn, testUser } from './helpers';

test('every retail listing has exactly one reachable shop counter', () => {
  assertUniqueIds('shop', SHOPS);
  assertUniqueIds('shop room', SHOPS.map(shop => ({ id: shop.roomId })));
  assertUniqueIds('shopkeeper', SHOPS.map(shop => ({ id: shop.keeper.name })));
  const expected = [
    ...FURNITURE_LIST.filter(item => item.price !== null).map(item => `item:${item.id}`),
    ...MATERIALS_LIST.filter(item => item.price !== null && item.price > 0).map(item => `material:${item.id}`),
    ...GARMENTS.filter(shopSource).map(item => `garment:${item.id}`),
    ...[...PETS.keys()].map(id => `pet:${id}`),
  ];
  assert.deepEqual(SHOPS.flatMap(shop => shop.stock.map(stockKey)).sort(), expected.sort());
  for (const place of SETTLEMENTS.filter(place => place.house !== 'farmhouse')) {
    assert.ok(SHOPS.some(shop => PUBLIC_PLACE[shop.street] === place.id), `${place.name} has a shop`);
  }
  for (const shop of SHOPS) {
    const shape = SHAPES[shop.roomId];
    const layout = PUBLIC_LAYOUTS[shop.roomId]();
    assert.ok(shop.keeper.role && validLook(shop.keeper.look), `${shop.name} has a named shopkeeper with a valid look`);
    assert.deepEqual(itemsAt(layout, SHOPKEEPER_TILE.x, SHOPKEEPER_TILE.z), [], `${shop.name} leaves room for its keeper`);
    const counter = layout.items.find(item => item.uid === SHOP_COUNTER)!;
    assert.equal(counter.def, SHOP_COUNTER);
    const blocked = blockedTiles(shape, layout);
    assert.ok(findPath(shape, blocked, [shape.door.x, shape.door.z], [counter.x, counter.z + 1]),
      `${shop.name} has a reachable counter`);
    assert.equal(shape.door.target, shop.street);
    assert.ok(SHAPES[shop.street].doors?.some(door => door.target === shop.roomId));
    for (const item of shop.stock) assert.equal(shopForStock(item), shop);
  }
});

test('shop interiors match their exterior glazing and stairs lead to the visible upper floors', async t => {
  const store = new Store(':memory:');
  const game = new Game(store);
  t.after(() => { game.stop(); store.db.close(); });
  const player = requests(signIn(game, store, 'shop-stairs', testUser()));
  const directory = await player('room.directory', {});
  for (const shop of SHOPS) {
    const ground = SHAPES[shop.roomId];
    const frontage = VILLAGE_STREETS.find(street => street.id === shop.street)!.frontages.find(building => building.id === shop.roomId)!;
    const facade = FURNITURE[frontage.def];
    const glass = facade.parts.filter(part => part.role === 'glass');
    const up = ground.doors?.find(door => door.to === 'upstairs');
    const building = highStreetBuilding(frontage.def)!;
    assert.equal(!!up, glass.some(part => part.at[1] > building.storey), shop.name);
    const floors = up ? [ground, SHAPES[up.target!]] : [ground];
    assert.ok(floors.every(shape => shape.explicitWindows), shop.name);
    assert.equal(floors.flatMap(shape => shape.windows ?? []).length, glass.length, shop.name);
    for (const [level, shape] of floors.entries()) for (const win of shape.windows ?? []) {
      const def = FURNITURE[windowDef(shape, win)];
      const pane = windowPane(def)!;
      const width = win.wall === 'n' || win.wall === 's';
      const yaw = { s: 0, e: 90, n: 180, w: 270 }[win.wall as 's' | 'e' | 'n' | 'w'];
      const outsideCenter = ((win.u + def.size[0] / 2) / (width ? shape.width : shape.depth) - .5) * (width ? building.width : building.depth) + (width ? 0 : building.centre);
      const sill = win.v * WALL_ROW_HEIGHT + pane.y - pane.h / 2 + level * building.storey;
      assert.ok(glass.some(part => (part.rot?.[1] ?? 0) === yaw &&
        Math.abs(part.at[width ? 0 : 2] - outsideCenter) < 1e-8 &&
        Math.abs(part.at[1] - sill) < 1e-8 && part.size[0] === pane.w && part.size[1] === pane.h),
      `${shop.name}, floor ${level + 1}, ${win.wall} window`);
    }
    if (!up) continue;
    assert.ok(!directory.some(entry => entry.roomId === up.target), `${shop.name} upstairs is reached from inside the building`);
    const inside = await player('room.enter', { roomId: shop.roomId });
    const climbed = await player('room.enter', { roomId: up.target!, via: { from: inside.room.id, wall: up.wall, u: up.u } });
    const top = climbed.occupants.find(player => player.userId === climbed.you)!;
    assert.deepEqual([top.x, top.z], stairLanding(floors[1]));
    const down = climbed.links?.find(link => link.kind === 'downstairs');
    assert.equal(down?.to, shop.roomId);
    const descended = await player('room.enter', { roomId: shop.roomId, via: { from: climbed.room.id, wall: down!.door!.wall, u: down!.door!.u } });
    const foot = descended.occupants.find(player => player.userId === descended.you)!;
    assert.deepEqual([foot.x, foot.z], [up.x, up.z]);
  }
});

test('shop purchases require the matching room and stock and keep the economy rules', async t => {
  const clock = t.mock.method(Date, 'now', () => Date.UTC(2026, 6, 15));
  const store = new Store(':memory:');
  const game = new Game(store);
  t.after(() => { game.stop(); store.db.close(); });
  const { client, ws, sent } = signIn(game, store, 'shop-test', testUser(900));
  const request = requests({ client, ws, sent });
  const buy = (item: StockItem) => request('shop.buy', { ...item, shopId: shopForStock(item)!.id });
  const furniture = { kind: 'item', id: 'log-stool' } as const;
  const material = { kind: 'material', id: 'log-wall' } as const;
  const seasonal = { kind: 'item', id: 'snow-globe' } as const;
  const garment = { kind: 'garment', id: 'starry-night' } as const;
  const visit = async (item: StockItem) => {
    const shop = shopForStock(item)!;
    const street = await request('room.enter', { roomId: shop.street });
    const door = street.links?.find(link => link.to === shop.roomId)?.door;
    assert.ok(door?.facade);
    await request('room.enter', { roomId: shop.roomId, via: { from: shop.street, wall: door.wall, u: door.u } });
    return shop;
  };
  await assert.rejects(buy(furniture), /Visit this shop/);
  const storeShop = await visit(furniture);
  await assert.rejects(request('shop.buy', { ...material, shopId: storeShop.id }), /does not stock/);
  await assert.rejects(request('shop.buy', { kind: 'item', id: 'long-clock', shopId: storeShop.id }), /does not stock/);
  await assert.rejects(request('shop.buy', { kind: 'pet', id: furniture.id, shopId: storeShop.id }), /does not stock/);
  assert.equal(client.user.data.tokens, 900);
  assert.deepEqual(client.user.data.inventory, {});
  await buy(furniture);
  assert.equal((await buy(furniture)).inventory[furniture.id], 2);
  await request('room.enter', { roomId: storeShop.street });
  await assert.rejects(buy(furniture), /Visit this shop/);
  await visit(material);
  assert.ok((await buy(material)).materials.includes(material.id));
  await assert.rejects(buy(material), /already own/);
  await visit(seasonal);
  const balance = client.user.data.tokens;
  await assert.rejects(buy(seasonal), /winter/i);
  await assert.rejects(buy(garment), /winter/i);
  assert.equal(client.user.data.tokens, balance);
  clock.mock.mockImplementation(() => Date.UTC(2026, 11, 15));
  assert.equal((await buy(seasonal)).inventory[seasonal.id], 1);
  const result = await buy(garment);
  assert.ok(result.wardrobe.includes(garment.id));
  const price = shopSource(GARMENTS.find(item => item.id === garment.id)!)!.shop;
  assert.equal(result.tokens, 900 - FURNITURE[furniture.id].price! * 2 - MATERIALS[material.id].price! - FURNITURE[seasonal.id].price! - price);
  assert.equal(store.userById(client.user.id)!.data.tokens, result.tokens);
});
