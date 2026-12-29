/**
 * The food, modelled in code. There are no downloaded 3D files: every shape is
 * a small formula, so the page stays light and every visitor sees it quickly.
 */
import {
  BufferGeometry, CapsuleGeometry, CatmullRomCurve3, Color, ExtrudeGeometry, Float32BufferAttribute, Group,
  InstancedMesh, Matrix4, Mesh, MeshPhysicalMaterial, Quaternion, Shape, SphereGeometry, TubeGeometry, Vector3,
  type MeshPhysicalMaterialParameters,
} from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

const TAU = Math.PI * 2
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** The same "random" numbers every time, so the food never changes shape. */
function dice(seed: number) {
  return () => {
    seed = (seed * 16807) % 2147483647
    return seed / 2147483647
  }
}

/** Gentle lumps, because nothing from an oven is perfectly smooth. */
const lumps = (x: number, y: number, z: number, f = 3) =>
  (Math.sin(x * f + 1.3) * Math.sin(y * f * 1.1 + 4.1) + Math.sin(z * f * 0.9 + 2.2) * Math.sin(x * f * 1.3 + y * f)) / 2

const material = (options: MeshPhysicalMaterialParameters) => new MeshPhysicalMaterial(options)
const baked = () => material({ vertexColors: true, roughness: 0.62, sheen: 0.4, sheenRoughness: 0.6, sheenColor: new Color('#ffd9a0') })
const glossy = (color: string) => material({ color, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.12 })

/** How finely shapes are divided. Phones get fewer triangles, which nobody can see at that size. */
let detail = 1
export const setDetail = (value: number) => (detail = value)

type Point = (u: number, v: number, position: Vector3, color: Color) => void

