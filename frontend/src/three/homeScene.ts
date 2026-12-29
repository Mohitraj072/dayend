/**
 * The home page scene. Pastries float around the headline and lean towards the
 * mouse. Scrolling gathers three of them on a counter, where their prices fall.
 */
import { Group, MathUtils, Mesh, PlaneGeometry, ShadowMaterial, Vector3, type Object3D } from 'three'
import { croissant, cupcake, doughnut, macaron, masalaBun, setDetail, truffleSlice } from './pastries'
import { makeStage } from './stage'

type Spot = { x: number; y: number; z: number; size: number; tilt: [number, number, number] }
type Actor = { body: Group; wide: Spot; tall: Spot; counter?: number; drift: number }

const clamp = MathUtils.clamp
const ease = (from: number, to: number, x: number) => MathUtils.smootherstep(x, from, to)

/** x and y are fractions of half the screen, so every shape of screen is filled. */
function cast(): Actor[] {
  const actor = (food: Object3D, wide: Spot, tall: Spot, counter?: number): Actor => {
    const body = new Group()
    body.add(food)
    return { body, wide, tall, counter, drift: 0 }
  }
  const s = (x: number, y: number, z: number, size: number, tilt: [number, number, number]): Spot => ({ x, y, z, size, tilt })
  return [
    actor(truffleSlice(), s(-0.72, 0.5, -1, 1.35, [0.35, -0.7, 0.12]), s(-0.62, 0.76, -1, 0.78, [0.35, -0.7, 0.12]), 0),
    actor(doughnut('#f0628b', 7), s(0.7, 0.42, 0.5, 1.75, [0.95, 0.3, -0.35]), s(0.66, 0.6, 0, 0.98, [0.95, 0.3, -0.35]), 1),
    actor(cupcake('#ffd3df'), s(-0.74, -0.55, 0.8, 1.5, [0.25, 0.4, 0.2]), s(-0.66, -0.7, 0, 0.9, [0.25, 0.4, 0.2]), 2),
    actor(croissant(), s(0.64, -0.62, 0, 1.6, [0.65, -0.35, 0.18]), s(0.55, -0.8, 0, 0.95, [0.65, -0.35, 0.18])),
    actor(macaron(), s(0.24, 0.84, -3, 0.95, [0.6, 0, -0.5]), s(0.1, 0.92, -2, 0.55, [0.6, 0, -0.5])),
    actor(macaron('#f6c56b', '#fff6e4'), s(-0.3, -0.92, -3, 0.95, [0.5, 0, 0.45]), s(0.0, -0.95, -3, 0.5, [0.5, 0, 0.45])),
    actor(masalaBun(), s(1.0, -0.05, -5, 1.35, [0.5, 0, 0.2]), s(0.98, -0.42, -4, 0.7, [0.5, 0, 0.2])),
  ]
}

export type HomeScene = { setProgress: (p: number) => void; setRunning: (on: boolean) => void; dispose: () => void }

