// "Copy a link to this view": a showroom address that opens the room on screen as it is, with
// its own layout, address, side, time, season and weather, so anyone can see exactly what you
// saw (add &still to hold it still, as the visual checks do). The showroom reads it back in
// showHouse: &house=<shape id>&layout=<the layout, packed>.

import { packLayout } from '../../../shared/layoutLink';
import { minuteOfDay } from '../../../shared/daytime';
import { timeOverride } from '../render/daylight';
import { live, weatherDebug } from '../render/weatherDebug';
import { World } from '../render/world';

/** The showroom address for what's on screen, or null if no room is showing. */
export function viewLink(): string | null {
  const view = World.current?.viewState();
  if (!view) return null;
  const p = new URLSearchParams();
  p.set('showroom', '');
  p.set('house', view.shape.id);
  const a = view.address;
  if (a) {
    p.set('place', a.place);
    p.set('building', String(a.building));
    p.set('bay', String(a.bay));
    if (a.side) p.set('side', a.side);
    if (a.floor) p.set('floor', String(a.floor));
  }
  if (view.turn) p.set('turn', String(view.turn));
  if (Math.abs(view.zoom - 1) > 0.01) p.set('zoom', view.zoom.toFixed(2));
  const minute = Math.round(timeOverride() ?? minuteOfDay(Date.now()));
  p.set('time', `${String(Math.floor(minute / 60) % 24).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`);
  p.set('date', new Date(weatherDebug.seasonDate ?? Date.now()).toISOString().slice(0, 10));
  p.set('weather', weatherDebug.kind ?? live.kind);
  p.set('layout', packLayout(view.layout));
  return `${location.origin}/?${p.toString().replace(/^showroom=/, 'showroom')}`;
}
