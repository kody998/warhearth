import type { MapData, MapId } from './mapkit';
import { brennick } from './maps/brennick';
import { tallow } from './maps/tallow';
import { corrow } from './maps/corrow';
import { tuppenny } from './maps/tuppenny';
export * from './mapkit';
export const MAPS: Record<MapId, () => MapData> = { brennick, tallow, corrow, tuppenny };
export const buildMap = (id: MapId = 'brennick') => MAPS[id]();
