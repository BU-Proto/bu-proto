// The Founders Circle's monolith in 3D, with three.js. Loaded on its own (MonolithScene imports
// this module dynamically), so three only reaches the browser on the Founders page.
//
// A black slab in the proportions 1:4:9 stands on a floor of points that runs into the fog. Its
// front left edge is lit in mint, with a faint aura behind it, and the floor near it picks up
// that light. The first time it's seen, the camera comes down from high and far to a low angle,
// the edge powers up from the ground and the floor lights outward from the slab.
//
// It answers the pointer: points under it lift, lean away and light up; a click on the floor
// sends a ring of light out from there (the slab sends its own every few seconds); dragging
// sideways walks round the slab, which drifts back to its place after; and the slab itself is
// the way in: pointing at it brightens it and shows "Apply", clicking it calls `onApply`. The
// camera also swings round as the section scrolls by. It only draws while it's on screen.

import * as THREE from 'three'

const DEPTH = 0.32
const WIDTH = 1.28
const HEIGHT = 2.88
/** The lit edge: front left, on the floor. */
const EDGE = new THREE.Vector2(-WIDTH / 2, DEPTH / 2)

const FLOOR_STEP = 0.45
const FLOOR_X = 30
const FLOOR_NEAR = 14
const FLOOR_FAR = -70
const FOG = 0.045

/** Rings of light on the floor at once: the slab's own, and clicks. */
const PULSES = 6
const PULSE_LIFE = 5
/** The slab sends a ring out this often, in seconds. */
const AUTO_PULSE = 7
/** How long the arrival takes, in milliseconds. */
const BOOT_MS = 2600

const POINTS_VERTEX = /* glsl */ `
  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uSize;
  uniform float uFog;
  uniform float uBoot;
  uniform vec2 uEdge;
  uniform vec2 uPointer;
  uniform float uPointerOn;
  uniform vec3 uPulses[${PULSES}];
  varying float vAlpha;
  varying float vMint;

  void main() {
    vec3 p = position;
    float d = length(p.xz - uEdge);

    // Rings of light running out from where they started, fading as they go.
    float ring = 0.0;
    for (int i = 0; i < ${PULSES}; i++) {
      float age = uTime - uPulses[i].z;
      if (age > 0.0 && age < ${PULSE_LIFE.toFixed(1)}) {
        float r = length(p.xz - uPulses[i].xy);
        float front = age * 8.0;
        ring += exp(-pow(r - front, 2.0) / 1.1) * (1.0 - age / ${PULSE_LIFE.toFixed(1)});
      }
    }

    // The pointer: points near it lift and lean away, like a hand passing over a field.
    vec2 away = p.xz - uPointer;
    float near = uPointerOn * exp(-dot(away, away) / 2.4);
    p.xz += normalize(away + vec2(1e-5)) * near * 0.4;
    p.y += near * 0.5 + ring * 0.18;

    vec4 view = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * view;
    float depth = -view.z;
    gl_PointSize = uSize * uPixelRatio * (1.0 + near * 0.9 + ring * 0.4) / depth;
    float fog = 1.0 - exp(-uFog * uFog * depth * depth);
    float glow = exp(-d * 0.42);
    // On arrival the floor comes on outward from the slab.
    float reach = uBoot * 72.0;
    float on = 1.0 - smoothstep(reach - 6.0, reach, d);
    float light = clamp(glow + ring + near, 0.0, 1.0);
    vMint = clamp(glow + ring * 0.85 + near, 0.0, 1.0);
    vAlpha = on * (1.0 - fog) * (0.32 + 0.68 * light);
  }
`

const POINTS_FRAGMENT = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uAccent;
  varying float vAlpha;
  varying float vMint;

  void main() {
    float r = length(gl_PointCoord - 0.5);
    float a = 1.0 - smoothstep(0.18, 0.5, r);
    if (a <= 0.0) discard;
    gl_FragColor = vec4(mix(uColor, uAccent, vMint), a * vAlpha);
    #include <colorspace_fragment>
  }
