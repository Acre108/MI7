import * as THREE from 'three';
import { randomLook } from '../../../shared/avatar';
import { DAY_MS, MINUTES_PER_DAY, minuteOfDay, msUntil } from '../../../shared/daytime';
import { RAMP_MS, seasonAt } from '../../../shared/weather';
import { courtLayout, SHAPES } from '../../../shared/rooms';
import { groundMask } from '../../../shared/ground';
import { flats, layout, officers, people, site, type Tile } from '../../../shared/duty/site';
import type { Shift } from '../../../shared/duty/shift';
import { ambience } from '../ambience';
import { World } from '../render/world';
import { puddleTexture } from '../render/textures';

const actors = ['You', ...officers, ...people];
const colours = ['#e1aa4c', '#4b7167', '#466582', '#bb867e', '#899854'];

export class SiteView {
  private world: World;
  private field?: boolean;
  private pools: THREE.Mesh[];
  private labels: HTMLElement[];
  private startTime: number;

  constructor(private stage: HTMLElement, onWalk: (tile: Tile) => boolean) {
    this.world = new World(stage);
    const actual = Date.now();
    this.world.serverOffset = msUntil(18 * 60 + 12, minuteOfDay(actual));
    const now = this.startTime = actual + this.world.serverOffset;
    const walkTo = (tile: Tile) => {
      if (onWalk(tile)) this.world.showMarker(tile, '#f4c785');
    };
    stage.addEventListener('click', event => {
      if (!this.field) return;
      const hit = this.world.pick(event.clientX, event.clientY, { avatars: true });
      const tile = hit.avatar ? this.world.avatarTile(hit.avatar) : hit.tile;
      if (tile) walkTo(tile);
    });
    stage.addEventListener('wheel', event => {
      event.preventDefault();
      this.zoom(event.deltaY < 0 ? 1.12 : 1 / 1.12);
    }, { passive: false });
    this.world.weather.setWeather({ kind: 'rain', prev: 'rain', next: 'rain', since: now - RAMP_MS, until: now + 86400000,
      rainbowUntil: 0, at: now, hemisphere: 'north', season: seasonAt(now), ground: { wet: 1, snow: 0, frost: 0, ice: 0 } });
    this.labels = [...actors, ...flats, 'Duty desk'].map((name, i) => {
      const isDesk = i === actors.length + flats.length;
      const label = document.createElement(isDesk ? 'button' : 'span');
      if (isDesk) {
        label.setAttribute('aria-label', 'Walk to duty desk');
        label.addEventListener('click', e => { e.stopPropagation(); walkTo([2, 1]); });
      }
      label.className = 'world-label ' + (i === 0 ? 'self' : i >= actors.length ? 'place' : 'person');
      label.textContent = i < actors.length ? name.split(' ')[0] : name;
      stage.append(label);
      return label;
    });
    this.world.onFrame.push(() => this.positionLabels());
    this.pools = flats.map((_, i) => {
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ alphaMap: puddleTexture(), transparent: true, opacity: .8, color: '#659bab', depthWrite: false }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(5.6 + i * 8, .04, 6.6);
      this.world.scene.add(pool);
      return pool;
    });
  }
  rotate(dir: 1 | -1) { this.world.rotateView(dir); }
  zoom(factor: number) { this.world.zoomBy(factor); }

  // The camera's right vector follows the eased quarter-turn, including mid-turn.
  groundDirection(right: number, down: number): Tile {
    const basis = this.world.camera.matrixWorld.elements;
    return [right * basis[0] - down * basis[2], right * basis[2] + down * basis[0]];
  }

  update(s: Shift, dt: number) {
    const field = s.phase !== 'briefing';
    const walkers = [s.player, ...s.crew, ...s.residents];
    this.world.serverOffset = this.startTime + s.elapsed / 3 * DAY_MS / MINUTES_PER_DAY - Date.now();
    if (this.field !== field) {
      this.field = field;
      this.world.clearAvatars();
      if (field) {
        this.world.setRoom(site, layout, actors[0]);
        actors.forEach((name, i) => {
          this.world.addAvatar({ userId: name, name, avatar: { ...randomLook((i + 1) * .14), topColor: colours[i] },
            x: walkers[i].x, z: walkers[i].z, path: [], pathStart: 0, facing: Math.PI / 4, state: 'stand' }, 0);
        });
      } else {
        const court = SHAPES.court, width = 18, depth = 15;
        const ground = court.ground!.slice(0, depth).map(row => row.slice(0, width));
        const garden = { ...court, id: 'braken-garden', width, depth, ground, mask: groundMask(ground),
          followPlayer: false, backdrop: undefined, walls: court.walls.map(w => ({ ...w, length: w.axis === 'x' ? width : depth })) };
        const furniture = courtLayout();
        this.world.setRoom(garden, { ...furniture, items: furniture.items.filter(it => it.x < width - 1 && it.z < depth - 1),
          wallItems: furniture.wallItems.filter(it => it.u < (it.wall === 'n' ? width : depth) - 1) }, '', null);
      }
      for (const tag of this.labels) tag.hidden = !field;
      for (const pool of this.pools) pool.visible = field;
    }
    ambience.update(this.world.weather.fx, !field, field, dt);
    if (!field) return;
    if (!s.player.path.length) this.world.showMarker(null);
    walkers.forEach((p, i) => this.world.setLocalAvatarPosition(actors[i], p.x, p.z));
    this.pools.forEach((pool, i) => {
      pool.scale.set(2 + s.water[i] * 2.5, 1.1 + s.water[i] * 2, 1);
      pool.visible = s.water[i] > .02;
    });
  }

  private positionLabels() {
    if (!this.field) return;
    this.world.camera.updateMatrixWorld();
    const bounds = this.stage.getBoundingClientRect();
    this.labels.forEach((tag, i) => {
      const pos = i < actors.length ? this.world.avatarScreen(actors[i]) :
        i === this.labels.length - 1 ? this.world.tileScreen(1, 0, 1) : this.world.tileScreen(6 + 8 * (i - actors.length), 3, .05);
      if (!pos) return;
      tag.style.transform = 'translate(' + (pos.x - bounds.left) + 'px,' + (pos.y - bounds.top) + 'px) translate(-50%, -110%)';
    });
  }
}