/** `place` is told where each counter item is on screen, so the price can sit under it. */
export function startHomeScene(canvas: HTMLCanvasElement, place: (item: number, x: number, y: number, shown: number) => void): HomeScene {
  const { renderer, scene, camera, key, dispose } = makeStage(canvas)
  setDetail(innerWidth < 768 ? 0.5 : 0.72)
  const actors = cast()
  const world = new Group()
  actors.forEach(({ body }) => world.add(body))
  const shadow = new ShadowMaterial({ color: '#5a2233', opacity: 0 })
  const floor = new Mesh(new PlaneGeometry(60, 30).rotateX(-Math.PI / 2), shadow)
  floor.receiveShadow = true
  scene.add(world, floor)
  Object.assign(key.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, far: 40 })
  key.position.set(5, 12, 8)

  const HALF = 5 // half the height of the view, in scene units
  let width = 1
  let height = 1
  function resize() {
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (!width || !height) return
    renderer.setPixelRatio(Math.min(devicePixelRatio, width < 768 ? 1.5 : 1.75))
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.position.set(0, 0, HALF / Math.tan(MathUtils.degToRad(camera.fov / 2)))
    camera.updateProjectionMatrix()
  }
  const watcher = new ResizeObserver(resize)
  watcher.observe(canvas)
  resize()

  let target = 0
  let progress = 0
  let frame = 0
  let last = performance.now()
  let clock = 0
  const mouse = { x: 0, y: 0, sx: 0, sy: 0 }
  const move = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    mouse.x = (e.clientX / innerWidth) * 2 - 1
    mouse.y = (e.clientY / innerHeight) * 2 - 1
  }
  addEventListener('pointermove', move, { passive: true })

  const point = new Vector3()
  function draw(now: number) {
    frame = requestAnimationFrame(draw)
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    clock += dt
    const follow = 1 - Math.exp(-dt * 7)
    progress += (target - progress) * follow
    mouse.sx += (mouse.x - mouse.sx) * follow * 0.6
    mouse.sy += (mouse.y - mouse.sy) * follow * 0.6

    const halfWidth = HALF * camera.aspect
    const tall = camera.aspect < 0.9
    const gather = ease(0.1, 0.4, progress)
    const gap = Math.min(4.9, halfWidth * 0.64)
    const counterSize = Math.min(1.95, halfWidth * 0.31)
    const counterY = tall ? -1.0 : -2.3

    actors.forEach((actor, i) => {
      const from = tall ? actor.tall : actor.wide
      const arrive = ease(0, 1, clamp((clock - 0.1 - i * 0.09) / 1.1, 0, 1))
      const float = Math.sin(clock * 0.7 + i * 1.9) * 0.16
      const near = 1 + from.z * 0.12
      const { body } = actor
      const x0 = from.x * halfWidth - mouse.sx * 0.35 * near
      const y0 = from.y * HALF + float + mouse.sy * 0.25 * near
      const spin = Math.sin(clock * 0.35 + i) * 0.22

      if (actor.counter !== undefined) {
        const turn = clock * 0.25
        const rest = [0.52, 0.4, 0.66][actor.counter]
        body.position.set(
          MathUtils.lerp(x0, (actor.counter - 1) * gap, gather),
          MathUtils.lerp(y0, counterY + rest * counterSize, gather),
          // They take different depths on the way, so they never pass through each other.
          MathUtils.lerp(from.z, 0, gather) + Math.sin(gather * Math.PI) * [0, -3, 2.5][actor.counter],
        )
        body.scale.setScalar(MathUtils.lerp(from.size, counterSize, gather) * arrive)
        body.rotation.set(
          MathUtils.lerp(from.tilt[0] + mouse.sy * 0.2, 0, gather),
          MathUtils.lerp(from.tilt[1] + spin + mouse.sx * 0.35, turn + [-0.9, 0, 0.5][actor.counter], gather),
          MathUtils.lerp(from.tilt[2], 0, gather),
        )
        point.set(body.position.x, counterY, 1.2).project(camera)
        place(actor.counter, ((point.x + 1) / 2) * width, ((1 - point.y) / 2) * height, ease(0.8, 1, gather))
      } else {
        // The others leave past the nearest edge.
        const away = 1 + gather * 2.4
        body.position.set(x0 * away, y0 * away, from.z)
        body.scale.setScalar(from.size * arrive)
        body.rotation.set(from.tilt[0] + mouse.sy * 0.2, from.tilt[1] + spin + mouse.sx * 0.35, from.tilt[2] + gather)
        body.visible = gather < 0.98
      }
    })

    // The camera rises a little, so the counter is seen from above.
    camera.position.y = gather * 4.2
    camera.lookAt(0, 0, 0)
    floor.position.y = counterY
    shadow.opacity = 0.2 * ease(0.7, 1, gather)
    renderer.render(scene, camera)
  }

  return {
    setProgress: (p) => (target = clamp(p, 0, 1)),
    setRunning(on) {
      cancelAnimationFrame(frame)
      if (on) {
        last = performance.now()
        frame = requestAnimationFrame(draw)
      }
    },
    dispose() {
      cancelAnimationFrame(frame)
      watcher.disconnect()
      removeEventListener('pointermove', move)
      scene.traverse((o) => {
        if (!(o instanceof Mesh)) return
        o.geometry.dispose()
        o.material.dispose()
      })
      dispose()
    },
  }
}