/** Builds a surface from a formula. u goes around and joins up; v goes from one end to the other. */
function surface(around: number, along: number, point: Point) {
  around = Math.max(72, Math.round(around * detail))
  along = Math.max(10, Math.round(along * detail))
  const positions: number[] = []
  const colors: number[] = []
  const index: number[] = []
  const p = new Vector3()
  const c = new Color()
  for (let j = 0; j <= along; j++) {
    for (let i = 0; i < around; i++) {
      c.set('#ffffff')
      point((i / around) * TAU, j / along, p, c)
      positions.push(p.x, p.y, p.z)
      colors.push(c.r, c.g, c.b)
      if (j < along) {
        const next = (i + 1) % around
        const a = j * around + i
        const b = j * around + next
        index.push(a, a + around, b, b, a + around, b + around)
      }
    }
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  geometry.setIndex(index)
  geometry.computeVertexNormals()
  return geometry
}

function add(group: Group, geometry: BufferGeometry, mat: MeshPhysicalMaterial) {
  const mesh = new Mesh(geometry, mat)
  mesh.castShadow = true
  mesh.receiveShadow = true
  group.add(mesh)
  return mesh
}

/** Colours a finished shape from its position and direction. */
function paint(geometry: BufferGeometry, pick: (p: Vector3, n: Vector3, c: Color) => void) {
  const position = geometry.getAttribute('position')
  const normal = geometry.getAttribute('normal')
  const colors: number[] = []
  const p = new Vector3()
  const n = new Vector3()
  const c = new Color()
  for (let i = 0; i < position.count; i++) {
    pick(p.fromBufferAttribute(position, i), n.fromBufferAttribute(normal, i), c)
    colors.push(c.r, c.g, c.b)
  }
  geometry.setAttribute('color', new Float32BufferAttribute(colors, 3))
  return geometry
}

const PALE = new Color('#efcf9c')
const GOLD = new Color('#c98745')
const DARK = new Color('#84471f')
/** 0 is pale dough, 1 is a dark crust. */
const crust = (c: Color, t: number) =>
  t < 0.5 ? c.copy(PALE).lerp(GOLD, t * 2) : c.copy(GOLD).lerp(DARK, (t - 0.5) * 2)

/** Lays many small pieces flat on a surface. */
function scatter(group: Group, geometry: BufferGeometry, colors: string[], places: { p: Vector3; n: Vector3 }[], seed: number, mat = material({ roughness: 0.35, clearcoat: 0.6 })) {
  const random = dice(seed)
  const mesh = new InstancedMesh(geometry, mat, places.length)
  const matrix = new Matrix4()
  const turn = new Quaternion()
  const spin = new Quaternion()
  const one = new Vector3(1, 1, 1)
  const up = new Vector3(0, 1, 0)
  places.forEach(({ p, n }, i) => {
    turn.setFromUnitVectors(up, n)
    spin.setFromAxisAngle(up, random() * TAU)
    matrix.compose(p, turn.multiply(spin), one)
    mesh.setMatrixAt(i, matrix)
    mesh.setColorAt(i, new Color(colors[Math.floor(random() * colors.length)]))
  })
  mesh.castShadow = true
  group.add(mesh)
}

/** A capsule lying on its side. */
const strand = (radius: number, length: number) => new CapsuleGeometry(radius, length, 4, 10).rotateZ(Math.PI / 2)

export function doughnut(glaze = '#f0628b', seed = 7) {
  const group = new Group()
  const R = 0.64
  const r = 0.37
  const ring = (u: number, a: number, radius: number, p: Vector3) =>
    p.set((R + Math.cos(a) * radius) * Math.cos(u), Math.sin(a) * radius * 0.86, (R + Math.cos(a) * radius) * Math.sin(u))

  add(group, surface(120, 56, (u, v, p, c) => {
    const a = v * TAU
    ring(u, a, r * (1 + 0.02 * lumps(Math.cos(u) * 2, a, Math.sin(u) * 2)), p)
    // A fried doughnut has a pale ring around its middle.
    crust(c, 0.62 - 0.55 * Math.exp(-((Math.sin(a) + 0.12) ** 2) * 22) * smooth(-0.4, 0.4, Math.cos(a)))
  }), baked())

  const edge = (u: number) => 0.13 * Math.sin(u * 5 + 0.6) + 0.1 * Math.sin(u * 8 + 2) + 0.05 * Math.sin(u * 13)
  add(group, surface(160, 40, (u, v, p) => {
    const from = -0.14 + edge(u)
    const to = Math.PI + 0.1 - edge(u * 1 + 2) * 0.6
    const a = lerp(from, to, v)
    const thick = 0.05 * Math.sqrt(Math.max(0, 1 - Math.abs(v * 2 - 1) ** 7))
    ring(u, a, r * 0.985 + thick, p)
  }), glossy(glaze))

  const random = dice(seed)
  const places = Array.from({ length: 78 }, () => {
    const u = random() * TAU
    const a = lerp(0.55, Math.PI - 0.55, random())
    const p = new Vector3()
    ring(u, a, r + 0.055, p)
    return { p, n: new Vector3(Math.cos(a) * Math.cos(u), Math.sin(a), Math.cos(a) * Math.sin(u)).normalize() }
  })
  scatter(group, strand(0.017, 0.075), ['#ffffff', '#ffce38', '#7bd0c1', '#ffffff', '#8b5bd6'], places, seed + 3)
  return group
}

function cherry(size = 0.17) {
  const group = new Group()
  add(group, new SphereGeometry(size, 40, 30).scale(1, 0.94, 1), glossy('#c4122f'))
  const stem = new CatmullRomCurve3([new Vector3(0, size * 0.8, 0), new Vector3(0.03, size * 2, 0.02), new Vector3(0.14, size * 3, 0.04)])
  add(group, new TubeGeometry(stem, 20, 0.011, 8), material({ color: '#5f7d2b', roughness: 0.6 }))
  return group
}

export function cupcake(frosting = '#ffd3df', wrapper = '#6a3420') {
  const group = new Group()
  add(group, surface(200, 24, (u, v, p, c) => {
    const y = lerp(-0.72, -0.05, v)
    const fold = 1 + 0.045 * (Math.abs(((u / TAU) * 34 % 1) * 2 - 1) * 2 - 1)
    const radius = lerp(0.46, 0.63, v) * fold * (v === 0 ? 0.02 : 1)
    p.set(Math.cos(u) * radius, y, Math.sin(u) * radius)
    c.set(wrapper)
  }), material({ vertexColors: true, roughness: 0.75 }))

  add(group, surface(220, 150, (u, v, p) => {
    // Seven ridges that twist as they climb, like cream from a star nozzle.
    const layer = v * 3.1
    const bulge = 1 + 0.13 * Math.sin((layer % 1) * Math.PI)
    const radius = 0.74 * Math.pow(1 - v, 0.72) * bulge
    const ridge = 1 + 0.12 * Math.pow(Math.abs(Math.cos((u * 7) / 2 + v * 8)), 0.7) - 0.06
    p.set(Math.cos(u) * radius * ridge, -0.1 + v * 0.98 + 0.03 * Math.sin((layer % 1) * TAU), Math.sin(u) * radius * ridge)
  }), material({ color: frosting, roughness: 0.42, clearcoat: 0.25, clearcoatRoughness: 0.5, sheen: 0.5, sheenColor: new Color('#ffffff') }))

  const top = cherry(0.16)
  top.position.y = 0.9
  group.add(top)
  return group
}

export function truffleSlice() {
  const group = new Group()
  const wedge = (grow: number) => {
    const shape = new Shape()
    const a = 0.36
    const length = 1.72 + grow
    shape.moveTo(-0.02 - grow, 0)
    shape.lineTo(Math.cos(a) * length, Math.sin(a) * length)
    shape.absarc(0, 0, length, a, -a, true)
    shape.closePath()
    return shape
  }
  const layer = (y: number, height: number, mat: MeshPhysicalMaterial, grow = 0, bevel = 0.018) => {
    const geometry = new ExtrudeGeometry(wedge(grow), {
      depth: height - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 5, curveSegments: 40,
    })
    geometry.rotateX(-Math.PI / 2).translate(-0.98, y + bevel, 0)
    return add(group, geometry, mat)
  }
  const sponge = () => material({ color: '#4a2114', roughness: 0.95 })
  const cream = () => material({ color: '#f3dcc0', roughness: 0.5 })
  layer(-0.55, 0.26, sponge(), 0, 0.02)
  layer(-0.29, 0.085, cream(), 0.008, 0.03)
  layer(-0.205, 0.26, sponge(), 0, 0.02)
  layer(0.055, 0.085, cream(), 0.008, 0.03)
  layer(0.14, 0.26, sponge(), 0, 0.02)
  layer(0.4, 0.13, glossy('#2e130c'), 0.035, 0.05)

  const swirl = add(group, surface(120, 60, (u, v, p) => {
    const radius = 0.23 * Math.pow(1 - v, 0.75) * (1 + 0.14 * Math.pow(Math.abs(Math.cos(u * 3 + v * 6)), 0.7))
    p.set(Math.cos(u) * radius, v * 0.3, Math.sin(u) * radius)
  }), material({ color: '#f7e3cb', roughness: 0.45, clearcoat: 0.2 }))
  swirl.position.set(0.42, 0.52, 0)
  const top = cherry(0.14)
  top.position.set(0.42, 0.86, 0)
  group.add(top)

  // Fine crumbs make the cut sides look like sponge, not plastic.
  const random = dice(11)
  const places = Array.from({ length: 420 }, () => {
    const side = random() < 0.5 ? 1 : -1
    const along = lerp(0.1, 1.68, random())
    const level = [-0.42, -0.075, 0.27][Math.floor(random() * 3)] + (random() - 0.5) * 0.2
    const n = new Vector3(-Math.sin(0.36), 0, side * Math.cos(0.36))
    return { p: new Vector3(Math.cos(0.36) * along - 0.98, level, side * Math.sin(0.36) * along).addScaledVector(n, 0.014), n }
  })
  scatter(group, new SphereGeometry(0.013, 6, 5), ['#5d2c1b', '#3a180e', '#6b3522'], places, 12, material({ roughness: 1 }))
  return group
}

export function milkBread() {
  const group = new Group()
  const lobes = [-0.72, -0.24, 0.24, 0.72]
  add(group, surface(170, 150, (u, v, p, c) => {
    // v runs along the loaf. The outline is a rounded square that rises into four buns.
    const x = lerp(-1.02, 1.02, v)
    const end = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(x) / 1.02, 9)), 1 / 5)
    const cos = Math.cos(u)
    const sin = Math.sin(u)
    const round = Math.pow(Math.pow(Math.abs(cos), 3.6) + Math.pow(Math.abs(sin), 3.6), -1 / 3.6)
    const near = Math.max(...lobes.map((lobe) => Math.sqrt(Math.max(0, 1 - ((x - lobe) / 0.31) ** 2))))
    const rise = smooth(0.05, 0.9, sin) * (0.13 + 0.25 * near)
    const y = sin * round * 0.43 * end + rise * end
    const z = cos * round * (0.45 + 0.05 * near * smooth(0, 0.7, sin)) * end
    p.set(x, y - 0.08, z * (1 + 0.012 * lumps(x * 2, y * 2, z * 2)))
    const top = smooth(0.12, 0.62, y)
    crust(c, 0.24 + 0.62 * top * (0.55 + 0.45 * near) + 0.06 * lumps(x * 3, y * 3, z * 3))
  }), material({ vertexColors: true, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.45 }))
  return group
}

