import * as THREE from 'three';
import { randomLook } from '../../../shared/avatar';
import { DAY_MS, MINUTES_PER_DAY, minuteOfDay, msUntil } from '../../../shared/daytime';
import { RAMP_MS, seasonAt } from '../../../shared/weather';
import { courtLayout, SHAPES } from '../../../shared/rooms';
import { groundMask } from '../../../shared/ground';
import { flatAt, flats, layout, officers, site } from '../../../shared/duty/site';
import type { Shift } from '../../../shared/duty/shift';
import { ambience } from '../ambience';
import { World } from '../render/world';
import { AvatarModel } from '../render/avatar';
import { puddleTexture } from '../render/textures';

export class SiteView {
  private world: World;
  private field: boolean | undefined;
  private figures: AvatarModel[];
  private pools: THREE.Mesh[];
  private label = document.createElement('span');
  private route: THREE.Line;
  private phaseTime = 0;
  private startTime: number;
  constructor(private stage: HTMLElement, private tags: HTMLElement[], onOrder: (target: number) => void) {
    this.world = new World(stage, true);
    const actual = Date.now();
    this.world.serverOffset = msUntil(18 * 60 + 12, minuteOfDay(actual));
    const now = this.startTime = actual + this.world.serverOffset;
    stage.addEventListener('click', e => {
      if (!this.field) return;
      const { tile } = this.world.pick(e.clientX, e.clientY);
      if (tile) onOrder(flatAt(...tile));
    });
    this.label.className = 'officer-label';
    stage.append(this.label);
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array((site.width * site.depth + 2) * 3), 3));
    this.route = new THREE.Line(geometry, new THREE.LineBasicMaterial({color: '#c2f0dd', depthTest: false, transparent: true, opacity: .86}));
    this.route.frustumCulled = false;
    this.route.renderOrder = 5;
    this.world.scene.add(this.route);
    this.world.weather.setWeather({ kind: 'rain', prev: 'rain', next: 'rain', since: now - RAMP_MS, until: now + 86400000,
      rainbowUntil: 0, at: now, hemisphere: 'north', season: seasonAt(now), ground: { wet: 1, snow: 0, frost: 0, ice: 0 } });
    this.figures = ['#4b7167', '#466582', '#e9a65b', '#bb867e'].map((topColor, i) => {
      const figure = new AvatarModel({ ...randomLook((i + 1) * 0.18), topColor });
      this.world.scene.add(figure.root);
      const ring = new THREE.Mesh(new THREE.RingGeometry(.37, .45, 32),
        new THREE.MeshBasicMaterial({ color: i < 2 ? '#0b725b' : '#ae571a', side: THREE.DoubleSide }));
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = .035;
      figure.root.add(ring);
      return figure;
    });
    this.pools = flats.map((_, i) => {
      const pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1),
        new THREE.MeshBasicMaterial({ alphaMap: puddleTexture(), transparent: true, opacity: .8, color: '#659bab', depthWrite: false }));
      pool.rotation.x = -Math.PI / 2;
      pool.position.set(5.6 + i * 8, .04, 6.6);
      this.world.scene.add(pool);
      return pool;
    });
  }
  update(s: Shift, dt: number, selected: number) {
    const field = s.phase !== 'briefing';
    this.world.serverOffset = this.startTime + s.elapsed / 3 * DAY_MS / MINUTES_PER_DAY - Date.now();
    if (this.field !== field) {
      this.field = field;
      if (field) this.world.setRoom(site, layout);
      else {
        // The original pond garden occupies the north-west corner of the settlement courtyard.
        const court = SHAPES.court, width = 18, depth = 15;
        const ground = court.ground!.slice(0, depth).map(row => row.slice(0, width));
        const garden = { ...court, id: 'braken-garden', width, depth, ground, mask: groundMask(ground),
          followPlayer: false, backdrop: undefined, walls: court.walls.map(w => ({ ...w, length: w.axis === 'x' ? width : depth })) };
        const furniture = courtLayout();
        this.world.setRoom(garden, { ...furniture, items: furniture.items.filter(it => it.x < width - 1 && it.z < depth - 1),
          wallItems: furniture.wallItems.filter(it => it.u < (it.wall === 'n' ? width : depth) - 1) }, '', null);
      }
      for (const f of this.figures) f.root.visible = field;
      for (const p of this.pools) p.visible = field;
      for (const tag of this.tags) tag.hidden = !field;
    }
    ambience.update(this.world.weather.fx, !field, field, dt);
    this.route.visible = false;
    this.label.hidden = !field || s.phase !== 'field';
    if (!field) return;
    this.phaseTime += dt;
    [...s.crew, ...s.residents].forEach((person, i) => {
      const f = this.figures[i], next = person.path[0];
      f.walking = s.phase === 'field' && !!next;
      if (next) f.root.rotation.y = Math.atan2(next[0] - person.x, next[1] - person.z);
      f.root.position.set(person.x + .5, 0, person.z + .5);
      f.update(dt, this.phaseTime);
    });
    const bounds = this.stage.getBoundingClientRect();
    const officer = s.crew[selected];
    const head = this.world.tileScreen(officer.x, officer.z);
    this.label.textContent = officers[selected].split(' ')[0];
    this.label.style.left = (head.x - bounds.left) + 'px';
    this.label.style.top = (head.y - bounds.top) + 'px';
    if (officer.path.length && s.phase === 'field') {
      const points = this.route.geometry.getAttribute('position') as THREE.BufferAttribute;
      points.setXYZ(0, officer.x + .5, .09, officer.z + .5);
      officer.path.forEach(([x,z], i) => points.setXYZ(i + 1, x + .5, .09, z + .5));
      points.needsUpdate = true;
      this.route.geometry.setDrawRange(0, officer.path.length + 1);
      this.route.visible = true;
    }
    this.tags.forEach((tag, i) => {
      const p = this.world.tileScreen(3.5 + 8 * i, 8.9);
      tag.style.left = (p.x - bounds.left) + 'px';
      tag.style.top = (p.y - bounds.top) + 'px';
      this.pools[i].scale.set(2 + s.water[i] * 2.5, 1.1 + s.water[i] * 2, 1);
      this.pools[i].visible = s.water[i] > .02;
    });
  }
}
