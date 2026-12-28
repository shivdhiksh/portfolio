import * as THREE from "three";

type Point = [number, number, number];
type Ring = [number, number, number, number?];
const { sin, cos, PI } = Math;
const turn = 2 * PI;
const Y = new THREE.Vector3(0, 1, 0);

// The model uses a Y-down local frame, with the front of the mask facing +Z.
function joint(parent: THREE.Object3D, x: number, y: number, z = 0) {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  parent.add(group);
  return group;
}

function mesh(parent: THREE.Object3D, geo: THREE.BufferGeometry, material: THREE.Material) {
  const part = new THREE.Mesh(geo, material);
  parent.add(part);
  return part;
}

function surface(parent: THREE.Object3D, material: THREE.Material, cols: number, rows: number,
  sample: (u: number, v: number) => Point) {
  const vertices: number[] = [], indices: number[] = [], uv: number[] = [];
  for (let j = 0; j <= rows; j++) {
    for (let i = 0; i <= cols; i++) {
      const u = i / cols, v = j / rows;
      vertices.push(...sample(u, v));
      uv.push(u, v);
      if (i && j) {
        const a = (j - 1) * (cols + 1) + i - 1;
        indices.push(a, a + 1, a + cols + 1, a + 1, a + cols + 2, a + cols + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(vertices, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(indices);
  g.computeVertexNormals();
  return mesh(parent, g, material);
}

// Smooth sections [height, half width, half depth, fore/aft offset].
function profile(rings: Ring[]) {
  const curve = new THREE.CatmullRomCurve3(rings.map(([y, w, d]) => new THREE.Vector3(w, y, d)));
  const depth = new THREE.CatmullRomCurve3(rings.map(([y,,,z]) => new THREE.Vector3(0, y, z || 0)));
  return (angle: number, v: number, lift = 0): Point => {
    const { x, y, z } = curve.getPoint(v);
    return [(x + lift) * sin(angle), y, (z + lift) * cos(angle) + depth.getPoint(v).z];
  };
}

function solid(parent: THREE.Object3D, material: THREE.Material, rings: Ring[]) {
  const shape = profile(rings);
  surface(parent, material, 36, rings.length * 3, (u,v) => shape(turn * (u - 0.5), v));
  return shape;
}

function thread(parent: THREE.Object3D, material: THREE.Material, points: Point[], radius = 1.45) {
  const path = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  mesh(parent, new THREE.TubeGeometry(path, points.length * 2, radius, 5), material);
}

function web(parent: THREE.Group, material: THREE.Material, shape: ReturnType<typeof profile>,
  spokes: number, levels: number[]) {
  for (let i = 0; i < spokes; i++) {
    thread(parent, material, Array.from({ length: 14 }, (_, k) =>
      shape(turn * i / spokes, 0.07 + 0.86 * k / 13, 0.35)));
  }
  levels.forEach(v => thread(parent, material, Array.from({ length: 4 * spokes + 1 }, (_, i) =>
    shape(turn * i / (spokes * 4), v + 0.018 * sin(i * PI / 4) ** 2, 0.7))));
}

// One mirrored pattern for both legs. The UVs stay attached to the
// skin as the hips turn and the knees bend. V=0 is the waist.
function suitPanels() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 512;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#343137";
  ctx.fillRect(0, 0, 512, 512);

  // A softer inset follows the front of each thigh down to the boot.
  const inset = new Path2D("M211 26 C128 69 109 124 119 194 S166 297 139 393 L251 420 L275 0 Z");
  ctx.fillStyle = "#2b2931";
  ctx.fill(inset);
  ctx.strokeStyle = "#211f26";
  ctx.lineWidth = 3;
  ctx.stroke(inset);

  // Curved outer panels with a fine raised edge.
  const panel = new Path2D("M230 0 C224 65 160 71 164 154 S227 277 204 428 L316 428 C285 269 371 198 341 115 Q312 50 302 0 Z");
  ctx.fillStyle = "#24232b";
  ctx.fill(panel);
  ctx.strokeStyle = "#19191f";
  ctx.lineWidth = 6;
  ctx.stroke(panel);
  ctx.strokeStyle = "#49454f";
  ctx.lineWidth = 1.5;
  ctx.stroke(panel);

  // Narrow red inserts carry the shoulder accents down the side seams.
  ctx.fillStyle = "#a71925";
  ctx.fill(new Path2D("M236 9 L261 9 C245 88 180 95 196 211 C159 100 223 80 236 9 Z"));

  // The waist yoke dips gently at the center and wraps around the hips.
  const yoke = new Path2D("M0 0 H512 V32 H427 C363 32 325 8 256 8 C184 8 128 47 85 47 H0 Z");
  ctx.fillStyle = "#29272f";
  ctx.fill(yoke);
  ctx.strokeStyle = "#18171e";
  ctx.lineWidth = 5;
  ctx.stroke(yoke);
  ctx.strokeStyle = "#514c55";
  ctx.lineWidth = 1.5;
  ctx.stroke(yoke);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.flipY = false;
  return texture;
}

function hairStyle(head: THREE.Group, reference: HTMLImageElement) {
  // Fine highlights follow each curved lock around the entire head.
  const shades = new Uint8Array(256 * 4);
  for (let i = 0; i < 256; i++) {
    const light = 0.86 + 0.16 * sin(i * 2.51) + 0.09 * sin(i * 0.48) + 0.08 * sin(i * 0.17);
    shades.set([182 * light, 168 * light, 166 * light, 255], i * 4);
  }
  const map = new THREE.DataTexture(shades, 256, 1);
  map.wrapS = THREE.RepeatWrapping;
  map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  const chestnut = [0x723e2b, 0x854931, 0x683825, 0x633724].map(color =>
    new THREE.MeshPhongMaterial({ color, map, shininess: 20, specular: 0x4b332a, side: THREE.DoubleSide }));
  // Sample only chestnut-colored areas of the supplied hair for highlights.
  // The UVs are bound to each lock in its neutral pose, so highlights follow
  // the strands as the character turns. The reverse side uses the fiber map.
  const tint = new THREE.Texture(reference);
  tint.colorSpace = THREE.SRGBColorSpace;
  tint.needsUpdate = true;
  for (const material of chestnut) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.tresses = { value: tint };
      shader.vertexShader = "attribute vec3 lockUv; varying vec3 vLock;\n" + shader.vertexShader
        .replace("#include <begin_vertex>", "#include <begin_vertex>\n vLock = lockUv;");
      shader.fragmentShader = "uniform sampler2D tresses; varying vec3 vLock;\n" + shader.fragmentShader
        .replace("#include <opaque_fragment>", `
          vec4 sampleHair = texture2D(tresses, vLock.xy);
          float hue = sampleHair.g / max(0.0001, sampleHair.r);
          float weight = smoothstep(0.08,0.16,hue)*(1.0-smoothstep(0.46,0.65,hue));
          weight *= sampleHair.a * smoothstep(0.006,0.028,sampleHair.r);
          outgoingLight = mix(outgoingLight, sampleHair.rgb, weight * 0.86 * vLock.z);
          #include <opaque_fragment>`);
    };
  }
  function bindHair(camera: THREE.Camera) {
    const p = new THREE.Vector3();
    const front = new THREE.Vector3();
    const normal = new THREE.Matrix3();
    head.traverse((part) => {
      if (!(part instanceof THREE.Mesh) || !chestnut.includes(part.material)) return;
      const geo = part.geometry;
      const uv = [];
      normal.getNormalMatrix(part.matrixWorld);
      for (let i = 0; i < geo.attributes.position.count; i++) {
        p.fromBufferAttribute(geo.attributes.position, i).applyMatrix4(part.matrixWorld).project(camera);
        front.fromBufferAttribute(geo.attributes.normal,i).applyMatrix3(normal).normalize();
        uv.push(0.5 + p.x/2,0.5 + p.y/2, THREE.MathUtils.smoothstep(front.z, -0.25, 0.4));
      }
      geo.setAttribute("lockUv", new THREE.Float32BufferAttribute(uv, 3));
    });
  }
  const locks = joint(head, 0, -190, -50);
  // A continuous crown under the swept bangs, tapering into a curtain at the nape.
  surface(head, chestnut[3], 64, 30, (u,v) => {
    const a = (u - 0.5) * turn;
    const arc = v * (0.92 + 1.51 * THREE.MathUtils.smoothstep(Math.abs(a), 0.3, 1.95));
    const taper = sin(arc) * (1 - .22 * THREE.MathUtils.smoothstep(arc, 1.45, 2.25));
    return [244 * sin(a) * taper, -180 - 278 * cos(arc), 228 * cos(a) * taper - 16];
  });

  function lock(parent: THREE.Group, path: Point[], width: number, tone: number, axis: Point) {
    const curve = new THREE.CatmullRomCurve3(path.map(p => new THREE.Vector3(...p)));
    const normal = new THREE.Vector3(...axis);
    const centers = curve.getPoints(32);
    const frames = centers.map((center, i) => {
      const tangent = curve.getTangent(i / 32);
      const across = normal.clone().cross(tangent).normalize();
      return { center, across, out: tangent.cross(across) };
    });
    surface(parent, chestnut[tone], 24, 32, (u,v) => {
      const { center, across, out } = frames[Math.round(v * 32)];
      const radius = width * Math.pow(Math.max(0, sin(v * PI)), 0.63) * (1.36 - v * 0.76);
      const a = turn * u;
      const p = center.clone().addScaledVector(across, cos(a) * radius)
        .addScaledVector(out, sin(a) * radius * 0.48);
      return [p.x, p.y, p.z];
    });
  }
  // Sweep the back locks over the crown, then let the lengths curl
  // independently. Keep a darker inner layer between the tapered ends.
  for (let i = 0; i <= 20; i++) {
    const a = 1.365 + i * (turn - 2.73) / 20;
    const phase = i * 2.4;
    const path: Point[] = [];
    const outer = i % 2 === 0;
    const length = 372 + 38 * cos(a - PI) + 29 * sin(phase) - (outer ? 0 : 24);
    for (let j = 0; j <= 22; j++) {
      const t = j / 22;
      const arc = Math.min(1, t / .42) * PI / 2;
      const fall = Math.max(0, (t - .42) / .58);
      const ripple = sin(10 * fall + phase);
      const radius = (231 + (outer ? 4 : -10) + 9 * sin(phase) +
        fall * (15 * ripple - 29 * fall)) * sin(arc);
      const b = a + .22 * (1 - t) + .08 * sin(t * 12 + i * .56) + .12 * fall * ripple;
      path.push([radius * sin(b), -279 * cos(arc) + length * fall,
        radius * cos(b) + 46 - 38 * t]);
    }
    lock(locks, path, outer ? 51 : 61, i % 4, [sin(a), 0, cos(a)]);
  }
  for (const side of [-1, 1]) {
    const curl: Point[] = [[80,-372,83],[176,-309,84],[212,-193,82],[204,-93,71],
      [186,-21,71],[214,64,50],[190,135,28],[207,173,25]];
    lock(head, curl.map(([x,y,z]) => [side*x,y,z]), 35, 0, [0,0,1]);
  }
  lock(head, [[13,-437,31],[-82,-420,58],[-161,-369,102],[-219,-284,99],
    [-251,-169,55],[-221,-86,47]], 63, 2, [0,0,1]);
  lock(head, [[56,-407,58],[-31,-404,126],[-144,-332,162],[-202,-279,136],
    [-241,-206,110],[-231,-121,78]], 70, 0, [0,0,1]);
  lock(head, [[43,-418,43],[13,-363,164],[-92,-297,204],[-172,-248,164],
    [-221,-198,129],[-221,-122,121],[-226,-42,87]], 65, 0, [0,0,1]);
  lock(head, [[69,-361,99],[32,-332,161],[-38,-312,211],[-124,-238,189],
    [-199,-192,150],[-227,-115,98]], 31, 1, [0,0,1]);
  lock(head, [[19,-413,49],[99,-367,118],[142,-312,146],[196,-240,114],
    [218,-133,85],[211,-85,68]], 38, 2, [0,0,1]);
  lock(head, [[-183,-228,132],[-196,-136,119],[-188,-55,116],[-155,10,146],
    [-140,53,135],[-177,83,126]], 26, 1, [0,0,1]);
  lock(head, [[-180,-225,89],[-226,-182,108],[-233,-94,102],[-219,-12,62],
    [-247,53,44],[-232,102,31],[-252,173,24],[-193,215,12]], 42, 2, [-1,0,0.8]);
  lock(locks, [[-174,-53,-58],[-234,31,-33],[-201,140,-45],[-240,228,-72],
    [-243,305,-86],[-204,364,-64],[-170,381,-88]], 76, 2, [-1,0,.75]);
  lock(locks, [[-212,-55,-60],[-239,85,-62],[-209,179,-115],[-242,237,-133],
    [-251,302,-134],[-211,345,-138]], 22, 0, [-1,0,.3]);
  lock(locks, [[-184,28,31],[-228,110,18],[-210,178,7],[-242,256,-48],
    [-233,324,-39],[-193,367,-46]], 43, 1, [-1,0,.77]);
  // Thinner flyaways trace the swept fringe and the longer waves at the neck.
  lock(head, [[32,-377,145],[-28,-310,213],[-99,-274,205],[-173,-243,188],
    [-222,-177,127],[-201,-95,137]], 8, 1, [0,0,1]);
  lock(head, [[125,-343,134],[195,-232,123],[227,-158,111],
    [202,-84,96],[185,-31,91],[198,15,88]], 9, 0, [0,0,1]);
  lock(locks, [[-216,-61,55],[-267,24,36],[-233,134,63],[-249,202,4],
    [-261,301,-115],[-198,360,-77]], 6, 1, [-1,0,.75]);
  lock(locks, [[-219,11,-92],[-241,101,-55],[-224,170,-88],[-253,247,-134],
    [-227,343,-141],[-170,357,-121]], 10, 0, [-1,0,.6]);
  return { locks, map, tint, bindHair };
}

export function createSpidyRig(reference: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context) return null;
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setSize(780, 988, false);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-557, 557, 705.5, -705.5, 1, 5000);
  camera.position.set(0,-250,2550);
  camera.lookAt(0,-705.5,0);
  const fabric = (color: number, shininess = 18, specular = 0x16151a) =>
    new THREE.MeshPhongMaterial({ color, shininess, specular, side: THREE.DoubleSide });
  const suit = fabric(0x333036, 13, 0x0d0c0d);
  const red = fabric(0xb71721, 21, 0x2d191a);
  const sole = fabric(0x780a17);
  const seam = fabric(0x300c10, 12, 0x080404);
  const glass = fabric(0xcdd4e5, 46, 0x5c616d);
  glass.emissive.setHex(0x868899);
  const key = new THREE.DirectionalLight(0xffeee3, 2.35);
  key.position.set(-4, 6, 6);
  const rim = new THREE.DirectionalLight(0xcce4ff, 1.42);
  rim.position.set(5, 2, -4);
  const warm = new THREE.DirectionalLight(0xffba9a, 0.95);
  warm.position.set(-5, 3, -4);
  scene.add(key, rim, warm, new THREE.HemisphereLight(0xffffff, 0x8b8186, 1.19));

  const ball = new THREE.SphereGeometry(1, 28, 20);
  function oval(parent: THREE.Group, material: THREE.Material, x: number, y: number, z: number,
    rx: number, ry: number, rz: number) {
    const part = mesh(parent, ball, material);
    part.position.set(x, y, z);
    part.scale.set(rx, ry, rz);
    return part;
  }
  const root = joint(scene, 0, 0);
  root.scale.y = -1;
  const torso = joint(root, 0, 850);
  const head = joint(torso, 0, -295, 10);
  const { locks, map, tint, bindHair } = hairStyle(head, reference);
  oval(torso, suit, 0,-285,0, 54,68,53);
  const skull = profile([[-393,1,1],[-356,137,134],[-278,189,177],[-186,201,194],
    [-94,195,185,3],[-33,161,154,13],[6,99,103,40],[18,1,1,62]]);
  // Keep the broad cheeks and a short, softly rounded chin.
  function mask(a: number, v: number, lift = 0): Point {
    const [x,y,z] = skull(a,v,lift);
    const jaw = THREE.MathUtils.smoothstep(y, -92, 0);
    const chin = Math.max(0, cos(a));
    return [x * (1 - 0.052 * jaw * chin), y - 14 * jaw * (1 - chin) * sin(PI*v),
      z + 5 * jaw * chin * chin];
  }
  surface(head, suit, 64, 42, (u,v) => mask((u - 0.5)*turn, v));
  for (const side of [-1,1]) {
    for (const lens of [false,true]) {
      // Two nested convex lens shells share the mask's curvature.
      surface(head, lens ? glass : red, 32, 14, (u,v) => {
        const f = lens ? 0.079 + u * 0.768 : u;
        const a = side * (0.064 + f * 0.961);
        const top = 0.59 - 0.222 * (1 - (1 - f) ** 2.37);
        const lower = 0.606 + 0.071 * sin(f * PI) - 0.234 * f ** 3.7;
        const s = lens ? 0.132 + 0.732 * v : v;
        const bevel = Math.min(1, 24 * Math.min(u, v, 1-u, 1-v));
        const height = lens ? 6.3 + 2.6 * sin(PI*v) * sin(PI*u) : 0.25 + 5.7 * bevel;
        return mask(a, top + (lower - top) * s, height);
      });
    }
  }
  const trunk = profile([
    [-278,46,47],[-250,101,66],[-207,118,93,7],[-167,110,91,6],[-110,83,63],
    [-75,76,58],[-28,111,81,-6],[20,132,93,-12],[63,121,83,-8],[100,87,60,-6],
  ]);
  surface(torso, suit, 48, 28, (u,v) => trunk((u - .5)*turn, v * 5/9));
  const piping = fabric(0x211d22);
  for (const side of [-1,1]) {
    thread(torso, piping, Array.from({length: 15},(_, i) => trunk(
      side * i * 0.095, 0.555 - 0.066 * i/14, 0.8)), 1.15);
    surface(torso, red, 12, 12, (u,v) => trunk(side*(0.65 + 1.31*u + 0.43*v - 0.125*sin(PI*v)),
      0.065 + v * (0.327 - 0.079*u), 1.5));
    for (let i=0;i<4;i++) {
      const path = [
        [[0.12,0.216],[0.40,0.166],[0.34,0.113]],
        [[0.1,0.228],[0.58,0.199],[0.63,0.15]],
        [[0.1,0.249],[0.55,0.294],[0.42,0.38]],
        [[0.1,0.258],[0.25,0.326],[0.17,0.406]],
      ][i];
      surface(torso, red, 3, 12, (u,v) => {
        const k = v > 0.5 ? 1 : 0;
        const t = v * 2 - k;
        const [a,b] = path[k], [c,d] = path[k+1];
        const thickness = (u - 0.5) * (1 - v ** 4);
        return trunk(side*(a+(c-a)*t + thickness*0.099), b+(d-b)*t + (i<2 ? 1 : -1)*thickness*0.024, 4);
      });
    }
  }
  surface(torso, red, 12, 26, (u,v) => trunk(
    (2*u-1) * (0.115 + 0.027*cos(v * turn)) * Math.pow(sin(v*PI),0.62), 0.175 + 0.185*v, 5));

  const panels = suitPanels();
  const leggings = fabric(0xffffff, 10, 0x0b0a0c);
  leggings.map = panels;
  const temp = new THREE.Vector3();
  const pole = new THREE.Vector3();
  function leg(side: number) {
    const thigh = joint(root, 0,0);
    const calf = joint(root, 0,0);
    const foot = joint(root, 0,0);
    // Skin each half of the hip to the corresponding thigh. The two
    // centerlines meet at the waist, then separate below the hip crease.
    const pant = profile([[15,64,74,-7],[58,65,73,-4],[114,56,61],
      [161,47,50],[190,45,46],[206,38,38],[224,1,1]]);
    const bindings: { hip: THREE.Vector3; leg: THREE.Vector3; weight: number }[] = [];
    const geometry = surface(root, leggings, 36, 24, (u,v) => {
      const a = (u - 0.25) * turn;
      const arc = THREE.MathUtils.clamp((u - 1/6) * 1.5, 0, 1);
      const h = Math.min(1, v * 2);
      const hip = new THREE.Vector3(...trunk(side * PI * arc, (5 + 4*h)/9));
      if (u < 1/6 || u > 5/6) hip.z *= Math.min(u, 1-u) * 6;
      const leg = new THREE.Vector3(...pant(side * a, Math.max(0, (v - .25) / .75)));
      const weight = THREE.MathUtils.smootherstep(h, 0.38, 1);
      bindings.push({ hip, leg, weight });
      return hip.toArray();
    }).geometry;
    const vertex = new THREE.Vector3(), target = new THREE.Vector3();
    function skin() {
      const positions = geometry.getAttribute("position");
      bindings.forEach(({ hip, leg, weight }, i) => {
        vertex.copy(hip).applyQuaternion(torso.quaternion).add(torso.position);
        target.copy(leg).applyQuaternion(thigh.quaternion).add(thigh.position);
        vertex.lerp(target, weight);
        positions.setXYZ(i, vertex.x, vertex.y, vertex.z);
      });
      positions.needsUpdate = true;
      geometry.computeVertexNormals();
      // The interior triangles between the legs must not darken the
      // center of the suit where the two halves still share a seam.
      const normals = geometry.getAttribute("normal");
      for (let row = 0; row < 10; row++) {
        const blend = 1 - THREE.MathUtils.smoothstep(row, 5, 10);
        for (const col of [6, 30]) {
          const i = row * 37 + col;
          vertex.fromBufferAttribute(normals, i);
          target.fromBufferAttribute(normals, i + (col === 6 ? 1 : -1));
          target.x = 0;
          vertex.lerp(target, blend).normalize();
          normals.setXYZ(i, vertex.x, vertex.y, vertex.z);
        }
      }
    }
    solid(calf, suit, [[-38,1,1],[-10,42,42],[20,45,46],[109,38,37],[144,1,1]]);
    const boot = solid(calf, red, [[29,46,47],[32,54,53],[49,53,52],[103,45,44],[143,40,41],[164,35,36]]);
    web(calf, seam, boot, 10, [0.25,0.54,0.8]);
    // Rounded heel, rising instep and a toe box that flattens over the sole.
    const shoe = profile([[-26,35,33],[-5,41,43,1],[14,49,60,13],[33,57,88,34],
      [54,63,106,50],[78,64,113,55],[104,63,114,55]]);
    const toe = (a: number, v: number, lift = 0): Point => {
      const [x,y,z] = shoe(a,v,lift);
      return [x * (1 + 0.032 * sin(2*a)**2 * v), y + 12 * cos(a) * sin(v*PI) - 6 * cos(a)**2 * v, z];
    };
    surface(foot, red, 48, 24, (u,v) => toe((u-.5)*turn,v));
    // The strands flare from the ankle over the toe box, then meet the sole.
    for (let i=0; i<12; i++) {
      const a = (i+0.5)*turn/12;
      thread(foot, seam, Array.from({length: 18}, (_,j) => toe(a,0.12+j*0.049,0.65)),1.8);
    }
    for (const v of [0.33,0.57,0.79]) {
      thread(foot, seam, Array.from({length: 61}, (_,j) => {
        const a = j*turn/60;
        return toe(a, v + 0.016*cos(a*6)**2 - 0.04 * cos(a),1);
      }),1.75);
    }
    const rubber = profile([[98,64,114,55],[103,65,115,55],[117,63,114,55],[120,57,111,55],[121,1,1,55]]);
    surface(foot,sole,48,16,(u,v) => {
      const a = (u - 0.5) * turn;
      const [x,y,z] = rubber(a,v);
      return [x*(1 + 0.032*sin(2*a)**2), y - 5 * cos(a)**2, z];
    });
    return (shift: number, drop: number, step: number, lift: number, lean: number) => {
      thigh.position.set(shift + side * 64, 869 + drop, 0);
      foot.position.set(side * 132 + step, 1213 - lift, side * 12 - 30 + lift * 0.7);
      foot.rotation.set(lift * 0.005, 0.046 + side * 0.156, 0);
      if (side > 0) {
        // Turn the sole towards the wall as the knee folds forward.
        foot.position.lerp(target.set(81, 1022, -41), lean);
        foot.rotation.set(-PI/2 * lean, .20 * (1 - lean), 0, "YXZ");
      } else {
        foot.position.lerp(target.set(-71, 1213, -23), lean);
      }
      const length = temp.subVectors(foot.position, thigh.position).length();
      temp.normalize();
      const along = (length * length + 189 ** 2 - 156 ** 2) / (2 * length);
      const bend = Math.sqrt(Math.max(0, 189 ** 2 - along ** 2));
      pole.set(side * (0.49 + (side > 0 ? -.45 : 3) * lean), 0, 1);
      pole.addScaledVector(temp, -pole.dot(temp)).normalize();
      calf.position.copy(thigh.position).addScaledVector(temp, along).addScaledVector(pole, bend);
      thigh.quaternion.setFromUnitVectors(Y, temp.subVectors(calf.position, thigh.position).normalize());
      skin();
      calf.quaternion.setFromUnitVectors(Y, temp.subVectors(foot.position, calf.position).normalize());
    };
  }
  const leftLeg = leg(-1), rightLeg = leg(1);

  function arm(side: number) {
    const shoulder = joint(torso, side * 116, -207, 10);
    solid(shoulder, suit, [[-41,1,1],[-25,34,36],[13,42,43],[85,34,35],[151,30,30],[170,1,1]]);
    const elbow = joint(shoulder, 0, 132);
    oval(elbow, suit, 0, -3, 0, 32, 35, 32);
    solid(elbow, suit, [[-30,1,1],[-7,32,32],[34,37,36],[85,32,32],[98,1,1]]);
    const glove = solid(elbow, red, [[50,35,35],[54,38,39],[85,35,35],[118,29,30],[136,31,29],[148,24,23]]);
    web(elbow,seam,glove,8,[0.22,0.51,0.74]);
    const wrist = joint(elbow, 0, 122);
    // Local +Z is the back of the glove. Fingers close towards the palm
    // (-Z), and the thumb is on the radial side of each mirrored hand.
    const hand = solid(wrist, red, [[-15,23,21],[0,30,27],[24,40,25],[47,42,20],[58,35,16],[62,1,1]]);
    web(wrist,seam,hand,9,[0.31,0.64]);
    const fingers = [54,62,57,44].map((length, i) => {
      const n = side * (i - 1.5);
      const base = joint(wrist, n * 19, 47 - (i === 3 ? 6 : 0));
      const mid = joint(base, 0, length * .44);
      const tip = joint(mid, 0, length * .32);
      const r = i === 3 ? 9 : 10;
      oval(base, red, 0, length*.22, 0, r, length*.22 + 7, r+1);
      oval(mid, red, 0, length*.16, 0, r*.94, length*.16 + 6, r);
      oval(tip, red, 0, length*.12, 0, r*.86, length*.12 + 6, r*.92);
      oval(mid, seam, 0, 1, 0, r*.98, 1.6, r*1.04);
      return { base, mid, tip, n };
    });
    const thumb = joint(wrist, -side*28, 18, -9);
    const thumbTip = joint(thumb, 0, 28);
    oval(thumb, red, 0, 13, 0, 15, 23, 15);
    oval(thumbTip, red, 0, 11, 0, 12, 20, 12);

    // Orient the entire forearm in torso space. Keep the wrist aligned
    // with it and let the hand bend a little during the wave.
    const axis = new THREE.Vector3(), across = new THREE.Vector3(), back = new THREE.Vector3();
    const basis = new THREE.Matrix4();
    const orientation = new THREE.Quaternion(), inverse = new THREE.Quaternion();
    const foldedArm = new THREE.Quaternion().setFromUnitVectors(Y,
      new THREE.Vector3(-side*.18, side > 0 ? .35 : .75, 1).normalize());
    function aim(x: number, y: number, z: number, palmOut: boolean) {
      axis.set(x,y,z).normalize();
      back.set(0,0,palmOut ? -1 : 1);
      across.crossVectors(axis, back).normalize();
      back.crossVectors(across, axis);
      orientation.setFromRotationMatrix(basis.makeBasis(across,axis,back));
      orientation.premultiply(inverse.copy(shoulder.quaternion).invert());
    }
    return { shoulder, elbow, wrist, pose(fold: number, raised: number, wave: number, time: number) {
      shoulder.quaternion.slerp(foldedArm, fold);
      elbow.rotateY(side * 1.1);
      if (raised > 0) {
        aim(.44 + .18*wave, -1, .19, true);
        elbow.quaternion.slerp(orientation, raised);
      }
      aim(-side, -.17, side > 0 ? .12 : .18, false);
      elbow.quaternion.slerp(orientation, fold);
      wrist.rotation.set(.08 - fold*.26, 0, -.07*side + raised*(.1 + .26*wave));
      const curl = 1 - raised - .52*fold;
      thumb.rotation.set(-.95 + .8*raised, 0, side*(.26 + .68*raised));
      thumbTip.rotation.z = -side * (1.2*curl + .16);
      fingers.forEach(({base,mid,tip,n},i) => {
        base.rotation.z = -n * (.04 + .16*raised);
        base.rotation.x = -.96*curl - .05 + .06*sin(time*10-i*.35)*raised;
        mid.rotation.x = -1.48*curl - .06;
        tip.rotation.x = -.97*curl - .05;
      });
    }};
  }
  const left = arm(-1), right = arm(1);

  // Project the supplied highlights from the reference angle once,
  // before the animation turns the character towards the wall.
  root.rotation.y = .662;
  root.position.y = 13;
  torso.position.set(-14,854,0);
  torso.rotation.z = .043;
  head.rotation.set(.044,.047,.038);
  scene.updateMatrixWorld(true);
  camera.updateMatrixWorld();
  bindHair(camera);

  function render(time: number, lookX = 0, lookY = 0, orbit = 0, scrollTurn = 0) {
    const ease = (n: number) => THREE.MathUtils.smootherstep(n, 0, 1);
    // Start in the wall pose, step out to greet, then ease back to rest.
    const unfold = ease((time - 1.22) / 1.04);
    const rest = ease((time - 4.48) / 1.18);
    // On touch screens, scrolling up brings the resting pet off the wall.
    const stand = scrollTurn * rest;
    const lean = 1 - unfold + rest - stand;
    const fold = 1 - ease((time - 1.17) / .86) + ease((time - 4.68) / .96) * (1 - scrollTurn);
    const raised = ease((time - 2.04) / .69) * (1 - ease((time - 3.95) / .62));
    const wave = sin((time - 2.62) * 10.4) * raised;
    const breath = sin(time * 2.3);
    const stride = sin(PI * lean);
    const shift = -6 + 9 * raised;
    const down = 5 + 5 * lean + 16 * stride + 2 * breath;
    root.rotation.y = orbit + .1 - 1.57 * lean + stand * (.24 + .095 * sin(time * 1.4));
    root.position.y = 13;
    torso.position.set(shift, 850 + down, 0);
    torso.rotation.set(.245*lean + .012*breath, -.11*raised, .035 + .06*lean);
    leftLeg(shift,down,0,0,lean);
    rightLeg(shift,down,15,62*stride,lean);
    head.rotation.set(.045 - .14*lean + .06*sin(time*6)*raised - .095*lookY,
      .77*lean + .2*lookX + .042*sin(time*1.65), -.07*raised - .12*lean + .022*breath);
    locks.rotation.z = .12*stride + .04*sin(time*2.3-.72) + .025*wave;
    locks.rotation.y = -.18*stride + .03*sin(time*1.93);
    left.shoulder.rotation.set(-.04, 0, .24 + .04*breath);
    left.elbow.rotation.set(.23, 0, -.12);
    left.pose(fold,0,0,time);
    right.shoulder.rotation.set(-.05 + .48*raised, 0, -.26 - 1.21*raised);
    right.elbow.rotation.set(.24,0,.09);
    right.pose(fold,raised,wave,time);
    renderer.render(scene, camera);
    // Fade the wall when the foot leaves it or the visitor turns the model.
    return ease((lean - .65) / .35) * ease((cos(orbit) - .92) / .08);
  }
  return {
    canvas, render,
    dispose() {
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      scene.traverse((node) => {
        if (node instanceof THREE.Mesh) {
          geometries.add(node.geometry);
          materials.add(node.material);
        }
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      panels.dispose();
      tint.dispose();
      map.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
