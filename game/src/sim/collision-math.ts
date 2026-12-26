/** Yaw about +Y, then pitch about local +X. Kept free of Rapier so tools can use it. */
export const quat = (yaw: number, pitch = 0) => {
  const a = Math.sin(yaw / 2),
    b = Math.cos(yaw / 2),
    c = Math.sin(pitch / 2),
    d = Math.cos(pitch / 2);
  return { x: b * c, y: a * d, z: -a * c, w: b * d };
};
