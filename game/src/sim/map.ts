import type { MapData, MapId } from './mapkit';
import { brennick } from './maps/brennick';
import { tallow } from './maps/tallow';
export * from './mapkit';
export const MAPS: Record<MapId, () => MapData> = { brennick, tallow };
export const buildMap = (id: MapId = 'brennick') => MAPS[id]();
