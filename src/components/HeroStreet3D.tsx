"use client";

import { useEffect, useRef, useState } from "react";
import type { MeshBasicMaterialParameters, WebGLRenderer } from "three";

export interface HeroStreet3DProps {
  /** Called when WebGL fails at runtime (for example the context is lost), so the caller can fall back. */
  onFail: () => void;
}

/* ------------------------------------------------------------------------- *
 * Low-poly dusk street, built only from Three.js primitives.
 * Palette: navy night sky, frost snow, amber windows (warmth only).
 * ------------------------------------------------------------------------- */

const SKY_TOP = 0x081a2e;
const SKY_BOTTOM = 0x234a6b;
const SNOW_GROUND = 0xc6d6e5;
const SNOW_BRIGHT = 0xeef4f9;
const WINDOW_WARM = 0xf6c160;
const WINDOW_DIM = 0xb8863f;

/** Deterministic pseudo-random generator so the scene always looks the same. */
function makeRandom(seed: number) {
  let value = seed >>> 0;
  return () => {
    value = (value * 1664525 + 1013904223) >>> 0;
    return value / 4294967296;
  };
}

export default function HeroStreet3D({ onFail }: HeroStreet3DProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const onFailRef = useRef(onFail);
  onFailRef.current = onFail;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let disposed = false;
    let cleanup: (() => void) | null = null;

    import("three")
      .then((THREE) => {
        if (disposed || !canvasRef.current) return;
        cleanup = buildScene(THREE, canvasRef.current, () => {
          if (!disposed) onFailRef.current();
        });
        setReady(true);
      })
      .catch(() => {
        if (!disposed) onFailRef.current();
      });

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`absolute inset-0 h-full w-full transition-opacity duration-500 ${ready ? "opacity-100" : "opacity-0"}`}
    />
  );
}

type Three = typeof import("three");

