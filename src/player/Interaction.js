// Interacción del jugador con el mundo: apuntar, romper, colocar y usar bloques.
import { REACH, SEA_LEVEL } from "../config.js";
import { raycastVoxel } from "../physics/Raycast.js";
import { getBlock } from "../blocks/BlockRegistry.js";
import { getItem } from "../items/ItemRegistry.js";
import { harvestInfo, rollBonusDrops } from "../items/harvest.js";
import { canAnchorAt, addRope } from "../gameplay/ropes.js";
import { canPlaceBlock } from "../gameplay/placement.js";
import { PULSE_BONUS, rollPulseExtraLoot } from "../gameplay/pulse.js";

// Bloques que el modo creativo de pruebas reparte en la barra rápida.
export const CREATIVE_KIT = [
  "grass_block",
  "dirt",
  "stone",
  "cobblestone",
  "sand",
  "log_oak",
  "planks_oak",
  "glass",
  "torch",
];

export class Interaction {
  constructor(game) {
    this.game = game;
    this.slot = 0;
    this.target = null;
    this.breaking = null;
    this.progress = 0;
    this.creative = false; // pruebas: rotura instantánea, bloques infinitos, sin desgaste
    this.fastBreak = false; // pruebas: rotura rápida sin ser creativo
    this.placeCooldown = 0;
    this.eatCooldown = 0;
    this.attackCd = 0;
    // Scratch reutilizado en el bucle caliente para evitar allocaciones.
    this._breakPos = { x: 0, y: 0, z: 0 };
    this._origin = { x: 0, y: 0, z: 0 };
    this._dir = { x: 0, y: 0, z: -1 };
    this._dropAt = [0, 0, 0];
    this._breakCache = null;
  }

  get inv() {
    return this.game.inventory;
  }
  get selectedStack() {
    return this.inv.slots[this.slot];
  }

  select(i) {
    this.slot = ((i % 9) + 9) % 9;
    this.game.hud.updateHotbar();
  }

