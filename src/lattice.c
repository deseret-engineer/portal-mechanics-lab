// Double-precision worker kernels for lattices and grains. The JS solver
// owns the memory and handles portal events. Preserve its summation order.
#include <wasm_simd128.h>
typedef unsigned int u32;
typedef unsigned char u8;
#define EXPORT(name) __attribute__((export_name(#name)))
#define absd __builtin_fabs
#define sqrt __builtin_sqrt
static inline double min(double a, double b) { return a < b ? a : b; }
static inline double max(double a, double b) { return a > b ? a : b; }
static int n, mask, used, capacity, built;
static double *x, *z, *u, *v, *fx, *fz, *strain;
static double *rest, *length, *factor, *refX, *refZ;
static u8 *passed;
static u32 *site;
static int *from, *to, *head, *next, *occupied;
static u32 *pairs;
static double k, c, yieldRatio, minRatio, maxRatio, diameter, pad, cell, inv, eps;

EXPORT(points)
void points(int count, double *X, double *Z, double *U, double *V, double *FX, double *FZ,
            double *strainData, u8 *out, double K, double C) {
  n = count;
  x = X;
  z = Z;
  u = U;
  v = V;
  fx = FX;
  fz = FZ;
  strain = strainData;
  passed = out;
  k = K;
  c = C;
}

EXPORT(bonds)
void bonds(int *a, int *b, double *l, double *r, double *f, double yield, double low, double high) {
  from = a;
  to = b;
  length = l;
  rest = r;
  factor = f;
  yieldRatio = yield;
  minRatio = low;
  maxRatio = high;
}

EXPORT(grid)
void grid(double h, u32 *sites, double *X, double *Z, int *bins, int *chain, int *keys, int size,
          u32 *list, int limit) {
  site = sites;
  refX = X;
  refZ = Z;
  head = bins;
  next = chain;
  occupied = keys;
  mask = size - 1;
  pairs = list;
  capacity = limit;
  diameter = h * .91;
  pad = h * .7;
  cell = diameter + pad;
  inv = 1 / cell;
  eps = 1e-8 * h;
}

typedef double vec2 __attribute__((vector_size(16)));
static inline void yieldLink(int e, int i, int j, double dl, double l, double extra,
                             double plastic) {
  double relaxed = l + (dl > 0 ? extra : -extra) * plastic;
  double r = min(maxRatio * length[e], max(minRatio * length[e], relaxed));
  rest[e] = r;
  double permanent = absd(r - l) / (8 * length[e]);
  strain[i] += permanent;
  strain[j] += permanent;
}
EXPORT(springs)
void springs(int start, int end, double plastic) {
  for (int e = start; e < end;) {
    int i = from[e];
    double X = x[i], Z = z[i], U = u[i], V = v[i], FX = fx[i], FZ = fz[i];
    // A typical interior site has four springs. Solve two concurrently,
    // and accumulate in the original scalar order to avoid roundoff drift.
    if (e + 3 < end && from[e + 3] == i) {
#pragma clang loop unroll(full)
      for (int batch = 0; batch < 2; batch++) {
        int j = to[e], q = to[e + 1];
        vec2 dx = (vec2){x[j], x[q]} - X, dz = (vec2){z[j], z[q]} - Z;
        vec2 d = wasm_f64x2_sqrt(dx * dx + dz * dz);
        d = (vec2)wasm_v128_bitselect((v128_t)wasm_f64x2_splat(1e-12), (v128_t)d, (v128_t)(d == 0));
        vec2 scale = 1.0 / d, l = wasm_v128_load(rest + e), dl = d - l;
        vec2 extra = (vec2)wasm_f64x2_abs((v128_t)dl) - l * yieldRatio;
        if (plastic && wasm_v128_any_true((v128_t)(extra > 0))) {
          if (extra[0] > 0)
            yieldLink(e, i, j, dl[0], l[0], extra[0], plastic);
          if (extra[1] > 0)
            yieldLink(e + 1, i, q, dl[1], l[1], extra[1], plastic);
        }
        vec2 du = (vec2){u[j], u[q]} - U, dv = (vec2){v[j], v[q]} - V;
        vec2 rate = (du * dx + dv * dz) * scale;
        vec2 force = (k * dl + c * rate) * (vec2)wasm_v128_load(factor + e) * scale;
        vec2 a = force * dx, b = force * dz;
        FX = FX + a[0] + a[1];
        FZ = FZ + b[0] + b[1];
        fx[j] -= a[0];
        fx[q] -= a[1];
        fz[j] -= b[0];
        fz[q] -= b[1];
        e += 2;
      }
    } else
      do {
        int j = to[e];
        double dx = x[j] - X, dz = z[j] - Z;
        double d = sqrt(dx * dx + dz * dz);
        if (!d)
          d = 1e-12;
        double scale = 1 / d, l = rest[e], dl = d - l;
        double extra = absd(dl) - l * yieldRatio;
        if (extra > 0 && plastic) {
          yieldLink(e, i, j, dl, l, extra, plastic);
        }
        double rate = ((u[j] - U) * dx + (v[j] - V) * dz) * scale;
        double force = (k * dl + c * rate) * factor[e] * scale;
        FX += force * dx;
        fx[j] -= force * dx;
        FZ += force * dz;
        fz[j] -= force * dz;
        e++;
      } while (e < end && from[e] == i);
    fx[i] = FX;
    fz[i] = FZ;
  }
}