`

/** A soft streak (`vertical`) or a soft round glow, drawn once, for the edge's light and the aura. */
function lightTexture(vertical: boolean): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = vertical ? 64 : 256
  canvas.height = 256
  const context = canvas.getContext('2d')
  if (context && vertical) {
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
  } else if (context) {
    const round = context.createRadialGradient(128, 128, 0, 128, 128, 128)
    round.addColorStop(0, 'rgba(255,255,255,1)')
    round.addColorStop(0.4, 'rgba(255,255,255,0.35)')
    round.addColorStop(1, 'rgba(255,255,255,0)')
    context.fillStyle = round
    context.fillRect(0, 0, 256, 256)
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
const easeOut = (value: number) => 1 - Math.pow(1 - clamp01(value), 3)

export interface SceneOptions {
  /** After the first frame. */
  onReady: () => void
  /** Someone clicked the slab. */
  onApply: () => void
}

/**
 * Draws the scene into `host`, sized to it. While the pointer is on the slab, the host's parent
 * gets `data-hover` and `--tip-x`/`--tip-y` (where to put an "Apply" label); after the first
 * pointer move or press it gets `data-touched`. Returns a function that stops it and frees
 * everything it made.
 */
export function mountScene(host: HTMLElement, { onReady, onApply }: SceneOptions): () => void {
  const frame = host.parentElement ?? host
  const css = getComputedStyle(host)
  const mint = new THREE.Color(css.getPropertyValue('--mint').trim() || '#9df0a8')
  const frost = new THREE.Color(css.getPropertyValue('--frost').trim() || '#ffffff')

  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
  renderer.setClearColor(0x000000, 1)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  const canvas = renderer.domElement
  // Sideways drags walk round the slab; up and down still scroll the page.
  canvas.style.touchAction = 'pan-y'
  host.appendChild(canvas)

  const scene = new THREE.Scene()
  scene.fog = new THREE.FogExp2(0x000000, FOG)
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200)

  // The floor.
  const floor = floorGeometry()
  const pulses = Array.from({ length: PULSES }, () => new THREE.Vector3(0, 0, -100))
  const floorMaterial = new THREE.ShaderMaterial({
    vertexShader: POINTS_VERTEX,
    fragmentShader: POINTS_FRAGMENT,
    transparent: true,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uSize: { value: 24 },
      uFog: { value: FOG },
      uBoot: { value: 0 },
      uEdge: { value: EDGE },
      uPointer: { value: new THREE.Vector2(0, 40) },
      uPointerOn: { value: 0 },
      uPulses: { value: pulses },
      uColor: { value: frost },
      uAccent: { value: mint },
    },
  })
  scene.add(new THREE.Points(floor, floorMaterial))

  // The slab: near-black, a little metal, so its faces catch the lights at their edges.
  const slabGeometry = new THREE.BoxGeometry(WIDTH, HEIGHT, DEPTH)
  const slabMaterial = new THREE.MeshStandardMaterial({ color: 0x0a0a0a, roughness: 0.3, metalness: 0.7 })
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

  const streakMap = lightTexture(true)
  const streakMaterial = new THREE.SpriteMaterial({
    map: streakMap,
    color: mint,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const streak = new THREE.Sprite(streakMaterial)
  streak.position.set(EDGE.x, HEIGHT / 2, EDGE.y + 0.02)
  streak.scale.set(0.7, HEIGHT * 1.25, 1)
  scene.add(streak)

  // A faint aura behind the slab, so it stands out against the dark.
  const auraMap = lightTexture(false)
  const auraMaterial = new THREE.SpriteMaterial({
    map: auraMap,
    color: mint,
    transparent: true,
    opacity: 0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  })
  const aura = new THREE.Sprite(auraMaterial)
  aura.position.set(0, HEIGHT * 0.55, -1.2)
  aura.scale.set(5.5, 7, 1)
  scene.add(aura)

  // Light: a little all round, a cold rim from behind, and mint from the lit edge.
  scene.add(new THREE.AmbientLight(0xffffff, 0.12))
  const rim = new THREE.DirectionalLight(0xffffff, 1.6)
  rim.position.set(-5, 7, -6)
  scene.add(rim)
  const spill = new THREE.PointLight(mint, 6, 7, 2)
  spill.position.set(EDGE.x - 0.4, 1.4, EDGE.y + 0.8)
  scene.add(spill)

  // The camera: where it's going and where it is, eased toward each other every frame. It starts
  // high and far, for the arrival.
  const target = { angle: 0, radius: 9.6, height: 1.3 }
  const current = { angle: -0.7, radius: 18, height: 6.5 }
  const look = new THREE.Vector3(0, 1.55, 0)

  // The pointer, in the page (for the camera's lean) and on the floor (for the points).
  const pointer = {
    pageX: 0,
    pageY: 0,
    ndc: new THREE.Vector2(),
    inside: false,
    onFloor: new THREE.Vector2(0, 40),
    floorTarget: new THREE.Vector2(0, 40),
    strength: 0,
    overSlab: false,
  }
  const drag = { active: false, lastX: 0, moved: 0, offset: 0, velocity: 0 }
  const raycaster = new THREE.Raycaster()
  const ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)
  const hit = new THREE.Vector3()
  const loop = { frame: 0, running: false, ready: false, start: performance.now(), boot: -1, nextPulse: 0, pulse: 0 }

  const seconds = () => (performance.now() - loop.start) / 1000

  const pulseAt = (x: number, z: number) => {
    pulses[loop.pulse]!.set(x, z, seconds())
    loop.pulse = (loop.pulse + 1) % PULSES
  }

  /** Where the pointer is on the floor, and whether it's on the slab. */
  const aim = () => {
    raycaster.setFromCamera(pointer.ndc, camera)
    pointer.overSlab = raycaster.intersectObject(slab, false).length > 0
    const onGround = raycaster.ray.intersectPlane(ground, hit)
    if (onGround && hit.length() < 60) pointer.floorTarget.set(hit.x, hit.z)
    return Boolean(onGround)
  }

  const showHover = () => {
    if (pointer.overSlab && pointer.inside && !drag.active) {
      frame.dataset.hover = ''
      canvas.style.cursor = 'pointer'
    } else {
      delete frame.dataset.hover
      canvas.style.cursor = drag.active ? 'grabbing' : 'grab'
    }
  }

  const toLocal = (event: PointerEvent) => {
    const box = canvas.getBoundingClientRect()
    const x = event.clientX - box.left
    const y = event.clientY - box.top
    pointer.ndc.set((x / box.width) * 2 - 1, -(y / box.height) * 2 + 1)
    frame.style.setProperty('--tip-x', `${x}px`)
    frame.style.setProperty('--tip-y', `${y}px`)
  }

  const onWindowPointer = (event: PointerEvent) => {
    pointer.pageX = (event.clientX / window.innerWidth) * 2 - 1
    pointer.pageY = (event.clientY / window.innerHeight) * 2 - 1
  }

  const onMove = (event: PointerEvent) => {
    frame.dataset.touched = ''
    pointer.inside = true
    toLocal(event)
    if (drag.active) {
      const dx = event.clientX - drag.lastX
      drag.lastX = event.clientX
      drag.moved += Math.abs(dx)
      drag.velocity = dx * 0.006
      drag.offset = Math.max(-1.4, Math.min(1.4, drag.offset + drag.velocity))
    }
  }

  const onDown = (event: PointerEvent) => {
    frame.dataset.touched = ''
    pointer.inside = true
    toLocal(event)
    drag.active = true
    drag.lastX = event.clientX
    drag.moved = 0
    drag.velocity = 0
    canvas.setPointerCapture(event.pointerId)
  }

  const onUp = (event: PointerEvent) => {
    if (!drag.active) return
    drag.active = false
    if (canvas.hasPointerCapture(event.pointerId)) canvas.releasePointerCapture(event.pointerId)
    // A press that barely moved is a click: on the slab it's the way in, on the floor a ring.
    if (drag.moved < 6) {
      toLocal(event)
      const onGround = aim()
      if (pointer.overSlab) onApply()
      else if (onGround) pulseAt(hit.x, hit.z)
    }
  }

  const onLeave = () => {
    pointer.inside = false
    pointer.overSlab = false
  }

  const onCancel = () => {
    drag.active = false
  }

  window.addEventListener('pointermove', onWindowPointer, { passive: true })
  canvas.addEventListener('pointermove', onMove)
  canvas.addEventListener('pointerdown', onDown)
  canvas.addEventListener('pointerup', onUp)
  canvas.addEventListener('pointercancel', onCancel)
  canvas.addEventListener('pointerleave', onLeave)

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

  const draw = (now: number) => {
    const time = seconds()
    if (loop.boot < 0) {
      loop.boot = now
      loop.nextPulse = time + 1.6
    }
    const boot = clamp01((now - loop.boot) / BOOT_MS)

    // How far the section has scrolled through the screen, 0 as it enters and 1 as it leaves.
    const box = host.getBoundingClientRect()
    const progress = clamp01((window.innerHeight - box.top) / (window.innerHeight + box.height))

    // A drag walks round the slab, keeps a little momentum, then drifts back.
    if (!drag.active) {
      drag.offset += drag.velocity
      drag.velocity *= 0.9
      drag.offset *= 0.992
    }
    target.angle = (progress - 0.5) * 0.7 + pointer.pageX * 0.1 + drag.offset
    target.radius = 10.4 - progress * 2.4
    target.height = 1.45 - progress * 0.3 - pointer.pageY * 0.2
    const ease = boot < 1 ? 0.035 : 0.06
    current.angle += (target.angle - current.angle) * ease
    current.radius += (target.radius - current.radius) * ease
    current.height += (target.height - current.height) * ease
    camera.position.set(Math.sin(current.angle) * current.radius, current.height, Math.cos(current.angle) * current.radius)
    camera.lookAt(look)

    // The pointer on the floor, followed smoothly; it lets go when the pointer leaves or is on the slab.
    if (pointer.inside) aim()
    showHover()
    const floorOn = pointer.inside && !pointer.overSlab && !drag.active ? 1 : 0
    pointer.strength += (floorOn - pointer.strength) * 0.08
    pointer.onFloor.lerp(pointer.floorTarget, 0.2)
    floorMaterial.uniforms.uPointer!.value = pointer.onFloor
    floorMaterial.uniforms.uPointerOn!.value = pointer.strength

    // The slab's own ring, every few seconds once it's on.
    if (boot >= 1 && time >= loop.nextPulse) {
      pulseAt(EDGE.x, EDGE.y)
      loop.nextPulse = time + AUTO_PULSE
    }
    floorMaterial.uniforms.uTime!.value = time
    floorMaterial.uniforms.uBoot!.value = easeOut(boot * 1.15)

    // The edge powers up from the ground; pointing at the slab turns it and the aura up.
    const power = easeOut((now - loop.boot - 500) / 1100)
    lit.scale.y = Math.max(0.001, power)
    lit.position.y = (HEIGHT * power) / 2
    const lift = pointer.overSlab ? 1 : 0
    const breathe = Math.sin(time * 1.4)
    streakMaterial.opacity = power * (0.26 + 0.08 * breathe + 0.3 * lift)
    auraMaterial.opacity += (power * (0.07 + 0.02 * breathe + 0.1 * lift) - auraMaterial.opacity) * 0.1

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
    window.removeEventListener('pointermove', onWindowPointer)
    canvas.removeEventListener('pointermove', onMove)
    canvas.removeEventListener('pointerdown', onDown)
    canvas.removeEventListener('pointerup', onUp)
    canvas.removeEventListener('pointercancel', onCancel)
    canvas.removeEventListener('pointerleave', onLeave)
    delete frame.dataset.hover
    floor.dispose()
    floorMaterial.dispose()
    slabGeometry.dispose()
    slabMaterial.dispose()
    edges.dispose()
    edgeMaterial.dispose()
    litGeometry.dispose()
    litMaterial.dispose()
    streakMap.dispose()
    streakMaterial.dispose()
    auraMap.dispose()
    auraMaterial.dispose()
    renderer.dispose()
    canvas.remove()
  }
}
