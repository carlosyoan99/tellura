// Renderizador Three.js: escena, cámara, cielo, materiales y geometrías de chunk.
import * as THREE from "three";
import { Sky } from "./Sky.js";
import { createAtlasTexture, createChunkMaterials } from "./materials.js";
import { TEXTURE_COUNT } from "../textures/TextureList.js";
import { Particles } from "./Particles.js";
import { GlowLayer } from "./GlowLayer.js";

export class Renderer {
  constructor(canvas, atlasCanvas, settings) {
    this.canvas = canvas;
    this.settings = settings;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: settings.get("antialias"),
      powerPreference: "high-performance",
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight, false);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.autoClear = true;

    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      settings.get("fov"),
      window.innerWidth / window.innerHeight,
      0.08,
      1000,
    );
    this.camera.rotation.order = "YXZ";

    this.atlasCanvas = atlasCanvas;
    this.atlasTexture = createAtlasTexture(atlasCanvas);
    this.materials = createChunkMaterials(this.atlasTexture);
    this.sky = new Sky(this.scene);
    this.particles = new Particles(this.scene);
    this.glows = new GlowLayer(this.scene);
    this._forward = new THREE.Vector3();
    this._lastUnderwater = false;

    // Resaltado del bloque apuntado
    const box = new THREE.BoxGeometry(1.002, 1.002, 1.002);
    const edges = new THREE.EdgesGeometry(box);
    this.highlight = new THREE.LineSegments(
      edges,
      new THREE.LineBasicMaterial({
        color: 0x000000,
        transparent: true,
        opacity: 0.55,
        depthTest: true,
      }),
    );
    this.highlight.visible = false;
    this.highlight.renderOrder = 5;
    this.scene.add(this.highlight);

    // Grieta de minado (overlay) — texturas cacheadas por etapa.
    this._crackTextures = [null, null, null, null];
    this.crackMat = new THREE.MeshBasicMaterial({
      map: this._crackTexture(atlasCanvas, 0),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    this.crackMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.003, 1.003, 1.003),
      this.crackMat,
    );
    this.crackMesh.visible = false;
    this.crackMesh.renderOrder = 6;
    this.scene.add(this.crackMesh);

    this._fogColor = new THREE.Color();
    this._waterFog = new THREE.Color("#1d4e89");
    this._warmTint = new THREE.Color("#ffcf8a");
    this._coolTint = new THREE.Color("#d7ecff");

    window.addEventListener("resize", () => this.resize());
    this.resize();
  }

  _crackTexture(atlasCanvas, stage) {
    const s = Math.max(0, Math.min(3, stage | 0));
    const cached = this._crackTextures?.[s];
    if (cached) return cached;
    const c = document.createElement("canvas");
    c.width = 16;
    c.height = 16;
    const ctx = c.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    // tiles crack_0..3 están al final de la lista
    const i = TEXTURE_COUNT - 4 + s;
    const col = i % 16,
      row = Math.floor(i / 16);
    ctx.drawImage(atlasCanvas, col * 16, row * 16, 16, 16, 0, 0, 16, 16);
    const tex = new THREE.CanvasTexture(c);
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    if (this._crackTextures) this._crackTextures[s] = tex;
    return tex;
  }

  setCrackStage(stage) {
    if (stage < 0) {
      this.crackMesh.visible = false;
      return;
    }
    const s = Math.min(3, stage | 0);
    const tex = this._crackTexture(this.atlasCanvas, s);
    if (this.crackMat.map !== tex) {
      this.crackMat.map = tex;
      this.crackMat.needsUpdate = true;
    }
    this.crackMesh.visible = true;
  }

  resize() {
    const w = window.innerWidth,
      h = window.innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  setFov(fov) {
    this.camera.fov = fov;
    this.camera.updateProjectionMatrix();
  }

  /** Crea las mallas Three.js de un chunk a partir del resultado del mesher. */
  createChunkMeshes(meshData, cx, cz, parent) {
    const result = { solid: null, water: null };
    for (const layer of ["solid", "water"]) {
      const data = meshData[layer];
      if (!data || data.indices.length === 0) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute(
        "position",
        new THREE.BufferAttribute(data.positions, 3),
      );
      geo.setAttribute("uv", new THREE.BufferAttribute(data.uvs, 2));
      geo.setAttribute("aLight", new THREE.BufferAttribute(data.light, 3));
      geo.setAttribute("aTint", new THREE.BufferAttribute(data.tint, 3));
      if (data.tile) {
        geo.setAttribute("aTile", new THREE.BufferAttribute(data.tile, 4));
      }
      if (data.normals) {
        geo.setAttribute("aNormal", new THREE.BufferAttribute(data.normals, 3));
      }
      geo.setIndex(new THREE.BufferAttribute(data.indices, 1));
      geo.computeBoundingSphere();
      const mat =
        layer === "water" ? this.materials.water : this.materials.solid;
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx * 16, 0, cz * 16);
      mesh.matrixAutoUpdate = false;
      mesh.updateMatrix();
      mesh.layers.set(layer === "water" ? 1 : 0);
      if (layer === "water") mesh.renderOrder = 2;
      parent.add(mesh);
      result[layer] = mesh;
    }
    return result;
  }

  disposeMesh(mesh) {
    if (!mesh) return;
    mesh.parent?.remove(mesh);
    mesh.geometry?.dispose();
  }

  /** Renderiza un frame. */
  render(dt, time, opts = {}) {
    const cam = this.camera;
    const sky = this.sky;
    const u = this.materials.solid.uniforms;
    this.particles?.update(dt);

    const underwater = !!opts.underwater;
    if (underwater) {
      sky.setUnderwaterColor(this._waterFog);
      u.uFogColor.value.copy(this._waterFog);
      u.uSunFogColor.value.copy(this._waterFog);
      u.uSunFogStrength.value = 0;
      u.uSunStrength.value = 0;
      u.uMoonStrength.value = 0;
      u.uFogNear.value = 1.0;
      u.uFogFar.value = 22.0;
    } else {
      sky.update(cam.position, time);
      u.uFogColor.value.copy(sky.fogColor);
      u.uSunFogColor.value.copy(sky.sunFogColor);
      u.uSunFogStrength.value = sky.sunFogStrength;
      u.uSunDir.value.copy(sky.sunDir);
      u.uSunColor.value.copy(sky.sunColor).lerp(this._warmTint, 0.12);
      u.uSunStrength.value = sky.sunStrength * 1.05;
      u.uMoonColor.value.copy(sky.moonColor).lerp(this._coolTint, 0.06);
      u.uMoonStrength.value = sky.moonStrength;
      u.uNightAmbient.value.copy(sky.nightAmbient).lerp(this._warmTint, 0.05);
      const rd = opts.renderDistance ?? 6;
      let far = Math.max(24, rd * 16 - 2);
      let near = far * 0.62;
      const w = sky.weather;
      if (w === "fog") {
        far *= 0.55;
        near = far * 0.25;
      } else if (w === "rain") {
        far *= 0.82;
        near = far * 0.45;
      } else if (w === "snow") {
        far *= 0.75;
        near = far * 0.4;
      }
      u.uFogNear.value = near;
      u.uFogFar.value = far;
    }
    u.uDay.value = sky.daylight;
    u.uTime.value = time;
    u.uSkyColor.value.copy(sky.lightColor);
    const held = Math.max(0, Math.min(1, Number(opts.heldLight) || 0));
    u.uHeld.value = held;
    // La luz en mano se sitúa un poco por delante de la cámara.
    cam.getWorldDirection(this._forward);
    u.uHeldPos.value.copy(cam.position).addScaledVector(this._forward, 0.75);
    u.uHeldPos.value.y -= 0.2;
    if (this.glows.group.visible !== !underwater) {
      this.glows.group.visible = !underwater;
    }
    this.glows.sync(opts.world ?? null, cam.position, dt, time);

    this.renderer.render(this.scene, cam);
  }
}
