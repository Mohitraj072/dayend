/** The light, camera and renderer shared by the home page and the picture studio. */
import {
  DirectionalLight, NeutralToneMapping, PCFShadowMap, PMREMGenerator, PerspectiveCamera, Scene, WebGLRenderer,
} from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'

export function makeStage(canvas: HTMLCanvasElement, shadowSize = 2048) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.toneMapping = NeutralToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = PCFShadowMap

  const scene = new Scene()
  const room = new RoomEnvironment()
  const maker = new PMREMGenerator(renderer)
  const environment = maker.fromScene(room, 0.04)
  scene.environment = environment.texture
  scene.environmentIntensity = 0.55
  maker.dispose()

  const key = new DirectionalLight('#fff1dd', 2.6)
  key.position.set(3.5, 6, 4)
  key.castShadow = true
  key.shadow.mapSize.set(shadowSize, shadowSize)
  key.shadow.radius = 5
  key.shadow.bias = -0.0004
  key.shadow.normalBias = 0.025
  const rim = new DirectionalLight('#ffd0dc', 1.5)
  rim.position.set(-5, 3, -4)
  scene.add(key, rim)

  return {
    renderer, scene, key,
    camera: new PerspectiveCamera(28, 1, 0.1, 60),
    dispose() {
      environment.dispose()
      renderer.dispose()
    },
  }
}
