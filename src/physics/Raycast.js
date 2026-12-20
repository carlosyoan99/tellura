// Raycast voxel (DDA de Amanatides & Woo): apunta a bloques con precisión.
import { WORLD_HEIGHT } from "../config.js";
import { getBlock } from "../blocks/BlockRegistry.js";

/**
 * @returns {{x:number,y:number,z:number,nx:number,ny:number,nz:number,id:number,distance:number}|null}
 */
export function raycastVoxel(world, origin, dir, maxDistance) {
  let x = Math.floor(origin.x),
    y = Math.floor(origin.y),
    z = Math.floor(origin.z);
  const stepX = dir.x > 0 ? 1 : -1;
  const stepY = dir.y > 0 ? 1 : -1;
  const stepZ = dir.z > 0 ? 1 : -1;
  const tDeltaX = dir.x !== 0 ? Math.abs(1 / dir.x) : Infinity;
  const tDeltaY = dir.y !== 0 ? Math.abs(1 / dir.y) : Infinity;
  const tDeltaZ = dir.z !== 0 ? Math.abs(1 / dir.z) : Infinity;
  let tMaxX =
    dir.x !== 0
      ? (dir.x > 0 ? x + 1 - origin.x : origin.x - x) * tDeltaX
      : Infinity;
  let tMaxY =
    dir.y !== 0
      ? (dir.y > 0 ? y + 1 - origin.y : origin.y - y) * tDeltaY
      : Infinity;
  let tMaxZ =
    dir.z !== 0
      ? (dir.z > 0 ? z + 1 - origin.z : origin.z - z) * tDeltaZ
      : Infinity;

  let nx = 0,
    ny = 0,
    nz = 0;
  let t = 0;
  for (let i = 0; i < 512; i++) {
    if (t > maxDistance) return null;
    if (y >= 0 && y < WORLD_HEIGHT) {
      const id = world.getBlock(x, y, z);
      if (id !== 0 && !getBlock(id).liquid) {
        return { x, y, z, nx, ny, nz, id, distance: t };
      }
    }
    if (tMaxX < tMaxY && tMaxX < tMaxZ) {
      t = tMaxX;
      tMaxX += tDeltaX;
      x += stepX;
      nx = -stepX;
      ny = 0;
      nz = 0;
    } else if (tMaxY < tMaxZ) {
      t = tMaxY;
      tMaxY += tDeltaY;
      y += stepY;
      nx = 0;
      ny = -stepY;
      nz = 0;
    } else {
      t = tMaxZ;
      tMaxZ += tDeltaZ;
      z += stepZ;
      nx = 0;
      ny = 0;
      nz = -stepZ;
    }
  }
  return null;
}
