/**
 * Takes the pictures of the sample food from the same 3D models as the home page.
 * Not part of the website. Run "npm run dev" and open /studio/?item=doughnuts
 */
import { Box3, Color, Group, Mesh, PlaneGeometry, ShadowMaterial, Vector3, type Object3D } from 'three'
import { croissant, cupcake, doughnut, eggPuff, macaron, masalaBun, milkBread, truffleSlice } from '../src/three/pastries'
import { makeStage } from '../src/three/stage'

const at = (o: Object3D, x: number, y: number, z: number, ry = 0, rx = 0, rz = 0, s = 1) => {
  o.position.set(x, y, z)
  o.rotation.set(rx, ry, rz)
  o.scale.setScalar(s)
  return o
}
const sets: Record<string, { bg: string; zoom?: number; items: () => Object3D[] }> = {
  'truffle-slice': { bg: '#f6d9de', zoom: 1.08, items: () => [at(truffleSlice(), 0, 0.57, 0, -0.75)] },
  'masala-bun': { bg: '#f7dfb8', zoom: 1.12, items: () => [at(masalaBun(), 0, 0.35, 0, 0.4)] },
  doughnuts: { bg: '#fbe3a4', zoom: 1.42, items: () => [
    at(doughnut('#f0628b', 7), -0.78, 0.32, 0.35, 0.3), at(doughnut('#4a2114', 19), 0.8, 0.32, 0.1, 1.2),
    at(doughnut('#fff3ea', 29), 0.05, 0.93, -0.12, 2, 0.1, -0.08)] },
  'egg-puff': { bg: '#f3d3c4', zoom: 1.12, items: () => [at(eggPuff(), 0, 0.45, 0, -0.5)] },
  'milk-bread': { bg: '#d5e4d3', items: () => [at(milkBread(), 0, 0.5, 0, -0.55)] },
  cupcakes: { bg: '#dfe0f2', zoom: 1.3, items: () => [at(cupcake('#ffd3df'), -0.68, 0.72, 0.15, 0.4), at(cupcake('#fff2dc', '#8b4a2b'), 0.74, 0.72, -0.2, 1.4)] },
  croissant: { bg: '#f4efe9', zoom: 1.1, items: () => [at(croissant(), 0, 0.4, 0, 0.2)] },
  macaron: { bg: '#f4efe9', items: () => [at(macaron(), 0, 0.5, 0)] },
}

const name = new URLSearchParams(location.search).get('item') ?? 'doughnuts'
const canvas = document.querySelector('canvas')!
const { renderer, scene, camera, key } = makeStage(canvas, 4096)
renderer.setPixelRatio(1)
renderer.setSize(1600, 1200)
scene.background = new Color(sets[name].bg)
const food = new Group()
food.add(...sets[name].items())
const floor = new Mesh(new PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new ShadowMaterial({ color: '#5a2233', opacity: 0.22 }))
floor.receiveShadow = true
scene.add(food, floor)
// Stand everything on the floor and fill the picture, whatever its size.
const box = new Box3().setFromObject(food)
const size = box.getSize(new Vector3())
const middle = box.getCenter(new Vector3())
food.position.set(-middle.x, -box.min.y, -middle.z)
key.shadow.camera.left = key.shadow.camera.bottom = -3
key.shadow.camera.right = key.shadow.camera.top = 3
key.shadow.radius = 10
camera.aspect = 4 / 3
const reach = Math.max(size.x / 1.05, size.y * 1.12, size.z) * 2.55 / (sets[name].zoom ?? 1)
camera.position.set(0, size.y / 2 + reach * 0.42, reach)
camera.lookAt(0, size.y * 0.47, 0)
camera.updateProjectionMatrix()
renderer.render(scene, camera)
document.title = 'ready'
