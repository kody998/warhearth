// What each shipped model is made of. `parts` maps an output node name to a pattern of source nodes.
// Props are re-based so their footprint is centred on the origin and they stand on y = 0.
const ph = (id, o = {}) => ({ src: `polyhaven/models/${id}/${id}.gltf`, tex: 1024, ...o });
const sk = (id, o = {}) => ({ src: `sketchfab/${id}.glb`, tex: 1024, opaque: true, ...o });
export const MODELS = {
  // --- weapons: pieces stay separate so slides, bolts and magazines can move ---
  gun_sniper: ph('bolt_action_rifle_7_62', { tex: 2048, hq: true, keep: true, pieces: { body: '7_62$', wrap: '_wrap$', scope: '_scope$', bolt: '_bolt_a$', shroud: '_bolt_b$', trigger: '_trigger$', round: '_bullet_54mm$' } }),
  gun_pistol: ph('service_pistol', { tex: 2048, hq: true, keep: true, pieces: { body: '_pistol_a$', slide: '_slide_a$', mag: '_magazine_loaded$', hammer: '_hammer_a$', trigger: '_trigger_a$', round: '_bullet$' } }),
  gun_rifle: sk('ar15', { tex: 1024, hq: true, keep: true, scale: 0.1235, blend: ['optic.001'], pieces: { body: '^(ar15_ar15 1_0|ar15_ar 15 2_0|forward assist.*|belt.*)$', cover: '^dust cover', charge: '^ar15.005', bolt: '^bolt carrier', mag: '^magazine', trigger: '^trigger', optic: '^acog', rounds: '^bullets', laser: '^gps' } }),
  // --- props ---
  barrel_a: ph('Barrel_01', { ratio: 0.6 }), barrel_b: ph('Barrel_02', { ratio: 0.6 }), barrel_c: ph('barrel_03'),
  barrier: ph('concrete_road_barrier_02', { ratio: 0.12, err: 0.01 }),
  crate_mil: ph('wooden_military_crate', { ratio: 0.2, err: 0.01 }),
  crate_old: ph('old_military_crate', { ratio: 0.35, parts: { crate_old: '_a$' } }),
  ammo_box: ph('ammo_box', { tex: 512, ratio: 0.6 }),
  crate_wood: ph('wooden_crate_02', { ratio: 0.5 }),
  tyre: ph('old_tyre', { tex: 512, ratio: 0.7, keep: true }),
  street_lamp: ph('street_lamp_01', { ratio: 0.2, err: 0.01 }),
  wall_lamp: ph('industrial_wall_lamp', { tex: 512, ratio: 0.6, keep: true }),
  utility_box_a: ph('utility_box_01', { ratio: 0.6 }), utility_box_b: ph('utility_box_02', { ratio: 0.5 }),
  power_box: ph('power_box_01', { tex: 512, ratio: 0.15, err: 0.01, keep: true }),
  pipes: ph('modular_industrial_pipes_01', { ratio: 0.5, keep: true }),
  fence: ph('modular_chainlink_fence', { ratio: 0.3, err: 0.01, parts: { fence_panel: 'chainlink_fence_double$', fence_post: 'chainlink_fence_post$' } }),
  shutter_door: ph('rollershutter_door', { parts: { shutter_door: 'door$', shutter_door_tag: 'graffiti$' } }),
  shutter_window: ph('rollershutter_window_01', { parts: { shutter_window: '01$', shutter_window_tag: 'graffiti$' } }),
  covered_car: ph('covered_car', { ratio: 0.7 }),
  trash_can: ph('metal_trash_can', { ratio: 0.35, tex: 512, parts: { trash_can: 'trash_can_rust(_handle.*)?$' } }),
  cement_bag: ph('cement_bag', { tex: 512 }), generator: ph('portable_generator', { ratio: 0.25, err: 0.01 }), hand_truck: ph('hand_truck', { tex: 512, ratio: 0.4 }),
  aircon: ph('exterior_aircon_unit', { ratio: 0.3, err: 0.01, parts: { aircon: 'rusted$' } }),
  propane: ph('propane_tank', { tex: 512, ratio: 0.5 }), tool_chest: ph('metal_tool_chest', { ratio: 0.35, err: 0.01 }), drill_press: ph('drill_press_01', { ratio: 0.12, err: 0.01 }),
  crane: ph('overhead_crane', { ratio: 0.14, err: 0.01, keep: true, parts: { crane_beam: 'overhead_crane$', crane_winch: 'winch$', crane_rails: 'rails$' } }),
  security_light: ph('security_light', { tex: 512, ratio: 0.6, keep: true }),
  trashbag: ph('trashbag', { tex: 512, ratio: 0.5 }), cardboard: ph('cardboard_box_01', { tex: 512, ratio: 0.12, err: 0.01 }), jerrycan: ph('metal_jerrycan_green', { tex: 512, ratio: 0.3 }),
  weed: ph('weed_plant_02', { tex: 512, scale: 3.2, parts: { weed_a: '_a_LOD0', weed_b: '_b_LOD0', weed_c: '_c_LOD0' }, ratio: 0.5 }),
  fire_escape: ph('modular_fire_escape', { ratio: 0.8, keep: true, parts: { escape_stairs: 'stairs$', escape_platform: 'platform_middle$', escape_railing: 'railing_middle$' } }),
  airduct: ph('modular_airduct_circular_01', { ratio: 0.4, err: 0.01, keep: true }),
  rock: ph('rock_09', { tex: 512, ratio: 0.15, scale: 5 }),
  container_open: sk('container_open', { scale: 1.09, ratio: 0.6, patch: { BODY: 'container_open_body.webp' } }),
  container_shut: sk('container_rusted', { scale: 0.472, patch: { corrugated_sides: 'container_rusted_sides.webp' } }) /* patches remove company lettering */,
  truck_ural: sk('truck_ural', { tex: 2048 }), truck_kamaz: sk('truck_kamaz', { ratio: 0.7 }),
  forklift: sk('forklift', { scale: 0.0082 }), chem_tank: sk('chem_tank', { tex: 2048 }),
  dumpster: sk('dumpster', { scale: 0.031, ratio: 0.5, parts: { dumpster_a: '^4Y', dumpster_b: '^6Y' } }),
  pallets: sk('pallets', { scale: 0.6, parts: { pallet_a: '^Pallet_1', pallet_b: '^Pallet_2' } }),
  sandbags: sk('sandbags', { split: true, only: 3 }),
  freight_car: sk('freight_car', { ratio: 0.5, err: 0.008 }), brick_building: sk('brick_building', { scale: 0.01, tex: 2048, ratio: 0.14, err: 0.02 }),
  // --- characters: skeleton kept ---
  soldier_a: sk('soldier_a', { skinned: true }), soldier_b: sk('soldier_b', { skinned: true }), fp_arms: sk('fp_arms', { skinned: true, hq: true }),
};
export const TEXTURES = { asphalt: 'asphalt_02', rubble: 'concrete_debris', brick: 'factory_brick', concrete: 'dirty_concrete', floor: 'concrete_floor_damaged_01', corrugated: 'corrugated_iron_02', mud: 'brown_mud_03', plaster: 'worn_plaster_wall', slab: 'concrete_slab_wall_02', corrugated_worn: 'worn_corrugated_iron', rust: 'rusty_metal_05', tread: 'metal_plate', green: 'green_metal_rust', planks: 'wood_planks_dirt', shutter: 'painted_metal_shutter' };