// Put the tangent and normal displacements in separate SIMD lanes.
// The diagonal of their bounding box bounds every relative displacement.
static int changed(void) {
  vec2 lo = {x[0] - refX[0], z[0] - refZ[0]}, hi = lo;
  for (int i = 1; i < n; i++) {
    vec2 d = {x[i] - refX[i], z[i] - refZ[i]};
    lo = (vec2)wasm_f64x2_pmin((v128_t)lo, (v128_t)d);
    hi = (vec2)wasm_f64x2_pmax((v128_t)hi, (v128_t)d);
    if ((i & 31) == 0) {
      vec2 span = hi - lo;
      if (span[0] * span[0] + span[1] * span[1] >= pad * pad)
        return 1;
    }
  }
  vec2 span = hi - lo;
  return span[0] * span[0] + span[1] * span[1] >= pad * pad;
}
// Match the half stencil in contact.js. A packed pair needs four bytes.
// Return before writing any forces if a pathological pile needs more space.
static int rebuild(void) {
  int count = 0;
  used = 0;
  __builtin_memset(head, 255, (mask + 1) * 4);
  for (int i = 0; i < n; i++) {
    double X = x[i], Z = z[i];
    refX[i] = X;
    refZ[i] = Z;
    double cx = __builtin_floor(X * inv), cy = __builtin_floor(Z * inv);
    // Reduce to a table index without overflowing the integer conversion
    // on very long flights. JS truncates to the low bits after flooring.
    double hash = cx * 257 + cy;
    if (!(absd(hash) < 9e18))
      return 0;
    int key = (absd(hash) < 2147483647.0 ? (int)hash : (int)(long long)hash) & mask;
    if (head[key] == -1)
      occupied[count++] = key;
    next[i] = head[key];
    head[key] = i;
  }
  const int offsets[5] = {0, 1, 256, 257, 258};
  for (int r = 0; r < count; r++) {
    int key = occupied[r];
#pragma clang loop unroll(full)
    for (int a = 0; a < 5; a++) {
      int start = head[(key + offsets[a]) & mask];
      if (start < 0)
        continue;
      for (int i = head[key]; i >= 0; i = next[i]) {
        // All partners in this bin fit in the spare tail of the array.
        if (used + n > capacity)
          return 0;
        double X = x[i], Z = z[i];
        u32 origin = site[i] + 0x10001u;
        for (int j = a ? start : next[i]; j >= 0; j = next[j]) {
          double dx = x[j] - X, dz = z[j] - Z;
          // Branchless filtering of bonded sites in the dense lattice.
          // A bonded neighbor has both signed offsets in [-1,1].
          u32 delta = origin - site[j];
          int far = (delta > 0x2ffffu) | ((delta & 65535) > 2);
          pairs[used] = (u32)i << 16 | j;
          used += far & (dx * dx + dz * dz < cell * cell);
        }
      }
    }
  }
  built = 1;
  return 1;
}