export function masalaBun() {
  const group = new Group()
  const outline = (u: number, v: number, p: Vector3) => {
    const a = lerp(-Math.PI / 2, Math.PI / 2, v)
    const flat = Math.sin(a) < 0 ? 0.42 : 0.86
    const radius = Math.pow(Math.max(0, Math.cos(a)), 0.72) * 0.92
    p.set(Math.cos(u) * radius, Math.sin(a) * flat * 0.78 - 0.06, Math.sin(u) * radius)
    p.multiplyScalar(1 + 0.018 * lumps(p.x * 2, p.y * 2, p.z * 2))
  }
  add(group, surface(120, 80, (u, v, p, c) => {
    outline(u, v, p)
    crust(c, 0.16 + 0.68 * smooth(-0.12, 0.5, p.y) + 0.07 * lumps(p.x * 4, p.y * 4, p.z * 4))
  }), material({ vertexColors: true, roughness: 0.32, clearcoat: 0.55, clearcoatRoughness: 0.35 }))

  const random = dice(23)
  const places = (count: number, low: number) => Array.from({ length: count }, () => {
    const p = new Vector3()
    outline(random() * TAU, lerp(low, 0.985, Math.sqrt(random())), p)
    return { p, n: new Vector3(p.x, (p.y + 0.06) * 1.9, p.z).normalize() }
  })
  scatter(group, new SphereGeometry(0.052, 10, 8).scale(1, 0.18, 0.62), ['#3f7d2c', '#2f6a24', '#5a9a3a'], places(44, 0.7), 31)
  scatter(group, strand(0.017, 0.09), ['#c4281d', '#d9432b'], places(20, 0.72), 37)
  scatter(group, new SphereGeometry(0.013, 8, 6).scale(1.5, 0.7, 1), ['#241a16', '#3a2a22'], places(70, 0.68), 41)
  scatter(group, strand(0.02, 0.1), ['#f7e9d8', '#e9c7d4'], places(18, 0.74), 43)
  return group
}

