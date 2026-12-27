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
    return [244 * sin(a) * sin(arc), -180 - 278 * cos(arc), 228 * cos(a) * sin(arc) - 16];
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
  for (let i = 0; i <= 16; i++) {
    const a = 1.365 + i * (turn - 2.73) / 16;
    const offset = i * 0.71;
    const path: Point[] = [];
    for (let j = 0; j < 12; j++) {
      const t = j / 11;
      const radius = 236 * sin(Math.min(1, t * 2.8) * PI / 2) + 15 * sin(15 * t + offset * 0.53);
      const b = a + 0.125 * sin(t * 15 + offset * .29);
      path.push([radius * sin(b) * (1 + 0.056 * sin(t * PI)), -241 + (614 + 27 * sin(offset)) * t,
        radius * cos(b) + 30 - t * 18]);
    }
    lock(locks, path, 64, i % 4, [sin(a), 0, cos(a)]);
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
  const trunk = solid(torso, suit, [
    [-278,46,47],[-248,111,67],[-203,129,97,9],[-161,118,95,9],[-105,78,61],
    [-69,73,57],[-12,110,86,-9],[31,124,100,-14],[68,93,73,-12],[85,3,4],
  ]);
  const piping = fabric(0x211d22);
  for (const side of [-1,1]) {
    thread(torso, piping, Array.from({length: 15},(_, i) => trunk(
      side * i * 0.095, 0.59 - 0.074 * i/14, 0.8)), 1.15);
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

  const temp = new THREE.Vector3();
  const pole = new THREE.Vector3();
  function leg(side: number) {
    const thigh = joint(root, 0,0);
    const calf = joint(root, 0,0);
    const foot = joint(root, 0,0);
    solid(thigh, suit, [[-49,1,1],[-20,57,65,-9],[24,68,77,-7],[87,61,64],
      [168,47,49],[195,45,45],[227,1,1]]);
    solid(calf, suit, [[-38,1,1],[-10,44,45],[20,46,46],[109,38,37],[144,1,1]]);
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
    return (shift: number, drop: number, step: number, lift: number) => {
      thigh.position.set(shift + side * 64, 869 + drop, 0);
      foot.position.set(side * 143 + step, 1213 - lift, -side - 54 + lift * 0.7);
      foot.rotation.set(lift * 0.005, 0.062 + side * 0.035, 0);
      const length = temp.subVectors(foot.position, thigh.position).length();
      temp.normalize();
      const along = (length * length + 189 ** 2 - 156 ** 2) / (2 * length);
      const bend = Math.sqrt(Math.max(0, 189 ** 2 - along ** 2));
      pole.set(side * 0.49, 0, 1);
      pole.addScaledVector(temp, -pole.dot(temp)).normalize();
      calf.position.copy(thigh.position).addScaledVector(temp, along).addScaledVector(pole, bend);
      thigh.quaternion.setFromUnitVectors(Y, temp.subVectors(calf.position, thigh.position).normalize());
      calf.quaternion.setFromUnitVectors(Y, temp.subVectors(foot.position, calf.position).normalize());
    };
  }
  const leftLeg = leg(-1), rightLeg = leg(1);

  function arm(side: number) {
    const shoulder = joint(torso, side * 119, -209, 13);
    solid(shoulder, suit, [[-41,1,1],[-25,37,38],[13,45,46],[85,35,36],[151,32,31],[170,1,1]]);
    const elbow = joint(shoulder, 0, 132);
    oval(elbow, suit, 0, -3, 0, 32, 35, 32);
    solid(elbow, suit, [[-30,1,1],[-7,32,32],[34,37,36],[85,32,32],[98,1,1]]);
    const glove = solid(elbow, red, [[50,35,35],[54,38,39],[85,35,35],[118,29,30],[136,31,29],[148,24,23]]);
    web(elbow,seam,glove,8,[0.22,0.51,0.74]);
    const wrist = joint(elbow, 0, 122);
    const hand = solid(wrist, red, [[-15,23,21],[-1,30,29],[24,41,34],[48,44,32],[65,33,24],[70,1,1]]);
    web(wrist,seam,hand,9,[0.31,0.59]);
    const fingers = [-1.5,-0.5,0.5,1.5].map((n) => {
      const finger = joint(wrist, n * 20, 47);
      const length = 33 - 4 * Math.abs(n) - 2 * n;
      oval(finger, red, 0, length * 0.46, 0, 14, length*0.77, 16);
      oval(finger, seam, 0, length, 0, 10, 2, 11);
      const tip = joint(finger,0,length);
      oval(tip, red, 0, length*0.43,0, 12,length*0.85,15);
      return { finger, tip };
    });
    const thumb = oval(wrist, red, -side*39, 33, 19, 19, 32, 21);
    return { shoulder, elbow, wrist, flex(open: number, time: number) {
      thumb.rotation.z = side * (0.22 + open * 0.61);
      fingers.forEach(({finger,tip},i) => {
        finger.rotation.z = (1.5-i) * 0.195 * open;
        finger.rotation.x = (1-open)*1.1 + 0.1*sin(time*10-i*0.35)*open;
        tip.rotation.x = 1.41 - 1.32 * open;
      });
    }};
  }
  const left = arm(-1), right = arm(1);

  let bound = false;
  function render(time: number, lookX = 0, lookY = 0, orbit = 0) {
    const ease = (n: number) => THREE.MathUtils.smootherstep(n, 0, 1);
    const t = Math.max(0, time - 1.18);
    const spin = ease(time / 1.42);
    const jump = sin(PI * spin);
    const step = ease((t - 0.22) / 0.62);
    const rise = sin(step * PI);
    const settle = ease((t - 2.74) / 1.08);
    const raised = ease((t - 0.63) / 0.67) * (1 - ease((t - 2.43) / 0.77));
    const wave = sin((t - 1.09) * 10.4) * raised;
    const nod = sin((t - 0.81) * 6) * raised;
    const breath = sin(t * 2.3);
    const dip = 34 * Math.exp(-(((t - 0.24) / 0.145) ** 2)) + 13 * Math.exp(-(((t - 0.86) / 0.15) ** 2));
    const shift = -27 * rise + 8 * raised + 17 * settle + 4 * sin(t * 1.5);
    const down = 4 + dip + 7 * settle + 2 * breath;
    root.rotation.y = orbit + 0.662 + turn * spin - 0.48 * raised + 0.02 * settle +
      settle * (0.31 * lookX + 0.19 * sin(t * 0.84));
    root.position.y = 13 + jump * 55;
    torso.position.set(shift, 850 + down, 0);
    torso.rotation.set(-0.002 * dip + 0.02 * breath, -0.09 * raised - 0.14 * settle + 0.2 * jump,
      -0.09 * rise + 0.042 * raised + 0.056 * settle + 0.012 * breath);
    leftLeg(shift, down, -jump * 47, jump * 70);
    rightLeg(shift, down, step * 17, rise * 46 + jump * 32);
    head.rotation.set(0.044 - 0.004 * dip + 0.062 * nod - 0.095 * lookY,
      0.047 + 0.14 * jump + 0.12 * settle + 0.2 * lookX + 0.024 * sin(t * 1.65),
      0.038 + 0.11 * rise - 0.105 * raised - 0.106 * settle + 0.027 * breath);
    locks.rotation.z = -0.35 * jump + 0.10 * sin(t * 7 - 0.6) * (1 - ease((t - 0.6) / 1.1))
      + 0.046 * sin(t * 2.3 - 0.72) + 0.028 * wave;
    locks.rotation.y = -0.24 * jump + 0.034 * sin(t * 1.93);
    left.shoulder.rotation.set(-0.05 + rise * 0.32, 0, 0.161 + 0.98 * jump + 0.23 * rise + 0.055 * breath);
    left.elbow.rotation.set(0.17 + 0.17 * raised, 0, -0.08 - 0.13 * settle);
    left.wrist.rotation.set(0.19, -0.15, -0.12);
    left.flex(0.5 * jump,t);
    right.shoulder.rotation.set(-0.12 - 0.14 * rise + 0.19 * raised + 0.36 * settle, 0, -0.20 - 1.2 * raised - 0.54 * settle - 1.05 * jump);
    right.elbow.rotation.set(0.327 + 0.91 * settle + 0.23 * raised,0,
      -0.05 - 1.27 * raised + wave * 0.23 + 1.62 * settle);
    right.wrist.rotation.set(0.11, 0.34 * (1 - raised) + 0.24 * nod - 0.48 * settle, -0.24 * raised + 0.26 * wave + 0.29 * settle);
    right.flex(raised + jump*0.6,t);
    if (!bound) {
      scene.updateMatrixWorld(true);
      camera.updateMatrixWorld();
      bindHair(camera);
      bound = true;
    }
    renderer.render(scene, camera);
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
      tint.dispose();
      map.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
