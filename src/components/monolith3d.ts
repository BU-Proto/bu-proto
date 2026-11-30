// The Founders Circle's monolith in 3D, with three.js. Loaded on its own (MonolithScene imports
// this module dynamically), so three only reaches the browser on the Founders page.
//
// A black slab in the proportions 1:4:9 stands on a floor of points that runs into the fog. Its
// front left edge is lit in mint, and the floor near it picks up that light. Every few seconds a
// pulse leaves the slab and runs out across the floor, lifting the points as it passes. The
// camera leans toward the pointer and, as the section scrolls by, swings round the slab and comes
// in closer. It only draws while it's on screen.

import * as THREE from 'three'

const DEPTH = 0.32
const WIDTH = 1.28
const HEIGHT = 2.88
/** The lit edge: front left, on the floor. */
const EDGE = new THREE.Vector2(-WIDTH / 2, DEPTH / 2)

const FLOOR_STEP = 0.5
const FLOOR_X = 30
const FLOOR_NEAR = 14
const FLOOR_FAR = -70
const FOG = 0.045

const POINTS_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSize;
  uniform float uFog;
  uniform vec2 uEdge;
  varying float vAlpha;
  varying float vMint;

  void main() {
    vec3 p = position;
    float d = length(p.xz - uEdge);
    // A pulse leaves the slab every six seconds and runs out across the floor, fading as it goes.
    float front = mod(uTime, 6.0) * 7.0;
    float ring = exp(-pow(d - front, 2.0) / 1.4) * smoothstep(44.0, 4.0, front);
    p.y += ring * 0.14;
    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    float depth = -view.z;
    gl_PointSize = uSize * uPixelRatio / depth;
    float fog = 1.0 - exp(-uFog * uFog * depth * depth);
    float glow = exp(-d * 0.42);
    vMint = clamp(glow + ring * 0.85, 0.0, 1.0);
    vAlpha = (1.0 - fog) * (0.34 + 0.66 * clamp(glow + ring, 0.0, 1.0));
  }
`

const POINTS_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uAccent;
  varying float vAlpha;
  varying float vMint;

  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = smoothstep(0.5, 0.18, r);
    if (a <= 0.0) discard;
    gl_FragColor = vec4(mix(uColor, uAccent, vMint), a * vAlpha);
    #include <colorspace_fragment>
  }
`

/** A soft vertical streak of light, for the glow along the lit edge. */
function glowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 256
  const context = canvas.getContext('2d')
  if (context) {
    const across = context.createLinearGradient(0, 0, 64, 0)
    across.addColorStop(0, 'rgba(255,255,255,0)')
    across.addColorStop(0.5, 'rgba(255,255,255,1)')
    across.addColorStop(1, 'rgba(255,255,255,0)')
    context.fillStyle = across
    context.fillRect(0, 0, 64, 256)
    // Fade the ends, so the streak has no hard top or bottom.
    context.globalCompositeOperation = 'destination-in'
    const along = context.createLinearGradient(0, 0, 0, 256)
    along.addColorStop(0, 'rgba(0,0,0,0)')
    along.addColorStop(0.15, 'rgba(0,0,0,1)')
    along.addColorStop(0.85, 'rgba(0,0,0,1)')
    along.addColorStop(1, 'rgba(0,0,0,0)')
    context.fillStyle = along
    context.fillRect(0, 0, 64, 256)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  return texture
}

function floorGeometry(): THREE.BufferGeometry {
  const positions: number[] = []
  for (let z = FLOOR_FAR; z <= FLOOR_NEAR; z += FLOOR_STEP) {
    for (let x = -FLOOR_X; x <= FLOOR_X; x += FLOOR_STEP) {
      // Leave the slab's footprint empty.
      if (Math.abs(x) < WIDTH / 2 + 0.05 && Math.abs(z) < DEPTH / 2 + 0.05) continue
      positions.push(x, 0, z)
    }
  }
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  return geometry
}

const clamp01 = (value: number) => Math.min(1, Math.max(0, value))

/**
 * Draws the scene into `host`, sized to it. Calls `onReady` after the first frame. Returns a
 * function that stops it and frees everything it made.
 */
