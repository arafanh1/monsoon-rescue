import { initScene } from './scene.js'
import { valley } from './valley.js'
import { prepareMap } from './map.js'
import { loadPilot } from './pilot.js'

// The title and dispatch screen don't reserve a graphics context. Keep the
// loading page up until the same scene used for flight has actually drawn.
export const paintFrame = () => new Promise((resolve) => requestAnimationFrame(resolve))
export function openDevice(canvas) {
  const opts = { antialias: false, alpha: false }
  return (
    canvas.getContext('webgl2', { ...opts, powerPreference: 'high-performance' }) ||
    canvas.getContext('webgl2', opts)
  )
}

export async function loadWorld(canvas, gl, flight, progress, own) {
  async function stage(label) {
    progress(label)
    // Give the browser a paint opportunity between expensive construction steps.
    await paintFrame()
    if (!canvas.isConnected || gl.isContextLost()) throw Error('Graphics connection interrupted')
  }
  await stage('Getting the crew ready')
  let timer
  let pilot
  try {
    pilot = await Promise.race([
      loadPilot(),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('Crew files took too long to load')), 18000)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
  await stage('Drawing the flight map')
  prepareMap()
  const world = await initScene(canvas, valley, pilot, { stage, own })
  await stage('Preparing the lights')
  try {
    await Promise.race([
      world.prepare(flight),
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(Error('Preparing the lights timed out')), 20000)
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
  // Compile visible cockpit surfaces and the wide departure view here.
  // The first frame of boarding should not also be the first time a shader
  // runs. Keep temporary pilot and camera transforms off the actual flight.
  if(flight.apron) {
    if(flight.task){
      await stage('Checking the approach')
      // Prime the nearby terrain, crew and their shadow variants before takeoff.
      const site=flight.task
      world.render({...flight,dispatch:null,apron:null,stage:'site',x:site.x,z:site.z+48,
        y:site.y+54,agl:54,yaw:0,landed:false})
    }
    await stage('Checking the cockpit')
    world.render({...flight,dispatch:null,apron:{...flight.apron,enter:2.3}})
    await stage('Warming up the aircraft')
    world.render({...flight,dispatch:null,apron:null})
  }
  await stage('Checking the flight camera')
  world.render(flight)
  await verifyImage(gl)
  await stage('Finishing preflight')
  // Do not enter the simulation until the first draw has been submitted.
  const status = gl.getError()
  if (status !== gl.NO_ERROR || gl.isContextLost()) throw Error('Graphics check failed (' + status + ')')
  return world
}

// Queue tiny samples before the browser discards the back buffer. Check
// the result only once at launch, never as part of the regular flight loop.
async function verifyImage(gl) {
  const samples = [
    [0.27, 0.59],
    [0.53, 0.52],
    [0.66, 0.33],
    [0.45, 0.73],
    [0.88, 0.82],
  ]
  const pixels = new Uint8Array(samples.length * 4)
  const buffer = gl.createBuffer()
  let fence
  try {
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer)
    gl.bufferData(gl.PIXEL_PACK_BUFFER, pixels.length, gl.STREAM_READ)
    samples.forEach(([x, y], i) =>
      gl.readPixels(
        Math.floor(x * gl.drawingBufferWidth),
        Math.floor(y * gl.drawingBufferHeight),
        1,
        1,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        i * 4,
      ),
    )
    fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    gl.flush()
    const start = performance.now()
    while (fence && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) {
      if (gl.isContextLost() || performance.now() - start > 16000) throw Error('First frame did not complete')
      await paintFrame()
    }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, buffer)
    gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, pixels)
    if (!pixels.some((n, i) => i % 4 !== 3 && n > 5)) throw Error('Blank first frame')
  } finally {
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null)
    if (fence) gl.deleteSync(fence)
    gl.deleteBuffer(buffer)
  }
}