  update(dt) {
    const g = this.game,
      p = g.player,
      inp = g.input,
      r = g.renderer;
    // Escuchar (Q): se sacrifica la acción por información
    if (g.listen?.active) {
      this.target = null;
      this.attackCd = Math.max(0, this.attackCd - dt);
      r.highlight.visible = false;
      g.hud.setVeinHealth?.("");
      this._stopBreaking();
      return;
    }
    this._tryEat(dt);
    this.attackCd = Math.max(0, this.attackCd - dt);
    const origin = p.eyePos(this._origin);
    const dir = p.lookDir(this._dir);
    const hit = raycastVoxel(g.world, origin, dir, REACH);
    const eh = g.entities.raycast(origin, dir, REACH);
    if (eh && (!hit || eh.distance < hit.distance)) {
      // Una criatura está antes que cualquier bloque: se ataca en lugar de picar
      this.target = null;
      r.highlight.visible = false;
      g.hud.setVeinHealth?.("");
      this._stopBreaking();
      if (inp.buttons.has(0) && this.attackCd <= 0) this._attack(eh.mob);
      return;
    }
    this.target = hit;
    if (!hit) {
      r.highlight.visible = false;
      g.hud.setVeinHealth?.("");
      this._stopBreaking();
      return;
    }
    r.highlight.visible = true;
    r.highlight.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
    const hitDef = getBlock(hit.id);
    if (hitDef.vein && !g.story?.flags.veta_vista)
      g.events.emit("veta_vista", { name: hitDef.name });
    g.hud.setVeinHealth?.(
      hitDef.name === "veta_lumita" ? (g.veinStatusText?.(hit) ?? "") : "",
    );

    // Romper (mantener clic izquierdo)
    if (inp.buttons.has(0)) {
      const same =
        this.breaking &&
        this.breaking.x === hit.x &&
        this.breaking.y === hit.y &&
        this.breaking.z === hit.z;
      if (!same) {
        if (!this.breaking) this.breaking = this._breakPos;
        this.breaking.x = hit.x;
        this.breaking.y = hit.y;
        this.breaking.z = hit.z;
        this.progress = 0;
        this._breakCache = null;
      }
      const stack = this.selectedStack;
      const stackId = stack?.id ?? null;
      const cached = this._breakCache;
      let info;
      if (
        cached &&
        cached.x === hit.x &&
        cached.y === hit.y &&
        cached.z === hit.z &&
        cached.slot === this.slot &&
        cached.stackId === stackId &&
        cached.creative === this.creative &&
        cached.fastBreak === this.fastBreak
      ) {
        info = cached.info;
      } else {
        info = harvestInfo(hitDef, stack);
        this._breakCache = {
          x: hit.x,
          y: hit.y,
          z: hit.z,
          slot: this.slot,
          stackId,
          creative: this.creative,
          fastBreak: this.fastBreak,
          info,
        };
      }
      const total = this.creative || this.fastBreak ? 0.2 : info.time;
      if (total !== Infinity) {
        const pulseSpeed = g.pulseActive?.() ? PULSE_BONUS.speed : 1;
        this.progress += (dt * pulseSpeed) / total;
        if (this.progress >= 1) {
          this._finishBreak(hit, hitDef, info);
        } else {
          r.crackMesh.position.set(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
          r.setCrackStage(Math.floor(this.progress * 4));
        }
      }
    } else {
      this._stopBreaking();
    }

    // Colocar o usar (clic derecho, con enfriamiento)
    this.placeCooldown = Math.max(0, this.placeCooldown - dt);
    if (inp.buttons.has(2) && this.placeCooldown === 0) {
      if (hitDef.interact && !inp.down("KeyC")) {
        this.placeCooldown = 0.5;
        this._interact(hitDef, hit);
      } else if (this.tryPlace(hit)) {
        this.placeCooldown = 0.22 / (g.pulseActive?.() ? PULSE_BONUS.speed : 1);
      }
    }
  }

  _finishBreak(hit, def, info) {
    const g = this.game;
    // El contenido de un horno o cofre pasa al inventario al romperlo
    const ent = g.blockEntities.remove(hit.x, hit.y, hit.z);
    const lightHere = g.world.getLight(hit.x, hit.y, hit.z);
    g.chunks.applyBlockChange(hit.x, hit.y, hit.z, 0);
    g.onBlockBroken(hit, def);
    g.onVeinBroken?.(hit, def);
    g.renderer.particles?.blockBurst(hit, def, "break");
    g.events.emit("bloque_roto", {
      name: def.name,
      sound: def.sound ?? "stone",
      ore: !!def.vein,
      x: hit.x,
      y: hit.y,
      z: hit.z,
      underground: hit.y < SEA_LEVEL,
      lit: (lightHere & 15) > 0,
    });
    const at = this._dropAt;
    at[0] = hit.x + 0.5;
    at[1] = hit.y + 0.5;
    at[2] = hit.z + 0.5;
    let full = false;
    if (ent) for (const s of ent.slots) if (s) full = this._give(s, at) || full;
    if (!this.creative) {
      if (info.canHarvest) {
        // Lista corta por rotura (no caliente por frame): se mantiene simple.
        const drops = [];
        if (def.drops && getItem(def.drops)) drops.push(def.drops);
        drops.push(...rollBonusDrops(def));
        if (
          g.pulseActive?.() &&
          drops.length > 0 &&
          rollPulseExtraLoot(Math.random)
        ) {
          drops.push(drops[0]);
        }
        for (const id of drops) {
          if (getItem(id)) full = this._give({ id, count: 1 }, at) || full;
        }
      }
      if (info.usesTool && this.inv.useTool(this.slot))
        g.hud.toast("Se rompió la herramienta");
      g.survival.addExhaustion(0.005);
    }
    if (full) g.hud.toast("Inventario lleno: el objeto cae al suelo");
    this._stopBreaking();
  }

  /** Da un objeto al inventario; lo que no cabe cae al suelo. Devuelve true si algo cayó. */
  _give(stack, at) {
    const left = this.inv.add(stack.id, stack.count, stack.dur);
    const taken = stack.count - left;
    if (taken > 0)
      this.game.events.emit("objeto_recogido", {
        id: stack.id,
        count: taken,
      });
    if (left <= 0) return false;
    this.game.entities.spawnItem(
      { ...stack, count: left },
      at[0],
      at[1],
      at[2],
    );
    return true;
  }

  /** Golpe cuerpo a cuerpo: el daño depende de la herramienta que sostienes. */
  _attack(mob) {
    const g = this.game,
      p = g.player;
    if (mob.surrendered) {
      g.onGuardianTalk?.(mob);
      return;
    }
    const stack = this.selectedStack;
    const tool = stack ? getItem(stack.id)?.tool : null;
    this.attackCd = 0.45;
    const died = g.entities.damageMob(mob, tool?.damage ?? 1, p.pos, 6.5);
    g.audio?.playMob(mob.typeId, died ? "die" : "hurt", mob.pos);
    g.renderer.particles?.hitBurst(mob.pos, died ? 0xb86a58 : 0xe2d5c0);
    if (died) {
      if (mob.guardian) {
        g.onGuardianSurrender?.(mob);
      } else {
        g.events.emit("criatura_muerta", { mob: mob.typeId });
        if (mob.fertilized)
          g.events.emit("veta_fertilizada", {
            vein: mob.fertilized.vein,
            added: mob.fertilized.added,
          });
      }
    }
    if (!this.creative) {
      if (tool) {
        const wear = tool.type === "sword" ? 1 : 2;
        for (let k = 0; k < wear; k++)
          if (this.inv.useTool(this.slot)) {
            g.hud.toast("Se rompió la herramienta");
            break;
          }
      }
      g.survival.addExhaustion(0.1);
    }
  }

  _interact(def, hit) {
    const g = this.game;
    if (def.interact === "banco_de_trabajo") g.openInventory(3);
    else if (def.interact === "furnace" || def.interact === "chest") {
      g.openContainer(
        g.blockEntities.getOrCreate(hit.x, hit.y, hit.z, def.interact),
      );
    } else if (def.interact === "faro") g.useFaro(hit, def);
    else if (def.interact === "cama") g.useBed(hit);
    else if (def.interact === "altar_menor" || def.interact === "altar_mayor")
      g.useAltar(def.interact);
    else if (def.interact === "altar_guardian") g.useGuardianAltar(hit, def);
    else if (def.interact === "altar_del_latido") g.useAltarDelLatido(hit, def);
    else if (def.interact === "yunque_de_vetas") g.useYunque();
  }

  /** Clic derecho con comida en la mano. */
  _tryEat(dt) {
    this.eatCooldown = Math.max(0, this.eatCooldown - dt);
    if (this.eatCooldown > 0 || !this.game.input.buttons.has(2)) return;
    const stack = this.selectedStack;
    const food = stack && getItem(stack.id)?.food;
    if (!food) return;
    this.eatCooldown = 0.8;
    if (this.game.survival.eat(food)) {
      this.game.audio?.play("eat");
      if (!this.creative) this.inv.take(this.slot, 1);
    } else this.game.hud.toast("No tienes hambre");
  }

  _stopBreaking() {
    if (!this.breaking && this.progress === 0) return;
    this.breaking = null;
    this.progress = 0;
    this._breakCache = null;
    this.game.renderer.setCrackStage(-1);
  }

  tryPlace(hit) {
    const g = this.game,
      p = g.player;
    const stack = this.selectedStack;
    const item = stack ? getItem(stack.id) : null;
    if (!item) return false;
    if (item.rope) return this._placeRope(item, hit);
    if (item.block == null) return false;
    const x = hit.x + hit.nx,
      y = hit.y + hit.ny,
      z = hit.z + hit.nz;
    const def = getBlock(item.block);
    if (!canPlaceBlock(g.world, x, y, z, def)) return false;
    if (def.collision !== false) {
      const hw = p.width / 2;
      const overlaps =
        x < p.pos.x + hw &&
        x + 1 > p.pos.x - hw &&
        y < p.pos.y + p.height &&
        y + 1 > p.pos.y &&
        z < p.pos.z + hw &&
        z + 1 > p.pos.z - hw;
      if (overlaps) return false;
    }
    if (!g.chunks.applyBlockChange(x, y, z, item.block)) return false;
    g.onBlockPlaced(x, y, z, def);
    g.renderer.particles?.blockBurst({ x, y, z }, def, "place");
    g.events.emit("bloque_colocado", {
      name: def.name,
      sound: def.sound ?? "stone",
      x,
      y,
      z,
      underground: y < SEA_LEVEL,
    });
    if (!this.creative) this.inv.take(this.slot, 1);
    return true;
  }

  /** Coloca un anclaje de cuerda sobre un bloque firme. */
  _placeRope(item, hit) {
    const g = this.game;
    const x = hit.x + hit.nx,
      y = hit.y + hit.ny,
      z = hit.z + hit.nz;
    if (!canAnchorAt(g.world, x, y, z)) {
      g.hud.toast("La cuerda necesita un bloque firme debajo");
      return false;
    }
    const blockId = item.rope.block;
    if (blockId == null || !g.chunks.applyBlockChange(x, y, z, blockId))
      return false;
    addRope(g.story, { x, y, z }, item.rope.uses);
    g.events.emit("cuerda_anclada", { x, y, z });
    g.hud.toast("Cuerda anclada · desciende con seguridad");
    if (!this.creative) this.inv.take(this.slot, 1);
    return true;
  }

  /** Clic central: en creativo copia el bloque; si no, selecciona uno igual de la barra rápida. */
  pick() {
    if (!this.target) return;
    const name = getBlock(this.target.id).name;
    if (!getItem(name)) return;
    if (this.creative) {
      this.inv.slots[this.slot] = this.inv.newStack(name, 64);
      this.inv._changed();
      return;
    }
    const i = this.inv.slots.slice(0, 9).findIndex((s) => s && s.id === name);
    if (i >= 0) this.select(i);
  }
}
