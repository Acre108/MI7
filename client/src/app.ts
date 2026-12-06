// Shared handles for the running game: the world view, the controller, and navigation.

import { net } from './net';
import { allowedHere } from '../../shared/placement';
import type { FurnitureDef } from '../../shared/types';
import type { Controller } from './controller';
import type { World } from './render/world';
import { state } from './state';
import { toast } from './ui/dom';

export const app = {
  world: null as unknown as World,
  ctrl: null as unknown as Controller,
  serverOffset: 0,
  entering: false,

  async goTo(roomId: string, via?: { from: string; wall: string; u: number }, editLocation = false): Promise<boolean> {
    if (this.entering) return false;
    if (state.editingLocation && this.ctrl.canUndo && !window.confirm('Discard the unsaved location changes?')) return false;
    this.entering = true;
    try {
      const snap = editLocation
        ? await net.request('debug.editLocation', { roomId })
        : await net.request('room.enter', { roomId, via });
      this.serverOffset = snap.serverTime - Date.now();
      if (this.world) this.world.serverOffset = this.serverOffset;
      if (snap.weather) state.setWeather(snap.weather);
      state.links = snap.links ?? [];
      state.neighbours = snap.neighbours ?? [];
      state.court = snap.court ?? null;
      state.editingLocation = editLocation;
      state.setRoom(snap.room, snap.occupants);
      state.setChatLog(snap.chat ?? []);
      state.setBoardGames(snap.boardGames ?? []);
      state.setWerewolfHere(snap.werewolf ?? null);
      state.setSnowman(snap.snowman ?? null);
      state.setWindows(snap.windows ?? []);
      this.world?.pets.sync(snap.pets);
      if (editLocation) state.setMode('edit');
      return true;
    } catch (e) {
      toast((e as Error).message, 'warn');
      return false;
    } finally {
      this.entering = false;
    }
  },

  goHome() {
    if (state.profile) return this.goTo(state.profile.apartmentId);
    return Promise.resolve(false);
  },

  async goToOrHome(roomId: string) {
    return await this.goTo(roomId) || await this.goHome();
  },

  async decorate(piece?: FurnitureDef) {
    const fitsHere = state.isOwner && state.shape && (!piece || allowedHere(state.shape, piece));
    if (!fitsHere && !(await this.goHome())) return;
    if (piece) this.ctrl.startPlacing(piece.id);
    else state.setMode('edit');
  },
};