export function eggPuff() {
  const group = new Group()
  const random = dice(5)
  // Thin sheets, each a little different, like real puff pastry.
  for (let i = 0; i < 7; i++) {
    const t = i / 6
    const swell = 1 + 0.07 * Math.sin(t * Math.PI)
    const sheet = new RoundedBoxGeometry((1.72 + random() * 0.05) * swell, 0.062, (1.16 + random() * 0.05) * swell, 4, 0.03)
    const position = sheet.getAttribute('position')
    for (let k = 0; k < position.count; k++) {
      const x = position.getX(k)
      const z = position.getZ(k)
      const middle = (1 - (x / 0.95) ** 2) * (1 - (z / 0.66) ** 2)
      position.setY(k, position.getY(k) + 0.17 * t * Math.max(0, middle) + 0.012 * lumps(x * 3, i, z * 3))
    }
    sheet.computeVertexNormals()
    const mesh = add(group, paint(sheet, (_p, _n, c) => crust(c, i % 2 ? 0.3 : 0.52)), baked())
    mesh.position.set((random() - 0.5) * 0.03, -0.2 + i * 0.056, (random() - 0.5) * 0.03)
    mesh.rotation.y = (random() - 0.5) * 0.03
  }
  // The lid, with a glazed top and scored lines.
  add(group, surface(180, 70, (u, v, p, c) => {
    const cos = Math.cos(u)
    const sin = Math.sin(u)
    const round = Math.pow(Math.pow(Math.abs(cos), 5) + Math.pow(Math.abs(sin), 5), -1 / 5)
    const x = cos * round * 0.9 * v
    const z = sin * round * 0.62 * v
    const dome = Math.pow(Math.max(0, 1 - Math.pow(v, 6)), 0.5)
    const score = Math.pow(Math.abs(Math.sin((x * 1.1 + z * 0.8) * 9)), 12)
    p.set(x, 0.14 + 0.2 * dome + 0.12 * (1 - v * v) - 0.018 * score, z)
    crust(c, 0.62 + 0.2 * dome * (1 - score) - 0.25 * score + 0.06 * lumps(x * 5, 0, z * 5))
  }), material({ vertexColors: true, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.3, side: 2 }))

  const egg = new Group()
  add(egg, new SphereGeometry(0.34, 48, 32, 0, TAU, 0, Math.PI / 2).scale(1.2, 0.28, 0.92), material({ color: '#fffaf0', roughness: 0.3, clearcoat: 0.5 }))
  const yolk = add(egg, new SphereGeometry(0.18, 40, 28).scale(1, 0.5, 0.95), material({ color: '#ffa51f', roughness: 0.38, clearcoat: 0.4 }))
  yolk.position.set(0.03, 0.075, 0)
  egg.position.y = 0.42
  group.add(egg)
  const specks = Array.from({ length: 34 }, () => ({
    p: new Vector3((random() - 0.5) * 0.6, 0, (random() - 0.5) * 0.42), n: new Vector3(0, 1, 0),
  }))
  specks.forEach(({ p }) => (p.y = 0.43 + 0.095 * Math.sqrt(Math.max(0, 1 - (p.x / 0.41) ** 2 - (p.z / 0.31) ** 2)) + (Math.hypot(p.x - 0.03, p.z) < 0.15 ? 0.07 : 0)))
  scatter(group, new SphereGeometry(0.011, 6, 5), ['#2a1a12', '#8e2a14', '#3f7d2c'], specks, 9)
  return group
}

