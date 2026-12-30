import { latticeBytes } from './kernel.js';

let compiledLattice;
// A separate memory per run allows the three workers (and tests) to
// advance independently. The JS and Wasm solvers see the same arrays.
export function latticeKernel(p, body, h, k, c) {
  const sand = p.object === 'sand';
  if (!sand && p.object !== 'solid' && p.object !== 'tube') return null;
  const n = body.x.length,
    m = body.from.length;
  if (n > 65535 || typeof WebAssembly === 'undefined') return null;
  const size = 2 ** Math.ceil(Math.log2(Math.max(1024, n * 4)));
  const capacity = 16 * n;
  let kernel;
  try {
    compiledLattice ??= new WebAssembly.Module(
      Uint8Array.from(atob(latticeBytes), (ch) => ch.charCodeAt(0)),
    );
    kernel = new WebAssembly.Instance(compiledLattice).exports;
    // Seven working arrays, two reference positions, flags, grid indices,
    // hash buckets, packed candidates and five arrays for spring data.
    const bytes =
      kernel.__heap_base.value +
      57 * n +
      4 * Math.max(n, m) +
      (sand ? 0 : 28 * n + 4 * size + 4 * capacity + 32 * m) +
      256;
    const pages = Math.ceil((bytes - kernel.memory.buffer.byteLength) / 65536);
    if (pages > 0) kernel.memory.grow(pages);
  } catch {
    // Local file viewers and strict content policies may disable Wasm.
    return null;
  }
  let offset = kernel.__heap_base.value;
  function allocate(Type, count, source) {
    const a = new Type(kernel.memory.buffer, offset, count);
    offset = (offset + a.byteLength + 7) & ~7;
    if (source) a.set(source);
    return a;
  }
  const point = () => allocate(Float64Array, n);
  body.x = allocate(Float64Array, n, body.x);
  body.z = allocate(Float64Array, n, body.z);
  const u = point(),
    v = point(),
    fx = point(),
    fz = point(),
    strain = point(),
    transferred = allocate(Uint8Array, n);
  kernel.points(
    n,
    body.x.byteOffset,
    body.z.byteOffset,
    u.byteOffset,
    v.byteOffset,
    fx.byteOffset,
    fz.byteOffset,
    strain.byteOffset,
    transferred.byteOffset,
    k,
    c,
  );
  const rest = allocate(Float64Array, m, body.length),
    factors = allocate(Float64Array, m);
  const pending = allocate(Int32Array, Math.max(n, m));
  const buffers = { kernel, pending, u, v, fx, fz, strain, transferred, rest, factors };
  if (sand) return buffers;
  for (let e = 0; e < m; e++) factors[e] = body.diagonal[e] ? p.shear : 1;
  kernel.bonds(
    allocate(Int32Array, m, body.from).byteOffset,
    allocate(Int32Array, m, body.to).byteOffset,
    allocate(Float64Array, m, body.length).byteOffset,
    rest.byteOffset,
    factors.byteOffset,
    p.yieldAt / 100,
    p.minLength / 100,
    p.maxLength / 100,
  );
  const sites = allocate(Uint32Array, n);
  for (let i = 0; i < n; i++) sites[i] = (body.row[i] << 16) | body.column[i];
  kernel.grid(
    h,
    sites.byteOffset,
    point().byteOffset,
    point().byteOffset,
    allocate(Int32Array, size).byteOffset,
    allocate(Int32Array, n).byteOffset,
    allocate(Int32Array, n).byteOffset,
    size,
    allocate(Uint32Array, capacity).byteOffset,
    capacity,
  );
  return buffers;
}
