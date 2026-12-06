// A room's layout packed into an address, for the debug menu's "Copy a link to this view"
// (client/src/ui/viewLink.ts), which the showroom unpacks (&layout=).

import type { RoomLayout } from './types';

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** A layout packed for an address bar (JSON, then base64url). */
export function packLayout(layout: RoomLayout): string {
  return toBase64Url(new TextEncoder().encode(JSON.stringify(layout)));
}

/** A layout packed by packLayout, or null if it doesn't read. */
export function unpackLayout(packed: string): RoomLayout | null {
  try {
    const bin = atob(packed.replace(/-/g, '+').replace(/_/g, '/'));
    const layout = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    return layout && Array.isArray(layout.items) && Array.isArray(layout.wallItems) ? layout : null;
  } catch { return null; }
}