export function croissant() {
  const group = new Group()
  const turns = 9
  add(group, surface(90, 330, (u, v, p, c) => {
    const s = v * 2 - 1
    const angle = s * 1.32
    // Each wrap starts thick and tapers under the next one.
    const wrap = (Math.abs(s) * turns) / 2 + 0.5
    const step = wrap % 1
    const ridge = 1 + 0.15 * (1 - step) * smooth(0, 0.1, step) - 0.02
    const body = 0.44 * Math.pow(Math.max(0, 1 - Math.pow(Math.abs(s), 2.3)), 0.62) + 0.012
    const radius = body * ridge * (1 + 0.03 * lumps(s * 6, u, 1))
    const x = Math.sin(angle) * (0.98 + Math.cos(u) * radius)
    const z = Math.cos(angle) * (0.98 + Math.cos(u) * radius) - 0.68
    p.set(x, Math.sin(u) * radius * 0.86, z)
    crust(c, 0.36 + 0.42 * smooth(-0.5, 0.9, Math.sin(u)) * (0.45 + 0.55 * (1 - step)) - 0.3 * smooth(0.12, 0, step) + 0.05 * lumps(s * 20, u * 3, 2))
  }), material({ vertexColors: true, roughness: 0.36, clearcoat: 0.5, clearcoatRoughness: 0.35 }))
  return group
}

export function macaron(shell = '#b9d8a6', filling = '#fff1dc') {
  const group = new Group()
  const half = (flip: number) => {
    const mesh = add(group, surface(180, 60, (u, v, p, c) => {
      const foot = v < 0.22
      const ruffle = foot ? 0.016 * Math.sin(u * 61) * Math.sin(u * 23 + v * 18) + 0.03 * Math.sin((v / 0.22) * Math.PI) : 0
      const t = (v - 0.22) / 0.78
      const radius = foot ? 0.72 + ruffle : 0.735 * Math.pow(Math.max(0, 1 - Math.pow(t, 3.2)), 0.5)
      const y = foot ? v * 0.62 : 0.136 + 0.27 * Math.pow(t, 0.62)
      p.set(Math.cos(u) * radius, y * flip, Math.sin(u) * radius)
      c.set(shell)
      if (foot) c.lerp(new Color('#ffffff'), 0.22)
    }), material({ vertexColors: true, roughness: 0.55, clearcoat: 0.12, side: 2 }))
    mesh.position.y = 0.1 * flip
  }
  half(1)
  half(-1)
  add(group, surface(120, 20, (u, v, p) => {
    const a = lerp(-Math.PI / 2, Math.PI / 2, v)
    const radius = 0.6 + 0.085 * Math.cos(a) + 0.008 * Math.sin(u * 9)
    p.set(Math.cos(u) * radius, Math.sin(a) * 0.12, Math.sin(u) * radius)
  }), material({ color: filling, roughness: 0.45, clearcoat: 0.2 }))
  return group
}