export function mountScene(host: HTMLElement, onReady: () => void): () => void {
  const css = getComputedStyle(host)
  const mint = new THREE.Color(css.getPropertyValue('--mint').trim() || '#9df0a8')
  const frost = new THREE.Color(css.getPropertyValue('--frost').trim() || '#ffffff')

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setClearColor(0x000000, 1)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  host.appendChild(renderer.domElement)

  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(0x000000, FOG)
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 200)

  // The floor.
  const floor = floorGeometry()
  const floorMaterial = new THREE.ShaderMaterial({
    vertexShader: POINTS_VERTEX,
    fragmentShader: POINTS_FRAGMENT,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uSize: { value: 26 },
      uFog: { value: FOG },
      uEdge: { value: EDGE },
      uColor: { value: frost },
      uAccent: { value: mint },
    },
  })
  scene.add(new THREE.Points(floor, floorMaterial))

  // The slab: near-black, a little metal, so its faces catch the lights at their edges.
  const slabGeometry = new THREE.BoxGeometry(WIDTH, HEIGHT, DEPTH)
  const slabMaterial = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.32, metalness: 0.65 })
  const slab = new THREE.Mesh(slabGeometry, slabMaterial)
  slab.position.y = HEIGHT / 2
  scene.add(slab)

  // Hairlines along its edges, and the lit one in mint.
  const edges = new THREE.EdgesGeometry(slabGeometry)
  const edgeMaterial = new THREE.LineBasicMaterial({ color: frost, transparent: true, opacity: 0.2 })
  slab.add(new THREE.LineSegments(edges, edgeMaterial))

  const litGeometry = new THREE.BoxGeometry(0.018, HEIGHT, 0.018)
  const litMaterial = new THREE.MeshBasicMaterial({ color: mint })
  const lit = new THREE.Mesh(litGeometry, litMaterial)
  lit.position.set(EDGE.x, HEIGHT / 2, EDGE.y)
  scene.add(lit)

  const glowMap = glowTexture()
  const glowMaterial = new THREE.SpriteMaterial({
    map: glowMap,
    color: mint,
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const glow = new THREE.Sprite(glowMaterial)
  glow.position.set(EDGE.x, HEIGHT / 2, EDGE.y + 0.02)
  glow.scale.set(0.7, HEIGHT * 1.25, 1)
  scene.add(glow)

  // Light: a little all round, a cold rim from behind, and mint from the lit edge.
  scene.add(new THREE.AmbientLight(0xffffff, 0.12))
  const rim = new THREE.DirectionalLight(0xffffff, 1.4)
  rim.position.set(-5, 7, -6)
  scene.add(rim)
  const spill = new THREE.PointLight(mint, 6, 7, 2)
  spill.position.set(EDGE.x - 0.4, 1.4, EDGE.y + 0.8)
  scene.add(spill)

  // Where the camera is going, and where it is: eased toward each other every frame.
  const target = { angle: 0, radius: 10.5, height: 1.6 }
  const current = { ...target }
  const pointer = { x: 0, y: 0 }
  const look = new THREE.Vector3(0, 1.35, 0)

  const onPointer = (event: PointerEvent) => {
    pointer.x = (event.clientX / window.innerWidth) * 2 - 1
    pointer.y = (event.clientY / window.innerHeight) * 2 - 1
  }
  window.addEventListener('pointermove', onPointer, { passive: true })

  const resize = () => {
    const { width, height } = host.getBoundingClientRect()
    if (width === 0 || height === 0) return
    renderer.setSize(width, height, false)
    camera.aspect = width / height
    camera.updateProjectionMatrix()
  }
  const sizes = new ResizeObserver(resize)
  sizes.observe(host)
  resize()

  const loop = { frame: 0, running: false, ready: false, start: performance.now() }

  const draw = (now: number) => {
    // How far the section has scrolled through the screen, 0 as it enters and 1 as it leaves.
    const box = host.getBoundingClientRect()
    const progress = clamp01((window.innerHeight - box.top) / (window.innerHeight + box.height))
    target.angle = (progress - 0.5) * 0.7 + pointer.x * 0.12
    target.radius = 10.8 - progress * 2.6
    target.height = 1.75 - progress * 0.35 - pointer.y * 0.25
    current.angle += (target.angle - current.angle) * 0.06
    current.radius += (target.radius - current.radius) * 0.06
    current.height += (target.height - current.height) * 0.06

    camera.position.set(Math.sin(current.angle) * current.radius, current.height, Math.cos(current.angle) * current.radius)
    camera.lookAt(look)

    const seconds = (now - loop.start) / 1000
    floorMaterial.uniforms.uTime!.value = seconds
    // The lit edge breathes, slowly.
    glowMaterial.opacity = 0.26 + 0.08 * Math.sin(seconds * 1.4)

    renderer.render(scene, camera)
    if (!loop.ready) {
      loop.ready = true
      onReady()
    }
    if (loop.running) loop.frame = requestAnimationFrame(draw)
  }

  const run = (on: boolean) => {
    if (on === loop.running) return
    loop.running = on
    cancelAnimationFrame(loop.frame)
    if (on) loop.frame = requestAnimationFrame(draw)
  }

  const visible = { onScreen: false }
  const seen = new IntersectionObserver(([entry]) => {
    visible.onScreen = Boolean(entry?.isIntersecting)
    run(visible.onScreen && !document.hidden)
  })
  seen.observe(host)
  const onVisibility = () => run(visible.onScreen && !document.hidden)
  document.addEventListener('visibilitychange', onVisibility)

  return () => {
    run(false)
    seen.disconnect()
    sizes.disconnect()
    document.removeEventListener('visibilitychange', onVisibility)
    window.removeEventListener('pointermove', onPointer)
    floor.dispose()
    floorMaterial.dispose()
    slabGeometry.dispose()
    slabMaterial.dispose()
    edges.dispose()
    edgeMaterial.dispose()
    litGeometry.dispose()
    litMaterial.dispose()
    glowMap.dispose()
    glowMaterial.dispose()
    renderer.dispose()
    renderer.domElement.remove()
  }
}
