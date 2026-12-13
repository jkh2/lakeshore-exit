/// <reference types="@webgpu/types" />

// Compute tileable high-cloud density and directional self-shadow once. The
// game keeps drawing on WebGL2, including on devices without a WebGPU adapter.
// No per-frame readback, no second rendering canvas or long-lived GPU device.
const SIZE = 512;
const code = /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> field: array<u32>;

fn hash(p: vec2u, mask: u32) -> f32 {
  let q = p & vec2u(mask);
  var v = (q.x * 1597334677u) ^ (q.y * 3812015801u);
  v = (v ^ (v >> 16u)) * 2246822519u;
  return f32(v ^ (v >> 13u)) / 4294967295.;
}

fn noise(p: vec2f, n: u32) -> f32 {
  let cell = p * f32(n);
  let i = vec2u(floor(cell));
  let s = smoothstep(vec2f(0), vec2f(1), fract(cell));
  return mix(
    mix(hash(i, n-1u), hash(i+vec2u(1,0), n-1u), s.x),
    mix(hash(i+vec2u(0,1), n-1u), hash(i+vec2u(1,1), n-1u), s.x),
    s.y
  );
}

fn weather(uv:vec2f) -> f32 {
  let p = uv + vec2f(noise(uv,8u), noise(uv+.37,8u))*.06;
  var sum = 0.;
  var weight = .42;
  for(var i=0u;i<7u;i++){
    sum += noise(p,4u<<i) * weight;
    weight *= .59;
  }
  return sum;
}

@compute @workgroup_size(8,8)
fn main(@builtin(global_invocation_id) id: vec3u) {
  let uv = vec2f(id.xy)/512. + vec2f(1);
  let d = weather(uv);
  let relief = d - weather(uv + vec2f(-.009, -.005));
  field[id.y*512u+id.x] = pack4x8unorm(vec4f(d, .5+relief*4., 0., 1.));
}`;

async function bake() {
  const adapter = await navigator.gpu?.requestAdapter();
  if (!adapter) return null;
  const device = await adapter.requestDevice();
  try {
    const pipeline = await device.createComputePipelineAsync({
      layout: "auto",
      compute: { module: device.createShaderModule({ code }), entryPoint: "main" },
    });
    const size = SIZE * SIZE * 4;
    const output = device.createBuffer({
      size,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });
    const read = device.createBuffer({
      size,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });
    const commands = device.createCommandEncoder();
    const pass = commands.beginComputePass();
    pass.setPipeline(pipeline);
    pass.setBindGroup(
      0,
      device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: { buffer: output } }],
      }),
    );
    pass.dispatchWorkgroups(SIZE / 8, SIZE / 8);
    pass.end();
    commands.copyBufferToBuffer(output, 0, read, 0, size);
    device.queue.submit([commands.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    const tile = new Uint8Array(read.getMappedRange().slice(0));
    read.unmap();
    return tile;
  } finally {
    device.destroy();
  }
}

let cached: Promise<Uint8Array | null> | undefined;
export function highClouds() {
  return (cached ??= bake().catch((error) => {
    console.warn("High clouds unavailable", String(error));
    return null;
  }));
}

// A smaller, periodic value-noise field for browsers with no WebGPU adapter.
// Bake once so the fragment shader is just one texture sample on either path.
let fallback: Uint8Array | undefined;
export function cloudFallback() {
  if (fallback) return fallback;
  const size = 256;
  const pixels = new Uint8Array(size * size * 4);
  const density = new Float32Array(size * size);
  let seed = 43;
  let weight = 0.39;
  const ease = (t: number) => t * t * (3 - 2 * t);
  for (let n = 4; n <= size; n *= 2) {
    const grid = Float32Array.from({ length: n * n }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 4294967296;
    });
    for (let y = 0; y < size; y++) {
      const v = (y * n) / size;
      const top = Math.floor(v) * n;
      const bottom = (top + n) % (n * n);
      const fy = ease(v % 1);
      for (let x = 0; x < size; x++) {
        const u = (x * n) / size;
        const l = Math.floor(u),
          r = (l + 1) % n;
        const fx = ease(u % 1);
        const a = grid[top + l]! * (1 - fx) + grid[top + r]! * fx;
        const b = grid[bottom + l]! * (1 - fx) + grid[bottom + r]! * fx;
        const k = y * size + x;
        density[k] = density[k]! + weight * (a * (1 - fy) + b * fy);
      }
    }
    weight *= 0.62;
  }
  for (let i = 0; i < density.length; i++) {
    const behind = ((i + size - 2) % size) + ((Math.floor(i / size) + size - 1) % size) * size;
    const d = density[i]!;
    pixels[i * 4] = Math.min(255, 255 * d);
    pixels[i * 4 + 1] = Math.min(255, Math.max(0, 128 + 1020 * (d - density[behind]!)));
    pixels[i * 4 + 3] = 255;
  }
  return (fallback = pixels);
}