EXPORT(contacts)
int contacts(void) {
  if ((!built || changed()) && !rebuild())
    return -1;
  int count = 0;
  for (int a = 0; a < used; a++) {
    u32 pair = pairs[a];
    int i = pair >> 16, j = pair & 65535;
    double dx = x[j] - x[i], dz = z[j] - z[i];
    double squared = dx * dx + dz * dz;
    if (squared >= diameter * diameter)
      continue;
    if (passed[i] != passed[j] && (passed[i] ? z[i] < 0 || z[j] > 0 : z[j] < 0 || z[i] > 0))
      continue;
    double d = sqrt(squared);
    if (d > eps) {
      dx /= d;
      dz /= d;
    } else {
      dx = i > j ? 1 : -1;
      dz = 0;
    }
    double du = u[j] - u[i], dv = v[j] - v[i], rate = du * dx + dv * dz;
    double pressure = max(0, k * (diameter - d) - c * rate);
    double limit = .26 * pressure;
    double shear = max(-limit, min(limit, c * (dv * dx - du * dz)));
    double px = pressure * dx + shear * dz, pz = pressure * dz - shear * dx;
    fx[i] -= px;
    fz[i] -= pz;
    fx[j] += px;
    fz[j] += pz;
    count++;
  }
  return count;
}

// Kick and drift the bulk of the lattice. Leave exceptional particles
// at their old positions for portal.js: crossings, cap sweeps and plate
// impacts still use one event handler, in particle order.
EXPORT(advance)
int advance(double dt, double gx, double gz, double gravity, double sweep, double floor,
            double clear, double reach, double stop, double limit, double air, double speed,
            double jet, double half, double extent, int stopped, double friction, int *pending) {
  int count = 0, near = 0;
  for (int i = 0; i < n; i++) {
    int out = passed[i];
    double X = x[i], Z = z[i];
    double U = u[i] + dt * (fx[i] - (out ? gx : 0));
    double V = v[i] + dt * (fz[i] + (out ? gz : gravity));
    if (air) {
      double d = out ? Z : -Z;
      if (d >= 0 && (!out || (jet && d < extent))) {
        double r = X / (half + .22 * d);
        if (absd(r) < 1) {
          double decay = out ? 1 - d / extent : 1;
          double target = out ? jet * (decay * decay) : speed;
          double weight = air * min(1, 4 * (1 - absd(r))) * decay;
          V += (target - V) * weight;
          if (out)
            U += (.22 * r * target - U) * weight;
        }
      }
    }
    if (!out && Z + V * dt < floor) {
      V = max(sweep, V);
      U *= friction;
    }
    u[i] = U;
    v[i] = V;
    double X1 = X + dt * U, Z1 = Z + dt * V;
    if (!out)
      Z1 = max(floor, Z1);
    if ((!out && ((Z1 >= 0 && Z <= 0) || (stopped && Z1 > 0))) ||
        (out && ((Z >= 0 && Z1 < 0) || (Z1 >= stop && absd(X1) <= limit))) ||
        ((absd(X) >= clear || absd(X1) >= clear) && min(Z, Z1) <= reach && max(Z, Z1) >= -reach)) {
      pending[count++] = i;
    } else {
      x[i] = X1;
      z[i] = Z1;
      near |= absd(X1) > clear;
    }
  }
  return near ? ~count : count;
}

// Identify possible lip contacts into a compact list. The JS edge-tension
// path is needed only on those bonds, never on every edge of a split grid.
EXPORT(edges)
int edges(int length, double clear, int *pending) {
  int count = 0;
  for (int e = 0; e < length; e++) {
    int i = from[e], j = to[e];
    if (passed[i] != passed[j] && (absd(x[i]) > clear || absd(x[j]) > clear))
      pending[count++] = e;
  }
  return count;
}
