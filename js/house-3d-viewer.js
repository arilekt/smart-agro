/**
 * house-3d-viewer.js — Studio-Grade Interactive 360° 3D Architectural Viewer (Three.js / WebGL)
 * Zero runtime token cost; ~3-5k triangles + 512px procedural PBR maps (60fps desktop & mobile).
 * Real 1:1m Pink Zone orientation:
 *   +X = East (Highway 2091 + Gravel Parking Court)
 *   -X = West (5m-deep Farm Pond + 6-8m Setback + Lakeside Outdoor Deck)
 *   -Z = North (Private 2-Bedroom Residence Wing)
 *   +Z = South (220V Processing Workshop + Concrete Solar Battery Room + Farm Access Road)
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

function makeCanvasTex(w, h, drawFn, repeatX = 1, repeatY = 1, isColor = true) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  drawFn(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  if (isColor) tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

export class House3DViewer {
  constructor(containerEl) {
    this.container = containerEl;
    this.optionId = 'opt4';
    this.cutawayLevel = 0; // 0 = full building, 1 = roof off (2F interior for opt1 / 1F interior for opt2-4), 2 = 2F off (1F interior for opt1)
    this.autoRotate = false;
    this.sunHour = 16.0;
    this.rafId = null;
    this.camAnim = null;
    this.waterMesh = null;
    this.waterTex = null;
    this.waterBump = null;
    this.buildingGroup = null;
    this.roofGroup = null;
    this.floor2Group = null;
    this.clock = new THREE.Clock();

    this._initScene();
    this._buildTexturesAndMaterials();
    this._buildSkyAndEnvironment();
    this._buildSiteEnvironment();
    this.setOption(this.optionId);
    this.setSunHour(this.sunHour);
    this._bindResize();
    this._animate();
  }

  _initScene() {
    const w = this.container.clientWidth || 900;
    const h = this.container.clientHeight || 520;

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0xebe3d3, 0.0048);

    this.camera = new THREE.PerspectiveCamera(38, w / h, 0.2, 340);
    this.camera.position.set(19.5, 5.4, 13.5);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.14;
    this.container.appendChild(this.renderer.domElement);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.055;
    this.controls.autoRotateSpeed = 0.85;
    this.controls.maxPolarAngle = Math.PI / 2 - 0.025;
    this.controls.minDistance = 5.5;
    this.controls.maxDistance = 85;
    this.controls.target.set(0, 2.2, 0.2);
    this.controls.addEventListener('start', () => { this.camAnim = null; });

    this.hemiLight = new THREE.HemisphereLight(0xfff4e0, 0x7b8b68, 1.08);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffe6bd, 2.3);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.width = 2048;
    this.sunLight.shadow.mapSize.height = 2048;
    this.sunLight.shadow.camera.near = 2;
    this.sunLight.shadow.camera.far = 155;
    const d = 42;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.0004;
    this.sunLight.shadow.normalBias = 0.025;
    this.scene.add(this.sunLight);
  }

  _buildSkyAndEnvironment() {
    const skyTex = makeCanvasTex(512, 256, (ctx, w, h) => {
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0.0, '#628bb5');
      grad.addColorStop(0.32, '#9ebbd4');
      grad.addColorStop(0.5, '#f4e2c5');
      grad.addColorStop(0.6, '#e6cfb1');
      grad.addColorStop(1.0, '#75855e');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      // Soft wispy golden clouds
      ctx.fillStyle = 'rgba(255,248,235,0.22)';
      for (let i = 0; i < 12; i++) {
        ctx.beginPath();
        ctx.ellipse((i * 47 + 30) % w, 72 + (i % 4) * 14, 48 + (i % 3) * 20, 9 + (i % 2) * 5, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }, 1, 1, true);

    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(170, 32, 20), skyMat);
    this.scene.add(this.skyDome);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envScene = new THREE.Scene();
    envScene.add(new THREE.Mesh(new THREE.SphereGeometry(30, 16, 12), skyMat));
    this.scene.environment = pmrem.fromScene(envScene).texture;
    this.scene.environmentIntensity = 0.72;
    pmrem.dispose();
  }

  _buildTexturesAndMaterials() {
    // 1. Standing-seam charcoal metal roof (color + bump)
    const roofTex = makeCanvasTex(512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#3c434d';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 32) {
        ctx.fillStyle = '#22272e';
        ctx.fillRect(x, 0, 4, h);
        ctx.fillStyle = '#5a6573';
        ctx.fillRect(x + 4, 0, 3, h);
        ctx.fillStyle = 'rgba(255,255,255,0.03)';
        ctx.fillRect(x + 12, 0, 14, h);
      }
    }, 6, 2);
    const roofBump = makeCanvasTex(512, 256, (ctx, w, h) => {
      ctx.fillStyle = '#606060';
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 32) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(x, 0, 5, h);
        ctx.fillStyle = '#202020';
        ctx.fillRect(x + 5, 0, 2, h);
      }
    }, 6, 2, false);

    // 2. Horizontal warm teak/cedar wood planks (color + bump)
    const woodTex = makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#a86e3e';
      ctx.fillRect(0, 0, w, h);
      const plankH = 42;
      const shades = ['#9f6536', '#b17746', '#a46b3c', '#985f31', '#b67d4d'];
      for (let y = 0, idx = 0; y < h; y += plankH, idx++) {
        ctx.fillStyle = shades[idx % shades.length];
        ctx.fillRect(0, y, w, plankH - 3);
        ctx.fillStyle = 'rgba(60,30,10,0.12)';
        for (let g = 0; g < 8; g++) {
          ctx.fillRect(0, y + 4 + g * 4.5, w, 1.2);
        }
        ctx.fillStyle = '#502e14';
        ctx.fillRect(0, y + plankH - 3, w, 3);
      }
    }, 2, 2);
    const woodBump = makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#b0b0b0';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 42) {
        ctx.fillStyle = '#181818';
        ctx.fillRect(0, y + 39, w, 3);
      }
    }, 2, 2, false);

    // 3. Textured warm off-white plaster (color + bump)
    const plasterTex = makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#f3efe7';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) {
        const x = Math.random() * w, y = Math.random() * h;
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(175,165,150,0.12)' : 'rgba(255,255,255,0.2)';
        ctx.fillRect(x, y, 2.5, 2.5);
      }
    }, 3, 2);
    const plasterBump = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 5000; i++) {
        const v = 105 + Math.floor(Math.random() * 45);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    }, 4, 3, false);

    // 4. Raw architectural concrete with formwork seams & tie-holes
    const concreteTex = makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#999c98';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 10000; i++) {
        const x = Math.random() * w, y = Math.random() * h;
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(55,60,58,0.12)' : 'rgba(235,238,232,0.13)';
        ctx.fillRect(x, y, 3, 2.5);
      }
      ctx.strokeStyle = 'rgba(60,64,62,0.28)';
      ctx.lineWidth = 3;
      ctx.strokeRect(2, 2, w - 4, h / 2 - 2);
      ctx.strokeRect(2, h / 2, w - 4, h / 2 - 2);
      // Formwork tie-rod dots
      ctx.fillStyle = 'rgba(50,54,52,0.45)';
      [[64, 64], [448, 64], [64, 192], [448, 192], [64, 320], [448, 320], [64, 448], [448, 448]].forEach(([dx, dy]) => {
        ctx.beginPath(); ctx.arc(dx, dy, 4, 0, Math.PI * 2); ctx.fill();
      });
    }, 2, 2);

    // 5. Compacted gravel pebbles (color + bump)
    const gravelTex = makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#b9a78d';
      ctx.fillRect(0, 0, w, h);
      const cols = ['#d4c5af', '#9d8a71', '#82715a', '#cbb9a0', '#a9977f', '#dfd2be'];
      for (let i = 0; i < 12000; i++) {
        ctx.fillStyle = cols[i % cols.length];
        ctx.fillRect(Math.random() * w, Math.random() * h, 3, 2.5);
      }
    }, 10, 12);
    const gravelBump = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#707070';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 6000; i++) {
        const v = 70 + Math.floor(Math.random() * 140);
        ctx.fillStyle = `rgb(${v},${v},${v})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2.5, 2.5);
      }
    }, 12, 14, false);

    // 6. Natural meadow grass
    const grassTex = makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#6f874a';
      ctx.fillRect(0, 0, w, h);
      const cols = ['#7f9856', '#5f763e', '#8aa05e', '#566c37', '#748d4d'];
      for (let i = 0; i < 14000; i++) {
        ctx.fillStyle = cols[i % cols.length];
        ctx.fillRect(Math.random() * w, Math.random() * h, 3, 3);
      }
    }, 24, 24);

    // 7. Monocrystalline black solar cell grid
    const solarTex = makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#131d2d';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      for (let x = 0; x <= w; x += 42.66) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
      for (let y = 0; y <= h; y += 85.33) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 6;
      ctx.strokeRect(3, 3, w - 6, h - 6);
    }, 1, 1);

    // 8. Rippled pond water (color + bump)
    this.waterTex = makeCanvasTex(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#406156';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 8) {
        ctx.fillStyle = y % 16 === 0 ? 'rgba(220,235,222,0.12)' : 'rgba(24,46,40,0.14)';
        ctx.fillRect(0, y, w, 2.5);
      }
    }, 6, 10);
    this.waterBump = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, w, h);
      for (let y = 0; y < h; y += 6) {
        ctx.fillStyle = y % 12 === 0 ? '#c8c8c8' : '#404040';
        ctx.fillRect(0, y, w, 2);
      }
    }, 8, 12, false);

    // 9. Asphalt road
    const asphaltTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#4a5159';
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4500; i++) {
        ctx.fillStyle = Math.random() > 0.5 ? 'rgba(255,255,255,0.06)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
    }, 2, 24);

    this.mat = {
      grass: new THREE.MeshStandardMaterial({ map: grassTex, roughness: 0.96 }),
      grassBank: new THREE.MeshStandardMaterial({ color: 0x5c723e, roughness: 0.95 }),
      gravel: new THREE.MeshStandardMaterial({ map: gravelTex, bumpMap: gravelBump, bumpScale: 0.04, roughness: 0.94 }),
      dirtRoad: new THREE.MeshStandardMaterial({ color: 0xb08a68, roughness: 0.96 }),
      asphalt: new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.88 }),
      roadYellow: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.7 }),
      roadWhite: new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.75 }),
      water: new THREE.MeshStandardMaterial({
        map: this.waterTex,
        bumpMap: this.waterBump,
        bumpScale: 0.05,
        color: 0x628277,
        roughness: 0.12,
        metalness: 0.48,
        transparent: true,
        opacity: 0.93
      }),
      plaster: new THREE.MeshStandardMaterial({ map: plasterTex, bumpMap: plasterBump, bumpScale: 0.015, roughness: 0.86 }),
      rawConcrete: new THREE.MeshStandardMaterial({ map: concreteTex, bumpMap: plasterBump, bumpScale: 0.025, roughness: 0.88 }),
      darkConcrete: new THREE.MeshStandardMaterial({ color: 0x565c60, roughness: 0.9 }),
      wood: new THREE.MeshStandardMaterial({ map: woodTex, bumpMap: woodBump, bumpScale: 0.03, roughness: 0.66 }),
      woodDark: new THREE.MeshStandardMaterial({ color: 0x683f20, roughness: 0.72 }),
      deckWood: new THREE.MeshStandardMaterial({ map: woodTex, bumpMap: woodBump, bumpScale: 0.025, color: 0xc99c6b, roughness: 0.7 }),
      roofMetal: new THREE.MeshStandardMaterial({ map: roofTex, bumpMap: roofBump, bumpScale: 0.045, roughness: 0.4, metalness: 0.5 }),
      steelBlack: new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.42, metalness: 0.58 }),
      glass: new THREE.MeshPhysicalMaterial({
        color: 0xdbeafe,
        roughness: 0.06,
        metalness: 0.12,
        transmission: 0.55,
        transparent: true,
        opacity: 0.5
      }),
      solar: new THREE.MeshStandardMaterial({ map: solarTex, roughness: 0.22, metalness: 0.68 }),
      umbrella: new THREE.MeshStandardMaterial({ color: 0xf7f1e3, roughness: 0.84, side: THREE.DoubleSide }),
      rattan: new THREE.MeshStandardMaterial({ color: 0xc99b63, roughness: 0.78 }),
      terracotta: new THREE.MeshStandardMaterial({ color: 0xb05f3c, roughness: 0.85 }),
      chalkboard: new THREE.MeshStandardMaterial({ color: 0x222629, roughness: 0.9 }),
      floorTile: new THREE.MeshStandardMaterial({ color: 0xe3dcd1, roughness: 0.68 }),
      workshopFloor: new THREE.MeshStandardMaterial({ color: 0xd4dae0, roughness: 0.48 }),
      bedSheet: new THREE.MeshStandardMaterial({ color: 0xfcfbf5, roughness: 0.9 }),
      pillow: new THREE.MeshStandardMaterial({ color: 0x3b6e56, roughness: 0.85 }),
      stainless: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.82 }),
      batteryRack: new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.38, metalness: 0.55 }),
      batteryLed: new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 1.1 }),
      warmGlow: new THREE.MeshStandardMaterial({ color: 0xfff3b0, emissive: 0xf59e0b, emissiveIntensity: 2.0 }),
      pendantLamp: new THREE.MeshStandardMaterial({ color: 0xd9a05b, emissive: 0xf59e0b, emissiveIntensity: 0.65, roughness: 0.7 }),
      foliage1: new THREE.MeshStandardMaterial({ color: 0x456b34, roughness: 0.88 }),
      foliage2: new THREE.MeshStandardMaterial({ color: 0x577e41, roughness: 0.88 }),
      foliage3: new THREE.MeshStandardMaterial({ color: 0x365728, roughness: 0.9 }),
      bananaLeaf: new THREE.MeshStandardMaterial({ color: 0x628c3a, roughness: 0.75, side: THREE.DoubleSide }),
      shrub: new THREE.MeshStandardMaterial({ color: 0x5a7e3d, roughness: 0.88 }),
      trunk: new THREE.MeshStandardMaterial({ color: 0x5c4430, roughness: 0.95 })
    };
  }

  _box(w, h, d, mat, x = 0, y = 0, z = 0, cast = true, receive = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    mesh.position.set(x, y, z);
    mesh.castShadow = cast;
    mesh.receiveShadow = receive;
    return mesh;
  }

  _addTree(parent, x, z, scale = 1.0, isRainTree = false) {
    const g = new THREE.Group();
    const trunkH = (isRainTree ? 4.0 : 2.8) * scale;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14 * scale, 0.28 * scale, trunkH, 8), this.mat.trunk);
    trunk.position.y = trunkH / 2;
    trunk.castShadow = true;
    g.add(trunk);

    const branches = isRainTree
      ? [[1.8, 1.0, 0.95], [-1.85, 0.95, 0.85], [0.35, 1.05, -1.75], [-1.0, 1.1, -1.2], [1.2, 0.9, -1.1]]
      : [[0.85, 0.9, 0.6], [-0.85, 0.85, -0.55], [0.2, 1.0, -0.75]];

    branches.forEach(([bx, by, bz], bi) => {
      const len = Math.hypot(bx, by, bz) * scale;
      const br = new THREE.Mesh(new THREE.CylinderGeometry(0.055 * scale, 0.11 * scale, len, 6), this.mat.trunk);
      br.position.set(bx * 0.5 * scale, trunkH + by * 0.45 * scale, bz * 0.5 * scale);
      br.lookAt(bx * scale, trunkH + by * scale, bz * scale);
      br.rotateX(Math.PI / 2);
      br.castShadow = true;
      g.add(br);

      const mats = [this.mat.foliage1, this.mat.foliage2, this.mat.foliage3];
      for (let k = 0; k < 5; k++) {
        const ang = (k / 5) * Math.PI * 2 + bi * 0.8;
        const spread = (isRainTree ? 1.55 : 0.9) * scale;
        const r = (isRainTree ? 1.1 : 0.82) * scale * (0.7 + (k % 3) * 0.18);
        const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), mats[(bi + k) % 3]);
        tuft.scale.set(1.3, 0.52, 1.2);
        tuft.position.set(
          bx * scale + Math.cos(ang) * spread * 0.58,
          trunkH + by * scale + (k % 2) * 0.42 * scale,
          bz * scale + Math.sin(ang) * spread * 0.58
        );
        tuft.castShadow = true;
        tuft.receiveShadow = true;
        g.add(tuft);
      }
    });

    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry((isRainTree ? 2.0 : 1.2) * scale, 1), this.mat.foliage2);
    crown.scale.set(1.35, 0.5, 1.25);
    crown.position.set(0, trunkH + (isRainTree ? 1.45 : 1.1) * scale, 0);
    crown.castShadow = true;
    crown.receiveShadow = true;
    g.add(crown);

    g.position.set(x, 0, z);
    parent.add(g);
  }

  _addBananaPlant(parent, x, z, scale = 1.0) {
    const g = new THREE.Group();
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.1 * scale, 0.14 * scale, 1.9 * scale, 6), this.mat.bananaLeaf);
    stem.position.y = 0.95 * scale;
    stem.castShadow = true;
    g.add(stem);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2;
      const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.45 * scale, 0.03, 1.65 * scale), this.mat.bananaLeaf);
      leaf.position.set(Math.sin(ang) * 0.72 * scale, 1.95 * scale, Math.cos(ang) * 0.72 * scale);
      leaf.rotation.y = ang;
      leaf.rotation.x = 0.35 + (i % 2) * 0.18;
      leaf.castShadow = true;
      g.add(leaf);
    }
    g.position.set(x, 0, z);
    parent.add(g);
  }

  _addPottedPlant(parent, x, y, z) {
    const g = new THREE.Group();
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.38, 10), this.mat.terracotta);
    pot.position.y = 0.19;
    pot.castShadow = true;
    g.add(pot);
    for (let i = 0; i < 4; i++) {
      const tuft = new THREE.Mesh(new THREE.IcosahedronGeometry(0.22, 1), i % 2 === 0 ? this.mat.foliage2 : this.mat.shrub);
      tuft.scale.set(1.0, 1.35, 1.0);
      tuft.position.set(Math.cos(i * 1.6) * 0.12, 0.52 + (i % 2) * 0.12, Math.sin(i * 1.6) * 0.12);
      tuft.castShadow = true;
      g.add(tuft);
    }
    g.position.set(x, y, z);
    parent.add(g);
  }

  _addShrubCluster(parent, x, z, count = 5) {
    for (let i = 0; i < count; i++) {
      const m = new THREE.Mesh(
        new THREE.IcosahedronGeometry(0.32 + (i % 3) * 0.15, 1),
        i % 2 === 0 ? this.mat.shrub : this.mat.foliage2
      );
      m.scale.set(1.2, 0.75, 1.15);
      m.position.set(x + Math.cos(i * 1.8) * 0.5, 0.25, z + Math.sin(i * 1.8) * 0.5);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
    }
  }

  _addFramedWindow(parent, x, y, z, w, h, rotY = 0, panels = 2) {
    const g = new THREE.Group();
    const f = 0.06;
    g.add(this._box(w, f, 0.13, this.mat.steelBlack, 0, h / 2 - f / 2, 0));
    g.add(this._box(w, f, 0.13, this.mat.steelBlack, 0, -h / 2 + f / 2, 0));
    for (let i = 0; i <= panels; i++) {
      const px = -w / 2 + (w / panels) * i;
      g.add(this._box(f, h, 0.13, this.mat.steelBlack, px, 0, 0));
    }
    g.add(this._box(w - f, h - f, 0.04, this.mat.glass, 0, 0, 0, false, false));
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    parent.add(g);
  }

  _addLouverGrille(parent, x, y, z, w, h, rotY = 0, blades = 7) {
    const g = new THREE.Group();
    g.add(this._box(w, 0.06, 0.15, this.mat.steelBlack, 0, h / 2, 0));
    g.add(this._box(w, 0.06, 0.15, this.mat.steelBlack, 0, -h / 2, 0));
    g.add(this._box(0.06, h, 0.15, this.mat.steelBlack, -w / 2, 0, 0));
    g.add(this._box(0.06, h, 0.15, this.mat.steelBlack, w / 2, 0, 0));
    for (let i = 0; i < blades; i++) {
      const by = -h / 2 + ((i + 0.5) / blades) * h;
      const blade = this._box(w - 0.06, 0.03, 0.12, this.mat.steelBlack, 0, by, 0);
      blade.rotation.x = 0.45;
      g.add(blade);
    }
    g.position.set(x, y, z);
    g.rotation.y = rotY;
    parent.add(g);
  }

  _addCafeTableSet(parent, x, y, z, withUmbrella = false) {
    const g = new THREE.Group();
    // Table top + steel pedestal
    g.add(this._box(1.05, 0.06, 1.05, this.mat.wood, 0, 0.76, 0));
    g.add(this._box(0.09, 0.72, 0.09, this.mat.steelBlack, 0, 0.38, 0));
    g.add(this._box(0.5, 0.04, 0.5, this.mat.steelBlack, 0, 0.02, 0));
    // 2 Rattan chairs with backrests
    [-0.78, 0.78].forEach((cx, ci) => {
      g.add(this._box(0.48, 0.06, 0.48, this.mat.rattan, cx, 0.46, 0));
      g.add(this._box(0.06, 0.44, 0.48, this.mat.rattan, cx + (ci === 0 ? -0.22 : 0.22), 0.7, 0));
      [[-0.18, -0.18], [0.18, -0.18], [-0.18, 0.18], [0.18, 0.18]].forEach(([lx, lz]) => {
        g.add(this._box(0.04, 0.44, 0.04, this.mat.woodDark, cx + lx, 0.22, lz));
      });
    });
    if (withUmbrella) {
      g.add(this._box(0.06, 2.45, 0.06, this.mat.woodDark, 0, 1.24, 0));
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.46, 8), this.mat.umbrella);
      cone.position.set(0, 2.52, 0);
      cone.castShadow = true;
      g.add(cone);
    }
    g.position.set(x, y, z);
    parent.add(g);
  }

  _addCar(parent, x, z, rotY, bodyColor, isPickup = false) {
    const g = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.28, metalness: 0.48 });
    const w = 1.84, len = isPickup ? 4.9 : 4.25;
    g.add(this._box(w, 0.62, len, bodyMat, 0, 0.62, 0));
    if (isPickup) {
      g.add(this._box(w - 0.14, 0.6, 2.08, bodyMat, 0, 1.2, -0.48));
      g.add(this._box(w - 0.24, 0.46, 1.92, this.mat.glass, 0, 1.2, -0.48, false, false));
      g.add(this._box(w - 0.18, 0.1, 1.85, this.mat.steelBlack, 0, 0.92, 1.4));
    } else {
      g.add(this._box(w - 0.16, 0.54, 2.15, bodyMat, 0, 1.18, -0.1));
      g.add(this._box(w - 0.26, 0.42, 1.98, this.mat.glass, 0, 1.18, -0.1, false, false));
    }
    // Headlights & taillights
    g.add(this._box(0.32, 0.14, 0.06, this.mat.roadWhite, -0.62, 0.72, -len / 2 - 0.01, false, false));
    g.add(this._box(0.32, 0.14, 0.06, this.mat.roadWhite, 0.62, 0.72, -len / 2 - 0.01, false, false));
    const wheelGeo = new THREE.CylinderGeometry(0.33, 0.33, 0.24, 14);
    wheelGeo.rotateZ(Math.PI / 2);
    [[-0.86, -1.32], [0.86, -1.32], [-0.86, 1.32], [0.86, 1.32]].forEach(([wx, wz]) => {
      const wh = new THREE.Mesh(wheelGeo, this.mat.steelBlack);
      wh.position.set(wx, 0.33, wz);
      wh.castShadow = true;
      g.add(wh);
    });
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    parent.add(g);
  }

  _buildSiteEnvironment() {
    const site = new THREE.Group();

    // Natural meadow grass ground
    site.add(this._box(200, 0.4, 200, this.mat.grass, 0, -0.2, 0, false, true));

    // 5m-deep Rectangular Farm Pond on the WEST
    site.add(this._box(27.8, 0.12, 48.2, this.mat.grassBank, -24.5, -0.02, -1, false, true));
    this.waterMesh = this._box(25.6, 0.18, 45.6, this.mat.water, -24.5, 0.01, -1, false, true);
    site.add(this.waterMesh);

    // Highway 2091 on the EAST
    site.add(this._box(8.6, 0.08, 170, this.mat.asphalt, 30, 0.04, 0, false, true));
    site.add(this._box(0.15, 0.09, 170, this.mat.roadWhite, 26.15, 0.045, 0, false, false));
    site.add(this._box(0.15, 0.09, 170, this.mat.roadWhite, 33.85, 0.045, 0, false, false));
    for (let z = -72; z <= 72; z += 7) {
      site.add(this._box(0.15, 0.09, 3.2, this.mat.roadYellow, 30, 0.046, z, false, false));
    }
    site.add(this._box(0.26, 0.84, 0.2, this.mat.roadWhite, 25.1, 0.42, 13.5));
    site.add(this._box(0.28, 0.22, 0.22, this.mat.steelBlack, 25.1, 0.73, 13.5));

    // Gravel Parking Court (East front)
    site.add(this._box(16.5, 0.06, 22, this.mat.gravel, 17.5, 0.03, 2, false, true));
    site.add(this._box(0.2, 0.14, 22, this.mat.rawConcrete, 9.3, 0.07, 2));
    site.add(this._box(16.5, 0.14, 0.2, this.mat.rawConcrete, 17.5, 0.07, -9));
    site.add(this._box(16.5, 0.14, 0.2, this.mat.rawConcrete, 17.5, 0.07, 13));

    // Stepping stone walkway from parking to front deck & around North to pond
    for (let sx = 7.0; sx <= 9.0; sx += 0.72) {
      site.add(this._box(0.48, 0.06, 1.35, this.mat.rawConcrete, sx, 0.03, 0.2, false, true));
    }
    for (let sx = -4.0; sx <= 4.5; sx += 1.05) {
      site.add(this._box(0.55, 0.05, 0.55, this.mat.rawConcrete, sx, 0.025, -10.2, false, true));
    }

    // 3 Parked Cars (matching Option 4 Approach render)
    this._addCar(site, 15.8, 9.2, Math.PI / 2, 0x22262b, true);
    this._addCar(site, 19.6, -2.8, Math.PI / 2, 0x9ca3af, false);
    this._addCar(site, 19.6, 1.6, Math.PI / 2, 0xf1f5f9, false);

    // Farm Access Road on SOUTH
    site.add(this._box(85, 0.06, 4.6, this.mat.dirtRoad, -10, 0.03, 20.5, false, true));

    // Mature Shade Trees, Rain Trees & Banana Clusters
    this._addTree(site, 23.0, -13.5, 1.18, true);
    this._addTree(site, 23.2, 16.4, 1.08, false);
    this._addTree(site, 12.2, -14.4, 0.96, false);
    this._addTree(site, -10.5, -11.2, 1.32, true);
    this._addTree(site, -10.2, 7.2, 1.18, true);
    this._addBananaPlant(site, 5.2, 10.6, 1.05);
    this._addBananaPlant(site, -5.8, 10.2, 0.95);
    this._addBananaPlant(site, -11.5, -15.5, 1.1);

    for (let z = -26; z <= 26; z += 9.5) {
      this._addTree(site, -43 - (Math.abs(z) % 5), z, 0.98, false);
      this._addTree(site, -53, z + 3.5, 1.08, false);
    }

    // Lush garden shrubs framing building base
    this._addShrubCluster(site, 5.1, -8.5, 6);
    this._addShrubCluster(site, 5.1, -4.0, 5);
    this._addShrubCluster(site, 5.6, 8.6, 5);
    this._addShrubCluster(site, -5.1, -8.2, 6);
    this._addShrubCluster(site, -5.0, 7.8, 5);

    this.scene.add(site);
  }

  _buildGableRoof(lengthAlongRidge, spanWidth, eaveY, ridgeH, overhangSpan, overhangRidge, opts = {}) {
    const { solidWoodGable = false, hasSolar = true, hasLouverVent = false, rotateY = 0 } = opts;
    const g = new THREE.Group();
    const halfSpan = spanWidth / 2 + overhangSpan;
    const slopeLen = Math.hypot(halfSpan, ridgeH);
    const angle = Math.atan2(ridgeH, halfSpan);
    const totalLen = lengthAlongRidge + overhangRidge * 2;

    // Standing-seam slopes
    const slopeA = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.14, totalLen), this.mat.roofMetal);
    slopeA.position.set(halfSpan / 2, eaveY + ridgeH / 2, 0);
    slopeA.rotation.z = -angle;
    slopeA.castShadow = true;
    slopeA.receiveShadow = true;
    g.add(slopeA);

    const slopeB = new THREE.Mesh(new THREE.BoxGeometry(slopeLen, 0.14, totalLen), this.mat.roofMetal);
    slopeB.position.set(-halfSpan / 2, eaveY + ridgeH / 2, 0);
    slopeB.rotation.z = angle;
    slopeB.castShadow = true;
    slopeB.receiveShadow = true;
    g.add(slopeB);

    // Ridge beam cap & eave rain gutters
    g.add(this._box(0.24, 0.16, totalLen + 0.06, this.mat.steelBlack, 0, eaveY + ridgeH + 0.02, 0));
    g.add(this._box(0.14, 0.12, totalLen + 0.02, this.mat.steelBlack, halfSpan + 0.02, eaveY - 0.05, 0));
    g.add(this._box(0.14, 0.12, totalLen + 0.02, this.mat.steelBlack, -halfSpan - 0.02, eaveY - 0.05, 0));

    // Warm cedar wood soffit underside + recessed warm downlight spots
    const soffitA = new THREE.Mesh(new THREE.BoxGeometry(slopeLen - 0.12, 0.05, totalLen - 0.08), this.mat.wood);
    soffitA.position.set(halfSpan / 2, eaveY + ridgeH / 2 - 0.09, 0);
    soffitA.rotation.z = -angle;
    g.add(soffitA);

    const soffitB = new THREE.Mesh(new THREE.BoxGeometry(slopeLen - 0.12, 0.05, totalLen - 0.08), this.mat.wood);
    soffitB.position.set(-halfSpan / 2, eaveY + ridgeH / 2 - 0.09, 0);
    soffitB.rotation.z = angle;
    g.add(soffitB);

    // Subtle warm under-eave LED downlights
    for (let dz = -lengthAlongRidge / 2 + 1.2; dz <= lengthAlongRidge / 2 - 1.2; dz += 2.6) {
      g.add(this._box(0.12, 0.03, 0.12, this.mat.warmGlow, spanWidth / 2 + overhangSpan * 0.55, eaveY + 0.18, dz, false, false));
    }

    // Solid Gable end triangles (strictly SOLID wood-plank or plaster — zero glass gable!)
    const triShape = new THREE.Shape();
    triShape.moveTo(-spanWidth / 2, 0);
    triShape.lineTo(spanWidth / 2, 0);
    triShape.lineTo(0, ridgeH - 0.05);
    triShape.closePath();
    const triGeo = new THREE.ExtrudeGeometry(triShape, { depth: 0.2, bevelEnabled: false });
    const gableMat = solidWoodGable ? this.mat.wood : this.mat.plaster;

    [-lengthAlongRidge / 2 - 0.1, lengthAlongRidge / 2 - 0.1].forEach((gz, idx) => {
      const tri = new THREE.Mesh(triGeo, gableMat);
      tri.position.set(0, eaveY, gz);
      tri.castShadow = true;
      tri.receiveShadow = true;
      g.add(tri);

      if (hasLouverVent) {
        const ventZ = idx === 0 ? gz - 0.02 : gz + 0.22;
        this._addLouverGrille(g, 0, eaveY + ridgeH * 0.56, ventZ, 1.08, 0.74, 0, 7);
      }
    });

    // Multi-panel 10 kW Solar Array (2 rows × 6 framed monocrystalline panels!)
    if (hasSolar) {
      const arrayGroup = new THREE.Group();
      const cols = 6, rows = 2;
      const pw = 1.15, ph = 1.65, gap = 0.06;
      const totalL = cols * pw + (cols - 1) * gap;
      const totalW = rows * ph + (rows - 1) * gap;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const px = -totalW / 2 + ph / 2 + r * (ph + gap);
          const pz = -totalL / 2 + pw / 2 + c * (pw + gap);
          const panel = this._box(ph, 0.06, pw, this.mat.solar, px, 0, pz);
          arrayGroup.add(panel);
        }
      }
      arrayGroup.position.set(halfSpan * 0.45, eaveY + ridgeH * 0.56 + 0.12, -0.3);
      arrayGroup.rotation.z = -angle;
      g.add(arrayGroup);
    }

    g.rotation.y = rotateY;
    return g;
  }

  _buildLakesideOutdoorDeck(parent) {
    const deck = new THREE.Group();
    // Timber deck extending West to pond bank
    deck.add(this._box(6.5, 0.22, 10.6, this.mat.deckWood, -7.55, 0.34, -0.9));
    // Support concrete piers along pond bank
    [-5.7, -2.5, 0.7, 3.9].forEach(pz => {
      deck.add(this._box(0.24, 0.48, 0.24, this.mat.rawConcrete, -10.55, 0.15, pz));
      deck.add(this._box(0.24, 0.48, 0.24, this.mat.rawConcrete, -6.4, 0.15, pz));
    });
    // Minimalist black steel + teak handrail along 5m-deep pond edge
    deck.add(this._box(0.09, 0.06, 10.6, this.mat.woodDark, -10.72, 1.34, -0.9));
    deck.add(this._box(0.035, 0.035, 10.6, this.mat.steelBlack, -10.72, 1.0, -0.9));
    deck.add(this._box(0.035, 0.035, 10.6, this.mat.steelBlack, -10.72, 0.68, -0.9));
    for (let z = -6.0; z <= 4.2; z += 1.68) {
      deck.add(this._box(0.055, 0.92, 0.055, this.mat.steelBlack, -10.72, 0.88, z));
    }
    // 3 Detailed Café Table Sets + Cream Umbrellas
    this._addCafeTableSet(deck, -8.7, 0.45, -3.7, true);
    this._addCafeTableSet(deck, -8.7, 0.45, 0.0, true);
    this._addCafeTableSet(deck, -8.3, 0.45, 3.0, true);
    // Potted tropical plants at deck corners
    this._addPottedPlant(deck, -10.2, 0.45, -5.6);
    this._addPottedPlant(deck, -10.2, 0.45, 3.8);
    // Catenary wire + glowing warm festoon light bulbs
    for (let z = -5.4; z <= 3.8; z += 1.3) {
      const y = 3.25 + Math.sin(z * 0.45) * 0.18;
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 8), this.mat.warmGlow);
      bulb.position.set(-7.6, y, z);
      deck.add(bulb);
    }
    parent.add(deck);
  }

  _buildOption1TwoStory() {
    const body = new THREE.Group();
    const floor2 = new THREE.Group();
    const roof = new THREE.Group();

    // Base plinths
    body.add(this._box(6.8, 0.34, 8.8, this.mat.rawConcrete, 0, 0.17, -2.5));
    body.add(this._box(6.2, 0.3, 7.0, this.mat.rawConcrete, 0.2, 0.15, 4.9));

    const cafeGlow = new THREE.PointLight(0xffcf86, 2.8, 12);
    cafeGlow.position.set(0.6, 2.2, -2.2);
    body.add(cafeGlow);

    // ---- FLOOR 1 (HOLLOWED INTERIOR: Home Café + Office/Future BR + 1F Bath + Workshop + Battery) ----
    body.add(this._box(5.8, 0.06, 7.8, this.mat.floorTile, 0, 0.35, -2.5, false, true));
    // Interior partition dividing Front Home Café (East) from Rear Office/Bedroom & Bath (West)
    body.add(this._box(0.16, 2.9, 5.4, this.mat.plaster, -0.4, 1.8, -3.7));
    body.add(this._box(2.5, 2.9, 0.16, this.mat.plaster, -1.7, 1.8, -2.4)); // Divides Office & 1F Bath
    // Home Café bar counter, espresso machine, tables & A-frame chalkboard
    body.add(this._box(0.8, 1.05, 3.0, this.mat.wood, 0.5, 0.86, -1.8));
    body.add(this._box(0.55, 0.45, 0.72, this.mat.stainless, 0.5, 1.6, -1.5));
    this._addCafeTableSet(body, 2.0, 0.38, -4.4, false);
    this._addCafeTableSet(body, 2.0, 0.38, -1.2, false);
    body.add(this._box(0.45, 0.75, 0.06, this.mat.chalkboard, 3.55, 0.7, -0.4));
    // Rear Office / Future Bedroom (West-North)
    body.add(this._box(1.5, 0.42, 2.0, this.mat.wood, -1.8, 0.56, -4.8));
    body.add(this._box(1.4, 0.2, 1.9, this.mat.bedSheet, -1.8, 0.85, -4.8));
    // Staircase rising from South-West corner to 2F
    for (let s = 0; s < 8; s++) {
      body.add(this._box(1.1, 0.2, 0.32, this.mat.woodDark, -2.2, 0.45 + s * 0.36, -1.2 + s * 0.32));
    }
    this._addPottedPlant(body, 3.45, 0.34, -5.8);
    this._addPottedPlant(body, 3.45, 0.34, 1.0);

    // 1F Perimeter walls
    body.add(this._box(0.22, 3.0, 8.0, this.mat.rawConcrete, -3.0, 1.84, -2.5));
    body.add(this._box(6.0, 3.0, 0.22, this.mat.rawConcrete, 0, 1.84, -6.5));
    body.add(this._box(6.0, 3.0, 0.22, this.mat.rawConcrete, 0, 1.84, 1.5));
    this._addFramedWindow(body, 2.95, 1.6, -2.5, 5.2, 2.45, Math.PI / 2, 4);
    [-6.3, -2.5, 1.3].forEach(cz => {
      body.add(this._box(0.28, 3.0, 0.28, this.mat.rawConcrete, 3.0, 1.84, cz));
    });

    // Attached 1-story Workshop (hollowed with table + roaster) + Concrete Louvered Battery Room
    body.add(this._box(5.2, 0.06, 4.0, this.mat.workshopFloor, 0.2, 0.35, 3.7, false, true));
    body.add(this._box(0.2, 2.95, 4.2, this.mat.plaster, -2.4, 1.78, 3.7));
    body.add(this._box(5.4, 2.95, 0.2, this.mat.plaster, 0.2, 1.78, 5.7));
    body.add(this._box(0.2, 2.95, 4.2, this.mat.plaster, 2.85, 1.78, 3.7));
    this._addFramedWindow(body, 2.93, 1.68, 3.7, 2.6, 1.9, Math.PI / 2, 2);
    body.add(this._box(1.1, 0.9, 2.4, this.mat.stainless, -1.0, 0.82, 3.7));
    body.add(this._box(0.85, 1.2, 0.85, this.mat.steelBlack, 1.2, 0.96, 3.7));
    // Battery room (hollowed with battery rack + LED)
    body.add(this._box(4.6, 0.06, 2.2, this.mat.workshopFloor, 0.2, 0.35, 7.0, false, true));
    body.add(this._box(0.2, 2.95, 2.4, this.mat.rawConcrete, -2.1, 1.78, 7.0));
    body.add(this._box(4.8, 2.95, 0.2, this.mat.rawConcrete, 0.2, 1.78, 8.1));
    body.add(this._box(0.2, 2.95, 2.4, this.mat.rawConcrete, 2.55, 1.78, 7.0));
    body.add(this._box(1.6, 1.65, 0.6, this.mat.batteryRack, -0.6, 1.2, 7.2));
    body.add(this._box(0.15, 0.15, 0.64, this.mat.batteryLed, -0.6, 1.8, 7.2, false, false));
    this._addLouverGrille(body, 2.66, 2.65, 7.0, 1.6, 0.52, Math.PI / 2, 5);
    body.add(this._box(0.1, 2.05, 0.95, this.mat.darkConcrete, 2.66, 1.32, 7.0));

    // ---- FLOOR 2 (SEPARATE GROUP — HOLLOWED 2 BEDROOMS + 1 BATHROOM + BALCONY) ----
    floor2.add(this._box(6.5, 0.22, 8.5, this.mat.plaster, 0.2, 3.45, -2.5));
    floor2.add(this._box(4.6, 0.05, 7.6, this.mat.floorTile, -0.6, 3.58, -2.5, false, true));
    // 2F Exterior Perimeter Walls (hollowed — NO solid block!)
    floor2.add(this._box(0.2, 2.85, 7.8, this.mat.plaster, -2.95, 4.98, -2.5)); // West wall
    floor2.add(this._box(0.2, 2.85, 7.8, this.mat.plaster, 1.75, 4.98, -2.5));  // East wall to balcony
    floor2.add(this._box(4.9, 2.85, 0.2, this.mat.plaster, -0.6, 4.98, -6.35)); // North wall
    floor2.add(this._box(4.9, 2.85, 0.2, this.mat.plaster, -0.6, 4.98, 1.35));  // South wall
    // 2F Interior Room Partitions (Master BR North | BR2 Center-South | Bathroom South-West)
    floor2.add(this._box(4.6, 2.75, 0.16, this.mat.plaster, -0.6, 4.95, -2.5)); // Divides Master BR & BR2
    floor2.add(this._box(0.16, 2.75, 3.6, this.mat.plaster, -0.7, 4.95, -0.6)); // Divides BR2 & 2F Bath
    // Master Bedroom Bed + Pillows (North)
    floor2.add(this._box(2.0, 0.42, 2.2, this.mat.wood, -1.2, 3.82, -4.6));
    floor2.add(this._box(1.9, 0.22, 2.1, this.mat.bedSheet, -1.2, 4.12, -4.6));
    floor2.add(this._box(1.4, 0.16, 0.45, this.mat.pillow, -1.2, 4.25, -5.4));
    // Bedroom 2 Bed (South-East)
    floor2.add(this._box(1.75, 0.42, 2.05, this.mat.wood, 0.55, 3.82, -0.6));
    floor2.add(this._box(1.65, 0.22, 1.95, this.mat.bedSheet, 0.55, 4.12, -0.6));
    // 2F Bathroom vanity (South-West)
    floor2.add(this._box(0.65, 0.85, 1.4, this.mat.stainless, -2.35, 4.02, -0.8));
    // Balcony railing on East (+X = 3.28)
    floor2.add(this._box(0.08, 0.07, 8.0, this.mat.woodDark, 3.28, 4.48, -2.5));
    for (let z = -6.3; z <= 1.3; z += 0.42) {
      floor2.add(this._box(0.032, 0.95, 0.032, this.mat.steelBlack, 3.28, 4.0, z));
    }
    this._addFramedWindow(floor2, 1.85, 4.9, -4.4, 1.9, 1.9, Math.PI / 2, 2);
    this._addFramedWindow(floor2, 1.85, 4.9, -0.6, 1.9, 1.9, Math.PI / 2, 2);
    this._addFramedWindow(floor2, -1.6, 4.9, -6.42, 1.2, 1.2, 0, 1);
    this._addFramedWindow(floor2, 0.4, 4.9, -6.42, 1.2, 1.2, 0, 1);
    this._addFramedWindow(floor2, -3.02, 4.9, -4.2, 1.7, 1.3, Math.PI / 2, 2);

    // ---- ROOFS ----
    const mainRoof = this._buildGableRoof(8.0, 6.4, 6.42, 1.95, 0.85, 0.85, { solidWoodGable: true, hasSolar: true });
    mainRoof.position.set(0.1, 0, -2.5);
    roof.add(mainRoof);

    const wingRoof = this._buildGableRoof(6.6, 5.4, 3.26, 1.3, 0.65, 0.65, { solidWoodGable: true, hasSolar: false });
    wingRoof.position.set(0.2, 0, 4.9);
    roof.add(wingRoof);

    return { body, floor2, roof };
  }

  _buildOneStoryFamily(hasOutdoorDeck, isHighRoof) {
    const body = new THREE.Group();
    const roof = new THREE.Group();

    const wallH = isHighRoof ? 3.55 : 3.0;
    const ridgeH = isHighRoof ? 2.15 : 1.55;

    // Main Slab + Timber Front Veranda with steps & built-in wooden benches
    body.add(this._box(8.8, 0.34, 17.6, this.mat.rawConcrete, 0, 0.17, 0));
    body.add(this._box(2.35, 0.34, 6.9, this.mat.deckWood, 5.48, 0.2, -0.3));
    body.add(this._box(0.58, 0.18, 3.6, this.mat.deckWood, 6.84, 0.1, 0.2));
    // Built-in veranda benches + potted plants + menu board
    body.add(this._box(0.56, 0.45, 2.25, this.mat.wood, 5.9, 0.56, -2.2));
    body.add(this._box(0.08, 0.42, 2.25, this.mat.woodDark, 6.15, 0.86, -2.2));
    body.add(this._box(0.56, 0.45, 1.55, this.mat.wood, 5.9, 0.56, 2.25));
    this._addPottedPlant(body, 4.85, 0.37, -1.65);
    this._addPottedPlant(body, 4.85, 0.37, 2.55);
    body.add(this._box(0.42, 0.72, 0.06, this.mat.chalkboard, 6.15, 0.73, 1.3));

    // Warm interior lights inside Café & Workshop
    const cafeLight = new THREE.PointLight(0xffcf86, 3.4, 13);
    cafeLight.position.set(0.8, 2.55, 0.2);
    body.add(cafeLight);
    const wsLight = new THREE.PointLight(0xfff4d8, 1.8, 9);
    wsLight.position.set(1.2, 2.45, 5.0);
    body.add(wsLight);

    // Interior floors
    body.add(this._box(8.2, 0.06, 11.4, this.mat.floorTile, 0, 0.35, -2.7, false, true));
    body.add(this._box(8.2, 0.06, 5.6, this.mat.workshopFloor, 0, 0.35, 5.8, false, true));

    // ---- INTERIOR ROOMS & DETAILED PROPS ----
    body.add(this._box(8.2, wallH - 0.12, 0.18, this.mat.plaster, 0, 0.34 + (wallH - 0.12) / 2, -2.2));
    body.add(this._box(0.16, wallH - 0.2, 6.0, this.mat.plaster, 0.2, 0.34 + (wallH - 0.2) / 2, -5.3));
    // Master Bed + Nightstands
    body.add(this._box(2.0, 0.42, 2.2, this.mat.wood, -2.2, 0.56, -6.2));
    body.add(this._box(1.9, 0.22, 2.1, this.mat.bedSheet, -2.2, 0.86, -6.2));
    body.add(this._box(1.4, 0.16, 0.45, this.mat.pillow, -2.2, 0.99, -7.0));
    body.add(this._box(0.45, 0.5, 0.45, this.mat.woodDark, -3.45, 0.6, -7.0));
    // Bedroom 2 Bed
    body.add(this._box(1.8, 0.42, 2.1, this.mat.wood, 2.2, 0.56, -6.2));
    body.add(this._box(1.7, 0.22, 2.0, this.mat.bedSheet, 2.2, 0.86, -6.2));
    // Home Café Bar Counter + Espresso Machine + 3 Woven Pendant Lamps + Indoor Table Set
    body.add(this._box(0.88, 1.05, 3.4, this.mat.wood, -0.65, 0.88, 0.3));
    body.add(this._box(0.55, 0.45, 0.78, this.mat.stainless, -0.65, 1.62, -0.1));
    body.add(this._box(0.42, 0.52, 0.45, this.mat.steelBlack, -0.65, 1.66, 0.9)); // Grinder
    [-0.7, 0.3, 1.3].forEach(pz => {
      const cord = this._box(0.02, 0.75, 0.02, this.mat.steelBlack, -0.65, 2.85, pz, false, false);
      const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.24, 0.28, 10), this.mat.pendantLamp);
      shade.position.set(-0.65, 2.4, pz);
      body.add(cord, shade);
    });
    this._addCafeTableSet(body, 1.85, 0.38, -0.7, false);
    this._addCafeTableSet(body, 1.85, 0.38, 1.35, false);

    // Solid Wall between Café & Workshop (with Glass Viewing Window)
    body.add(this._box(8.2, wallH - 0.12, 0.2, this.mat.plaster, 0, 0.34 + (wallH - 0.12) / 2, 3.0));
    this._addFramedWindow(body, 0.4, 1.75, 3.0, 3.0, 1.55, 0, 2);

    // Workshop interior: stainless prep table, cacao roaster & Melanger grinder
    body.add(this._box(1.2, 0.9, 2.8, this.mat.stainless, -1.5, 0.82, 5.0));
    body.add(this._box(0.95, 1.25, 0.95, this.mat.steelBlack, 1.5, 0.98, 5.0));
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.65, 12), this.mat.stainless);
    drum.rotation.z = Math.PI / 2;
    drum.position.set(1.5, 1.48, 5.0);
    body.add(drum);

    // Far-South Thick Concrete Solar Battery Room
    body.add(this._box(6.4, 2.95, 2.0, this.mat.rawConcrete, -0.4, 1.82, 7.6));
    body.add(this._box(1.8, 1.7, 0.65, this.mat.batteryRack, -1.8, 1.22, 7.5));
    body.add(this._box(0.15, 0.15, 0.68, this.mat.batteryLed, -1.8, 1.82, 7.5, false, false));
    this._addLouverGrille(body, 2.84, 1.55, 7.6, 1.15, 2.05, Math.PI / 2, 12);

    // ---- EXTERIOR PERIMETER WALLS ----
    body.add(this._box(8.4, wallH, 0.22, this.mat.plaster, 0, 0.34 + wallH / 2, -8.5));
    [-2.4, 0, 2.4].forEach(wx => {
      this._addFramedWindow(body, wx, 1.55, -8.52, 0.95, 2.15, 0, 1);
    });
    for (let sx = -1.6; sx <= 1.6; sx += 0.2) {
      if (Math.abs(sx) > 0.55) {
        body.add(this._box(0.055, 2.25, 0.08, this.mat.wood, sx, 1.55, -8.68));
      }
    }

    // West wall (-X = -4.2)
    body.add(this._box(0.22, wallH, 6.3, this.mat.plaster, -4.2, 0.34 + wallH / 2, -5.35));
    body.add(this._box(0.22, 3.0, 3.8, this.mat.plaster, -4.2, 1.84, 4.9));
    this._addFramedWindow(body, -4.2, 1.54, 0.4, 4.8, 2.4, Math.PI / 2, 4);
    body.add(this._box(0.24, wallH - 2.4, 5.2, this.mat.plaster, -4.2, 0.34 + 2.4 + (wallH - 2.4) / 2, 0.4));

    // East front wall (+X = +4.2)
    body.add(this._box(0.22, wallH, 6.3, this.mat.plaster, 4.2, 0.34 + wallH / 2, -5.35));
    body.add(this._box(0.16, wallH, 0.16, this.mat.woodDark, 5.55, 0.34 + wallH / 2, -3.5));
    for (let z = -3.4; z <= -2.1; z += 0.17) {
      body.add(this._box(0.055, wallH - 0.1, 0.055, this.mat.wood, 5.55, 0.34 + (wallH - 0.1) / 2, z));
    }
    for (let z = -8.2; z <= -3.7; z += 0.22) {
      body.add(this._box(0.065, wallH - 0.15, 0.065, this.mat.wood, 4.45, 0.34 + (wallH - 0.15) / 2, z));
    }
    this._addFramedWindow(body, 4.2, 1.54, 0.4, 4.6, 2.4, Math.PI / 2, 4);
    body.add(this._box(0.24, wallH - 2.4, 5.2, this.mat.plaster, 4.2, 0.34 + 2.4 + (wallH - 2.4) / 2, 0.4));
    [-2.0, 2.8].forEach(sz => {
      body.add(this._box(0.12, 0.22, 0.1, this.mat.steelBlack, 4.36, 2.35, sz));
      body.add(this._box(0.08, 0.06, 0.08, this.mat.warmGlow, 4.36, 2.22, sz, false, false));
    });

    // Workshop East front cross-gable bay
    body.add(this._box(1.5, 3.0, 3.8, this.mat.plaster, 4.95, 1.84, 4.9));
    this._addFramedWindow(body, 5.72, 1.55, 5.4, 1.0, 2.3, Math.PI / 2, 1);
    this._addFramedWindow(body, 4.22, 1.75, 3.6, 2.3, 1.45, Math.PI / 2, 2);

    if (hasOutdoorDeck) {
      this._buildLakesideOutdoorDeck(body);
    }

    // Main Gable Roof (SOLID wood gable + louvered heat vent for Option 4)
    const mainRoof = this._buildGableRoof(11.5, 8.6, 0.34 + wallH, ridgeH, isHighRoof ? 1.5 : 1.1, 0.95, {
      solidWoodGable: true,
      hasSolar: true,
      hasLouverVent: isHighRoof
    });
    mainRoof.position.set(0, 0, -2.75);
    roof.add(mainRoof);

    // Perpendicular Cross-Gable roof over Workshop wing facing East
    const wingRoof = this._buildGableRoof(9.4, 4.4, 3.34, 1.55, 0.75, 0.85, {
      solidWoodGable: true,
      hasSolar: false,
      hasLouverVent: false,
      rotateY: Math.PI / 2
    });
    wingRoof.position.set(1.1, 0, 5.1);
    roof.add(wingRoof);

    return { body, roof };
  }

  setOption(optId) {
    this.optionId = optId;
    if (this.buildingGroup) this.scene.remove(this.buildingGroup);
    this.buildingGroup = new THREE.Group();

    const built =
      optId === 'opt1' ? this._buildOption1TwoStory()
      : optId === 'opt2' ? this._buildOneStoryFamily(false, false)
      : optId === 'opt3' ? this._buildOneStoryFamily(true, false)
      : this._buildOneStoryFamily(true, true);

    this.floor2Group = built.floor2 || null;
    this.roofGroup = built.roof;
    this.buildingGroup.add(built.body);
    if (this.floor2Group) this.buildingGroup.add(this.floor2Group);
    this.buildingGroup.add(built.roof);
    this.scene.add(this.buildingGroup);
    this.setCutawayLevel(0);
  }

  setCutawayLevel(level) {
    this.cutawayLevel = level;
    if (this.roofGroup) this.roofGroup.visible = level === 0;
    if (this.floor2Group) this.floor2Group.visible = level < 2;
  }

  setAutoRotate(enabled) {
    this.autoRotate = enabled;
    this.controls.autoRotate = enabled;
  }

  setSunHour(hour) {
    this.sunHour = hour;
    const t = Math.max(0, Math.min(1, (hour - 6.5) / 11.5));
    const angle = t * Math.PI;
    const r = 58;
    this.sunLight.position.set(
      Math.cos(angle) * r,
      Math.max(10, Math.sin(angle) * r * 0.82),
      Math.sin(angle) * 20
    );
    const isGolden = hour < 8.5 || hour > 15.0;
    this.sunLight.color.setHex(isGolden ? 0xffdfad : 0xfff8eb);
    this.sunLight.intensity = isGolden ? 2.2 : 2.4;
    this.hemiLight.intensity = isGolden ? 1.05 : 1.18;
  }

  flyToPreset(preset) {
    const presets = {
      front:        { pos: [19.5, 5.4, 13.5], target: [0, 2.2, 0.2] },
      frontAerial:  { pos: [34, 22, 22],      target: [-2, 1.5, 0] },
      hwy2091:      { pos: [33, 3.0, 9.5],    target: [2, 2.2, 0] },
      rearPond:     { pos: [-25, 4.2, 8.5],   target: [-2, 2.2, 0] },
      rearAerial:   { pos: [-34, 22, 18],     target: [0, 1.5, 0] },
      topPlan:      { pos: [2, 34, 6],        target: [0, 0.5, 0] }
    };
    const p = presets[preset] || presets.front;
    this.camAnim = {
      startPos: this.camera.position.clone(),
      endPos: new THREE.Vector3(...p.pos),
      startTarget: this.controls.target.clone(),
      endTarget: new THREE.Vector3(...p.target),
      t: 0
    };
  }

  resize() {
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (!w || !h) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  _bindResize() {
    this._ro = new ResizeObserver(() => this.resize());
    this._ro.observe(this.container);
  }

  _animate() {
    this.rafId = requestAnimationFrame(() => this._animate());
    const dt = Math.min(0.05, this.clock.getDelta());

    if (this.camAnim) {
      this.camAnim.t = Math.min(1, this.camAnim.t + dt * 2.1);
      const ease = 1 - Math.pow(1 - this.camAnim.t, 3);
      this.camera.position.lerpVectors(this.camAnim.startPos, this.camAnim.endPos, ease);
      this.controls.target.lerpVectors(this.camAnim.startTarget, this.camAnim.endTarget, ease);
      if (this.camAnim.t >= 1) this.camAnim = null;
    }

    if (this.waterTex && this.waterBump) {
      const off = (this.clock.elapsedTime * 0.022) % 1;
      this.waterTex.offset.y = off;
      this.waterBump.offset.y = off * 1.4;
    }

    this.controls.update();
    this.renderer.render(this.scene, this.camera);
  }
}