function buildScene(THREE: Three, canvas: HTMLCanvasElement, fail: () => void): () => void {
  let renderer: WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "low-power" });
  } catch {
    fail();
    return () => undefined;
  }
  if (!renderer.getContext()) {
    fail();
    return () => undefined;
  }

  const reduceMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let reduceMotion = reduceMotionQuery.matches;
  const random = makeRandom(20261220);
  const disposables: { dispose: () => void }[] = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(SKY_TOP);
  scene.fog = new THREE.Fog(SKY_TOP, 13, 30);

  // Framing: a fixed 2:1 stage. On narrow phones we pull the camera back so the whole street stays in view.
  const camera = new THREE.PerspectiveCamera(34, 2, 0.1, 60);
  const cameraBase = new THREE.Vector3(0, 2.35, 11.6);
  const lookAt = new THREE.Vector3(0, 1.75, 0);

  function frameCamera(width: number, height: number) {
    const aspect = width / Math.max(height, 1);
    camera.aspect = aspect;
    // At a 2:1 stage the base position frames five houses. Taller viewports keep the same horizontal coverage.
    const distanceScale = aspect < 2 ? 2 / Math.max(aspect, 1) : 1;
    cameraBase.set(0, 2.35 * Math.min(distanceScale, 1.35), 11.6 * Math.min(distanceScale, 1.5));
    camera.position.copy(cameraBase);
    camera.lookAt(lookAt);
    camera.updateProjectionMatrix();
  }

  /* ---------- Sky ---------- */

  const skyMaterial = new THREE.ShaderMaterial({
    depthWrite: false,
    fog: false,
    uniforms: {
      top: { value: new THREE.Color(SKY_TOP) },
      bottom: { value: new THREE.Color(SKY_BOTTOM) },
    },
    vertexShader: `
      varying float vHeight;
      void main() {
        vHeight = position.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 top;
      uniform vec3 bottom;
      varying float vHeight;
      void main() {
        float t = smoothstep(-6.0, 16.0, vHeight);
        vec3 colour = mix(bottom, top, t);
        // A low warm band on the horizon: dusk light behind the roofs.
        float dusk = smoothstep(3.5, -1.0, vHeight) * smoothstep(-9.0, -1.5, vHeight);
        colour += vec3(0.10, 0.055, 0.02) * dusk;
        gl_FragColor = vec4(colour, 1.0);
      }
    `,
  });
  track(skyMaterial);
  const skyGeometry = track(new THREE.PlaneGeometry(90, 50));
  const sky = new THREE.Mesh(skyGeometry, skyMaterial);
  sky.position.set(0, 6, -16);
  scene.add(sky);

  /* ---------- Lights (no shadows: cheap enough for phones) ---------- */

  scene.add(new THREE.HemisphereLight(0xbcd4ee, 0x1b2c40, 1.05));
  const moon = new THREE.DirectionalLight(0xffe7c2, 0.55);
  moon.position.set(-5, 9, 7);
  scene.add(moon);
  scene.add(new THREE.AmbientLight(0x24405f, 0.5));

  /* ---------- Materials ---------- */

  const lambert = (color: number) => track(new THREE.MeshLambertMaterial({ color }));
  const flat = (color: number, extra: MeshBasicMaterialParameters = {}) =>
    track(new THREE.MeshBasicMaterial({ color, ...extra }));

  const mat = {
    ground: lambert(SNOW_GROUND),
    path: lambert(0x9fb3c6),
    road: lambert(0x2d4259),
    snowCap: lambert(SNOW_BRIGHT),
    snowBank: lambert(0xd8e4ee),
    roof: lambert(0x264a6c),
    roofTrim: lambert(0x1c3a56),
    door: lambert(0x16293c),
    frame: flat(0x0f2740),
    trunk: lambert(0x3a3330),
    pine: lambert(0x1e4357),
    pole: lambert(0x1a2e42),
    windowWarm: flat(WINDOW_WARM),
    windowDim: flat(WINDOW_DIM),
    glowWarm: flat(0xf3b33d, { transparent: true, opacity: 0.16, depthWrite: false }),
    glowDim: flat(0xf3b33d, { transparent: true, opacity: 0.07, depthWrite: false }),
    lamp: flat(0xffd98a),
    lampGlow: flat(0xf3b33d, { transparent: true, opacity: 0.22, depthWrite: false }),
    snowflake: flat(0xffffff, { transparent: true, opacity: 0.92, depthWrite: false }),
  };

  /* ---------- Ground, path and road ---------- */

  const ground = new THREE.Mesh(track(new THREE.PlaneGeometry(80, 46)), mat.ground);
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -4);
  scene.add(ground);

  const road = new THREE.Mesh(track(new THREE.PlaneGeometry(80, 3.2)), mat.road);
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.02, 4.4);
  scene.add(road);

  const path = new THREE.Mesh(track(new THREE.PlaneGeometry(80, 1.5)), mat.path);
  path.rotation.x = -Math.PI / 2;
  path.position.set(0, 0.03, 1.8);
  scene.add(path);

  // Soft snow banks along the kerb so the road reads as cleared tarmac between snow.
  for (const z of [2.62, 6.18]) {
    const bank = new THREE.Mesh(track(new THREE.BoxGeometry(80, 0.22, 0.36)), mat.snowBank);
    bank.position.set(0, 0.11, z);
    scene.add(bank);
  }

  /* ---------- Houses ---------- */

  function addHouse(config: {
    x: number;
    z: number;
    width: number;
    height: number;
    depth: number;
    roofHeight: number;
    body: number;
    lit: ("warm" | "dim" | "dark")[];
    chimney?: boolean;
    priority?: boolean;
  }) {
    const house = new THREE.Group();
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(config.width, config.height, config.depth)), lambert(config.body));
    body.position.y = config.height / 2;
    house.add(body);

    // Gable roof: a triangle extruded along z.
    const shape = new THREE.Shape();
    shape.moveTo(-config.width / 2 - 0.28, 0);
    shape.lineTo(config.width / 2 + 0.28, 0);
    shape.lineTo(0, config.roofHeight);
    shape.closePath();
    const roofDepth = config.depth + 0.5;
    const roofGeometry = track(new THREE.ExtrudeGeometry(shape, { depth: roofDepth, bevelEnabled: false }));
    const roofMaterial = config.priority ? mat.roofTrim : mat.roof;
    const roof = new THREE.Mesh(roofGeometry, roofMaterial);
    roof.position.set(0, config.height, -roofDepth / 2);
    house.add(roof);

    // Snow lying on both roof slopes.
    const half = config.width / 2 + 0.28;
    const slopeLength = Math.hypot(half, config.roofHeight);
    const angle = Math.atan2(config.roofHeight, half);
    for (const side of [-1, 1]) {
      const snow = new THREE.Mesh(track(new THREE.BoxGeometry(slopeLength * 0.96, 0.1, roofDepth + 0.06)), mat.snowCap);
      snow.position.set((side * half) / 2, config.height + config.roofHeight / 2 + 0.06, 0);
      snow.rotation.z = -side * angle;
      house.add(snow);
    }

    if (config.chimney) {
      const chimney = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.7, 0.28)), mat.roofTrim);
      chimney.position.set(config.width * 0.26, config.height + config.roofHeight * 0.78, 0.1);
      house.add(chimney);
      const cap = new THREE.Mesh(track(new THREE.BoxGeometry(0.36, 0.1, 0.36)), mat.snowCap);
      cap.position.set(config.width * 0.26, config.height + config.roofHeight * 0.78 + 0.4, 0.1);
      house.add(cap);
    }

    // Door with a small lit pane and a snowy step.
    const doorW = 0.46;
    const doorH = Math.min(0.86, config.height * 0.42);
    const door = new THREE.Mesh(track(new THREE.BoxGeometry(doorW, doorH, 0.06)), mat.door);
    door.position.set(-config.width * 0.18, doorH / 2, config.depth / 2 + 0.03);
    house.add(door);
    const step = new THREE.Mesh(track(new THREE.BoxGeometry(doorW + 0.24, 0.09, 0.3)), mat.snowCap);
    step.position.set(-config.width * 0.18, 0.05, config.depth / 2 + 0.16);
    house.add(step);

    // Ground-floor windows: two on the right of the door, one on the left.
    const winW = 0.34;
    const winH = 0.42;
    const winY = config.height * 0.56;
    const front = config.depth / 2 + 0.035;
    const positions = [-config.width * 0.36, config.width * 0.12, config.width * 0.32];
    positions.forEach((px, index) => {
      const lit = config.lit[index] ?? "dark";
      const paneMaterial = lit === "warm" ? mat.windowWarm : lit === "dim" ? mat.windowDim : mat.door;
      const pane = new THREE.Mesh(track(new THREE.PlaneGeometry(winW, winH)), paneMaterial);
      pane.position.set(px, winY, front);
      house.add(pane);

      if (lit !== "dark") {
        // Soft warm halo around the lit pane, drawn just in front.
        const glow = new THREE.Mesh(track(new THREE.PlaneGeometry(winW * 2.6, winH * 2.5)), lit === "warm" ? mat.glowWarm : mat.glowDim);
        glow.position.set(px, winY, front + 0.005);
        house.add(glow);
      }

      // Frame bars.
      const barV = new THREE.Mesh(track(new THREE.PlaneGeometry(0.035, winH)), mat.frame);
      barV.position.set(px, winY, front + 0.012);
      house.add(barV);
      const barH = new THREE.Mesh(track(new THREE.PlaneGeometry(winW, 0.035)), mat.frame);
      barH.position.set(px, winY, front + 0.012);
      house.add(barH);

      // Snow on the sill.
      const sill = new THREE.Mesh(track(new THREE.BoxGeometry(winW + 0.1, 0.07, 0.12)), mat.snowCap);
      sill.position.set(px, winY - winH / 2 - 0.035, front + 0.02);
      house.add(sill);
    });

    // Upper window on taller houses.
    if (config.height > 2.15) {
      const upper = new THREE.Mesh(track(new THREE.PlaneGeometry(winW, winH * 0.9)), mat.windowDim);
      upper.position.set(0, config.height * 0.84, front);
      house.add(upper);
      const upperBar = new THREE.Mesh(track(new THREE.PlaneGeometry(0.035, winH * 0.9)), mat.frame);
      upperBar.position.set(0, config.height * 0.84, front + 0.012);
      house.add(upperBar);
      const upperSill = new THREE.Mesh(track(new THREE.BoxGeometry(winW + 0.1, 0.07, 0.12)), mat.snowCap);
      upperSill.position.set(0, config.height * 0.84 - winH * 0.45 - 0.035, front + 0.02);
      house.add(upperSill);
    }

    house.position.set(config.x, 0, config.z);
    scene.add(house);
  }

  const houses = [
    { x: -5.7, z: -2.5, width: 2.2, height: 1.95, depth: 1.9, roofHeight: 1.05, body: 0x1d4263, lit: ["warm", "warm", "dim"] as ("warm" | "dim" | "dark")[] },
    { x: -3.0, z: -2.65, width: 2.0, height: 2.25, depth: 1.8, roofHeight: 1.0, body: 0x24496a, lit: ["dim", "warm", "warm"] as ("warm" | "dim" | "dark")[], chimney: true },
    { x: -0.2, z: -2.45, width: 2.5, height: 1.9, depth: 2.0, roofHeight: 1.15, body: 0x1a3c5b, lit: ["warm", "warm", "warm"] as ("warm" | "dim" | "dark")[] },
    { x: 2.75, z: -2.6, width: 2.1, height: 2.2, depth: 1.85, roofHeight: 1.05, body: 0x214568, lit: ["warm", "dim", "warm"] as ("warm" | "dim" | "dark")[], chimney: true },
    { x: 5.6, z: -2.5, width: 2.25, height: 1.95, depth: 1.9, roofHeight: 1.0, body: 0x1c3f60, lit: ["warm", "warm", "dim"] as ("warm" | "dim" | "dark")[] },
  ];
  houses.forEach(addHouse);

  // Snow-topped hedge between the path and the houses.
  for (let x = -7.2; x <= 7.4; x += 1.2) {
    const bush = new THREE.Mesh(track(new THREE.SphereGeometry(0.34, 6, 5)), mat.pine);
    bush.position.set(x, 0.24, -1.15);
    bush.scale.set(1.2, 0.85, 0.8);
    scene.add(bush);
    const cap = new THREE.Mesh(track(new THREE.SphereGeometry(0.27, 6, 4)), mat.snowBank);
    cap.position.set(x, 0.44, -1.15);
    cap.scale.set(1.2, 0.5, 0.85);
    scene.add(cap);
  }

  /* ---------- Pines ---------- */

  function addPine(x: number, z: number, scale: number) {
    const tree = new THREE.Group();
    const trunk = new THREE.Mesh(track(new THREE.CylinderGeometry(0.07, 0.09, 0.6, 6)), mat.trunk);
    trunk.position.y = 0.3;
    tree.add(trunk);
    const tiers: [number, number, number][] = [
      [0.72, 0.95, 1.05],
      [0.56, 0.82, 1.62],
      [0.38, 0.7, 2.12],
    ];
    for (const [radius, height, y] of tiers) {
      const cone = new THREE.Mesh(track(new THREE.ConeGeometry(radius, height, 7)), mat.pine);
      cone.position.y = y;
      tree.add(cone);
      const snow = new THREE.Mesh(track(new THREE.ConeGeometry(radius * 0.62, height * 0.5, 7)), mat.snowCap);
      snow.position.y = y + height * 0.27;
      tree.add(snow);
    }
    tree.position.set(x, 0, z);
    tree.scale.setScalar(scale);
    scene.add(tree);
  }
  addPine(-7.3, -1.0, 1.15);
  addPine(-1.5, -4.2, 1.3);
  addPine(1.6, -4.4, 1.1);
  addPine(7.4, -0.6, 1.2);
  addPine(7.9, 3.4, 0.95);
  addPine(-7.9, 3.6, 0.9);

  /* ---------- Street lamps ---------- */

  function addLamp(x: number, z: number) {
    const lamp = new THREE.Group();
    const pole = new THREE.Mesh(track(new THREE.CylinderGeometry(0.045, 0.06, 2.7, 6)), mat.pole);
    pole.position.y = 1.35;
    lamp.add(pole);
    const head = new THREE.Mesh(track(new THREE.SphereGeometry(0.17, 10, 8)), mat.lamp);
    head.position.y = 2.78;
    lamp.add(head);
    const cap = new THREE.Mesh(track(new THREE.ConeGeometry(0.22, 0.16, 8)), mat.snowCap);
    cap.position.y = 2.98;
    lamp.add(cap);
    // A flat, camera-facing halo: cheap stand-in for a real light bloom.
    const halo = new THREE.Mesh(track(new THREE.CircleGeometry(0.85, 16)), mat.lampGlow);
    halo.position.set(0, 2.78, 0.02);
    lamp.add(halo);
    lamp.position.set(x, 0, z);
    scene.add(lamp);
  }
  addLamp(-4.4, 2.45);
  addLamp(1.25, 2.45);
  addLamp(6.3, 2.45);

  /* ---------- Snowfall (Points, one draw call) ---------- */

  const smallScreen = window.innerWidth < 640;
  const lowCores = (navigator.hardwareConcurrency ?? 8) <= 4;
  const flakeCount = smallScreen || lowCores ? 380 : 760;

  const flakeTexture = (() => {
    const sprite = document.createElement("canvas");
    sprite.width = 32;
    sprite.height = 32;
    const context = sprite.getContext("2d");
    if (context) {
      const gradient = context.createRadialGradient(16, 16, 0, 16, 16, 16);
      gradient.addColorStop(0, "rgba(255,255,255,1)");
      gradient.addColorStop(0.45, "rgba(255,255,255,0.85)");
      gradient.addColorStop(1, "rgba(255,255,255,0)");
      context.fillStyle = gradient;
      context.fillRect(0, 0, 32, 32);
    }
    return track(new THREE.CanvasTexture(sprite));
  })();

  const flakeGeometry = track(new THREE.BufferGeometry());
  const flakePositions = new Float32Array(flakeCount * 3);
  const flakeSpeed = new Float32Array(flakeCount);
  const flakePhase = new Float32Array(flakeCount);
  const FLakeArea = { minX: -9.5, maxX: 9.5, minY: 0, maxY: 9, minZ: -3, maxZ: 6.5 };
  for (let i = 0; i < flakeCount; i += 1) {
    flakePositions[i * 3] = FLakeArea.minX + random() * (FLakeArea.maxX - FLakeArea.minX);
    flakePositions[i * 3 + 1] = FLakeArea.minY + random() * (FLakeArea.maxY - FLakeArea.minY);
    flakePositions[i * 3 + 2] = FLakeArea.minZ + random() * (FLakeArea.maxZ - FLakeArea.minZ);
    flakeSpeed[i] = 0.55 + random() * 0.7;
    flakePhase[i] = random() * Math.PI * 2;
  }
  flakeGeometry.setAttribute("position", new THREE.BufferAttribute(flakePositions, 3));
  const flakeMaterial = track(
    new THREE.PointsMaterial({
      map: flakeTexture,
      size: smallScreen ? 0.13 : 0.115,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.92,
      depthWrite: false,
      color: 0xffffff,
      fog: false,
    }),
  );
  const snowflakes = new THREE.Points(flakeGeometry, flakeMaterial);
  scene.add(snowflakes);

  /* ---------- Renderer sizing and pixel-ratio cap ---------- */

  const maxPixelRatio = () => {
    const dpr = window.devicePixelRatio || 1;
    const width = canvas.clientWidth || 1;
    return Math.min(dpr, width < 520 ? 1.5 : 1.75, 2);
  };

  function resize() {
    const width = canvas.clientWidth;
    const height = canvas.clientHeight;
    if (width < 2 || height < 2) return;
    renderer.setPixelRatio(maxPixelRatio());
    renderer.setSize(width, height, false);
    frameCamera(width, height);
  }

  /* ---------- Parallax (pointer + device tilt) ---------- */

  const parallaxTarget = { x: 0, y: 0 };
  const parallax = { x: 0, y: 0 };

  function onPointerMove(event: PointerEvent) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const margin = 140;
    const inside =
      event.clientX >= rect.left - margin &&
      event.clientX <= rect.right + margin &&
      event.clientY >= rect.top - margin &&
      event.clientY <= rect.bottom + margin;
    if (!inside) {
      parallaxTarget.x = 0;
      parallaxTarget.y = 0;
      return;
    }
    const nx = ((event.clientX - rect.left) / rect.width) * 2 - 1;
    const ny = ((event.clientY - rect.top) / rect.height) * 2 - 1;
    parallaxTarget.x = Math.max(-1, Math.min(1, nx));
    parallaxTarget.y = Math.max(-1, Math.min(1, ny));
  }
  function onPointerLeave() {
    parallaxTarget.x = 0;
    parallaxTarget.y = 0;
  }
  function onDeviceOrientation(event: DeviceOrientationEvent) {
    if (typeof event.gamma === "number") parallaxTarget.x = Math.max(-1, Math.min(1, event.gamma / 25));
    if (typeof event.beta === "number") parallaxTarget.y = Math.max(-1, Math.min(1, (event.beta - 45) / 25));
  }

  /* ---------- Loop control: only render when visible and not hidden ---------- */

  let rafId = 0;
  let running = false;
  let visible = true;
  let lastTime = 0;
  let elapsed = 0;

  function drawFrame(dt: number) {
    // Ease parallax toward the pointer/tilt target.
    const ease = 1 - Math.exp(-dt * 4);
    parallax.x += (parallaxTarget.x - parallax.x) * ease;
    parallax.y += (parallaxTarget.y - parallax.y) * ease;
    camera.position.set(cameraBase.x + parallax.x * 0.85, cameraBase.y - parallax.y * 0.35, cameraBase.z);
    camera.lookAt(lookAt);

    if (!reduceMotion && dt > 0) {
      elapsed += dt;
      const span = FLakeArea.maxY - FLakeArea.minY;
      for (let i = 0; i < flakeCount; i += 1) {
        const yi = i * 3 + 1;
        flakePositions[yi] -= flakeSpeed[i] * dt;
        flakePositions[i * 3] += Math.sin(elapsed * 0.7 + flakePhase[i]) * 0.22 * dt - 0.12 * dt;
        if (flakePositions[yi] < FLakeArea.minY) {
          flakePositions[yi] += span;
          flakePositions[i * 3] = FLakeArea.minX + random() * (FLakeArea.maxX - FLakeArea.minX);
        }
        if (flakePositions[i * 3] < FLakeArea.minX) flakePositions[i * 3] += FLakeArea.maxX - FLakeArea.minX;
      }
      flakeGeometry.attributes.position.needsUpdate = true;
    }

    renderer.render(scene, camera);
  }

  function tick(now: number) {
    if (!running) return;
    rafId = window.requestAnimationFrame(tick);
    const dt = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0;
    lastTime = now;
    drawFrame(dt);
  }

  function start() {
    if (running || disposedFlag || !visible || document.hidden || reduceMotion) return;
    running = true;
    lastTime = 0;
    rafId = window.requestAnimationFrame(tick);
  }

  function stop() {
    running = false;
    if (rafId) window.cancelAnimationFrame(rafId);
    rafId = 0;
  }

  let disposedFlag = false;

  function applyMotionPreference() {
    snowflakes.visible = !reduceMotion;
    if (reduceMotion) {
      stop();
      // Static scene: no falling snow, no parallax loop. Draw one frame.
      parallax.x = 0;
      parallax.y = 0;
      drawFrame(0);
    } else {
      start();
    }
  }

  /* ---------- Listeners ---------- */

  const resizeObserver = new ResizeObserver(() => {
    resize();
    if (reduceMotion || !running) drawFrame(0);
  });
  resizeObserver.observe(canvas);

  const intersectionObserver = new IntersectionObserver(
    (entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
      if (visible) start();
      else stop();
    },
    { rootMargin: "80px" },
  );
  intersectionObserver.observe(canvas);

  function onVisibilityChange() {
    if (document.hidden) stop();
    else start();
  }

  function onMotionChange() {
    reduceMotion = reduceMotionQuery.matches;
    applyMotionPreference();
  }

  function onContextLost(event: Event) {
    event.preventDefault();
    stop();
    fail();
  }

  document.addEventListener("visibilitychange", onVisibilityChange);
  reduceMotionQuery.addEventListener("change", onMotionChange);
  canvas.addEventListener("webglcontextlost", onContextLost);
  const rootElement = document.documentElement;
  if (!reduceMotion) {
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    rootElement.addEventListener("pointerleave", onPointerLeave);
    window.addEventListener("blur", onPointerLeave);
    window.addEventListener("deviceorientation", onDeviceOrientation);
  }

  resize();
  applyMotionPreference();

  /* ---------- Teardown ---------- */

  return () => {
    disposedFlag = true;
    stop();
    resizeObserver.disconnect();
    intersectionObserver.disconnect();
    document.removeEventListener("visibilitychange", onVisibilityChange);
    reduceMotionQuery.removeEventListener("change", onMotionChange);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    window.removeEventListener("pointermove", onPointerMove);
    rootElement.removeEventListener("pointerleave", onPointerLeave);
    window.removeEventListener("blur", onPointerLeave);
    window.removeEventListener("deviceorientation", onDeviceOrientation);
    for (const item of disposables) item.dispose();
    renderer.dispose();
  };
}
