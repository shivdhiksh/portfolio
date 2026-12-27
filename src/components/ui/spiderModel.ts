import * as THREE from "three";

const SIZE = 300;
const vertical = new THREE.Vector3(0, 1, 0);

export function createSpiderModel() {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  } catch {
    return null;
  }
  renderer.setSize(SIZE * 2, SIZE * 2, false);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(34, 1, 1, 800);
  camera.position.z = 490;
  const body = new THREE.Group();
  scene.add(body);
  scene.add(new THREE.HemisphereLight(0xd8faff, 0x486086, 1.45));
  const key = new THREE.DirectionalLight(0xe1fdff, 3.8);
  key.position.set(-4, 5, 6);
  const rim = new THREE.DirectionalLight(0x05dcff, 5);
  rim.position.set(5, -1, 1);
  const back = new THREE.DirectionalLight(0x477cfe, 4);
  back.position.set(-3, -4, -1);
  scene.add(key, rim, back);

  const shell = new THREE.MeshStandardMaterial({ color: 0x19435b, metalness: 0.54, roughness: 0.28 });
  const titanium = new THREE.MeshStandardMaterial({ color: 0x5494aa, metalness: 0.56, roughness: 0.24 });
  const socket = new THREE.MeshStandardMaterial({ color: 0x061522, metalness: 0.32, roughness: 0.42 });
  const cyan = new THREE.MeshBasicMaterial({ color: 0x44edff });
  const signal = new THREE.MeshBasicMaterial({ color: 0xff314b });
  const lens = new THREE.MeshBasicMaterial({ color: 0xe5ffff });
  const sphere = new THREE.SphereGeometry(1, 28, 20);
  const strut = new THREE.CylinderGeometry(0.66, 1, 1, 12);
  const ring = new THREE.TorusGeometry(6, 0.85, 8, 36);

  function oval(parent: THREE.Object3D, material: THREE.Material, x: number, y: number, z: number,
    width: number, height = width, depth = width) {
    const mesh = new THREE.Mesh(sphere, material);
    mesh.scale.set(width, height, depth);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }

  // Arched armor plates, inset seams, and a raised targeting emblem.
  oval(body, socket, 0, 17, 15, 19, 25, 15);
  oval(body, titanium, 0, 19, 17, 18.8, 23.5, 15.2);
  oval(body, shell, 0, 19, 19, 18, 23, 15);
  const emblem = new THREE.Mesh(ring, signal);
  emblem.position.set(0, 19, 33.4);
  body.add(emblem);
  oval(body, signal, 0, 19, 34, 0.7, 10, 0.7);
  oval(body, signal, 0, 19, 34, 9, 0.7, 0.7);
  oval(body, socket, 0, -9, 15, 14, 16, 11);
  oval(body, shell, 0, -9, 18, 13.8, 15.3, 11);
  for (const side of [-1, 1]) {
    oval(body, cyan, side * 16, 18, 25, 0.85, 8, 1);
    for (const [x, y, z, r] of [[4, -17, 26, 2.7], [9, -13, 25, 1.8], [11, -9, 24, 1.1]]) {
      oval(body, socket, side * x, y, z, r + 1.1);
      oval(body, cyan, side * x, y, z + 1, r);
      oval(body, lens, side * x - 0.4, y + 0.3, z + 1.6, r * 0.72);
    }
    oval(body, titanium, side * 8, -24, 15, 2.2, 6.8, 2).rotation.z = side * 0.29;
    oval(body, titanium, side * 3, -25, 16, 1.3, 5.4, 1.5).rotation.z = -side * 0.21;
  }

  function limb(radius: number) {
    const part = new THREE.Mesh(strut, titanium);
    const inlay = new THREE.Mesh(strut, shell);
    const light = new THREE.Mesh(strut, cyan);
    scene.add(part, inlay, light);
    const direction = new THREE.Vector3();
    return (a: THREE.Vector3, b: THREE.Vector3) => {
      direction.subVectors(b, a);
      const length = direction.length();
      part.position.lerpVectors(a, b, 0.5);
      part.scale.set(radius, length, radius);
      part.quaternion.setFromUnitVectors(vertical, direction.normalize());
      inlay.position.copy(part.position);
      inlay.position.z += radius * 0.39;
      inlay.quaternion.copy(part.quaternion);
      inlay.scale.set(radius * 0.77, length * 0.84, radius * 0.77);
      light.position.lerpVectors(a, b, 0.58);
      light.position.z += radius;
      light.scale.set(0.48, length * 0.5, 0.48);
      light.quaternion.copy(part.quaternion);
    };
  }

  const legs = Array.from({ length: 8 }, () => {
    const upper = limb(4.5);
    const lower = limb(3.5);
    const tip = limb(1.9);
    const hip = new THREE.Vector3();
    const knee = oval(scene, socket, 0, 0, 0, 5);
    const pin = oval(scene, titanium, 0, 0, 0, 3.9);
    const led = oval(scene, cyan, 0, 0, 0, 1.9);
    const ankle = oval(scene, socket, 0, 0, 0, 3);
    const foot = oval(scene, cyan, 0, 0, 0, 1.6);
    return (hx: number, hy: number, kx: number, ky: number, kz: number, ax: number, ay: number,
      fx: number, fy: number, lift: number) => {
      hip.set(hx, -hy, 12);
      knee.position.set(kx, -ky, kz);
      pin.position.copy(knee.position);
      pin.position.z += 2.6;
      led.position.copy(knee.position);
      led.position.z += 5.3;
      ankle.position.set(ax, -ay, 5 + lift * 16);
      foot.position.set(fx, -fy, lift * 16);
      upper(hip, knee.position);
      lower(knee.position, ankle.position);
      tip(ankle.position, foot.position);
    };
  });

  return {
    legs,
    draw(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, sway: number, scale: number) {
      body.rotation.set(0.1 + sway * 0.045, sway * 0.16, -angle, "ZXY");
      renderer.render(scene, camera);
      const size = SIZE * scale;
      ctx.save();
      ctx.shadowColor = "rgba(0, 2, 9, 0.85)";
      ctx.shadowBlur = 9 * scale;
      ctx.shadowOffsetY = 7 * scale;
      ctx.drawImage(renderer.domElement, x - size / 2, y - size / 2, size, size);
      ctx.restore();
    },
    dispose() {
      for (const geometry of [sphere, strut, ring]) geometry.dispose();
      for (const material of [shell, titanium, socket, cyan, signal, lens]) material.dispose();
      renderer.dispose();
    },
  };
}
