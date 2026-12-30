// GIF89a encoder. Use one palette throughout the run to keep the background
// steady, and reserve the last index for unchanged pixels in delta frames.
const colorBin = (rgba, i) =>
  ((rgba[i] & 248) << 7) | ((rgba[i + 1] & 248) << 2) | (rgba[i + 2] >> 3);

export function gifPalette() {
  const count = new Uint32Array(32768);
  const rgb = Array.from({ length: 3 }, () => new Float64Array(count.length));

  function sample(rgba) {
    for (let i = 0; i < rgba.length; i += 12) {
      const bin = colorBin(rgba, i);
      count[bin]++;
      for (let k = 0; k < 3; k++) rgb[k][bin] += rgba[i + k];
    }
  }
  function finish() {
    const used = [];
    for (let i = 0; i < count.length; i++) {
      for (let k = 0; k < 3; k++)
        rgb[k][i] = count[i] ? rgb[k][i] / count[i] : ((i >> (10 - 5 * k)) & 31) * 8 + 4;
      if (count[i]) used.push(i);
    }
    // Median cut in the channel with the greatest weighted variance.
    // Square-root weights leave room for thin portal edges and heat colors.
    const weights = Float64Array.from(count, Math.sqrt);
    function box(ids) {
      let mass = 0;
      const sum = [0, 0, 0],
        squares = [0, 0, 0];
      for (const i of ids) {
        mass += weights[i];
        for (let k = 0; k < 3; k++) {
          const c = rgb[k][i];
          sum[k] += weights[i] * c;
          squares[k] += weights[i] * c * c;
        }
      }
      const mean = sum.map((v) => v / mass);
      const variance = squares.map((v, k) => v - mean[k] * sum[k]);
      const score = ids.length < 2 ? 0 : Math.max(...variance);
      return { ids, mass, mean, score, axis: variance.indexOf(score) };
    }
    const boxes = [box(used)];
    while (boxes.length < 255) {
      let top = 0;
      for (let i = 1; i < boxes.length; i++) if (boxes[i].score > boxes[top].score) top = i;
      const { ids, mass, axis, score } = boxes[top];
      if (!score) break;
      ids.sort((a, b) => rgb[axis][a] - rgb[axis][b]);
      let mid = 1,
        acc = weights[ids[0]];
      while (mid < ids.length - 1 && acc < mass / 2) acc += weights[ids[mid++]];
      boxes[top] = box(ids.slice(0, mid));
      boxes.push(box(ids.slice(mid)));
    }
    const table = new Uint8Array(768);
    boxes.forEach(({ mean }, i) => table.set(mean.map(Math.round), 3 * i));
    const lookup = new Uint8Array(count.length);
    for (let i = 0; i < count.length; i++) {
      let best = Infinity;
      for (let j = 0; j < boxes.length; j++) {
        const r = rgb[0][i] - table[3 * j],
          g = rgb[1][i] - table[3 * j + 1],
          b = rgb[2][i] - table[3 * j + 2];
        const distance = r * r + g * g + b * b;
        if (distance < best) {
          best = distance;
          lookup[i] = j;
        }
      }
    }
    return { table, lookup };
  }
  return { sample, finish };
}

export function gifEncoder(width, height, repeat, { table, lookup }) {
  const parts = [];
  let buffer = new Uint8Array(65536),
    pos = 0;
  function byte(n) {
    if (pos === buffer.length) {
      parts.push(buffer);
      buffer = new Uint8Array(65536);
      pos = 0;
    }
    buffer[pos++] = n;
  }
  function word(n) {
    byte(n);
    byte(n >> 8);
  }
  function ascii(s) {
    for (const c of s) byte(c.charCodeAt(0));
  }
  ascii('GIF89a');
  word(width);
  word(height);
  byte(247);
  byte(0);
  byte(0);
  for (const channel of table) byte(channel);
  if (repeat) {
    byte(33);
    byte(255);
    byte(11);
    ascii('NETSCAPE2.0');
    byte(3);
    byte(1);
    word(0);
    byte(0);
  }
  const previous = new Uint8Array(width * height).fill(255);
  // Record changed offsets in raster order. The gaps encode transparency
  // without a second pixel-by-pixel traversal of the delta rectangle.
  const changes = new Uint32Array(width * height);
  let changed = 0;
  const transparent = new Uint16Array(4096);
  transparent[1] = 255;
  // Prefix (12 bits) and next palette index (8 bits) address the LZW
  // dictionary directly. Erase only the entries inserted since CLEAR.
  const codes = new Uint16Array(1 << 20),
    keys = new Uint32Array(4096);
  const block = new Uint8Array(255);
  let next = 258;
  function compress(x, y, w, h) {
    let bits = 9,
      pending = 0,
      shift = 0,
      size = 0,
      longest = 1,
      prefix = -1;
    function flush() {
      byte(size);
      for (let i = 0; i < size; i++) byte(block[i]);
      size = 0;
    }
    function emit(code) {
      pending |= code << shift;
      shift += bits;
      while (shift >= 8) {
        block[size++] = pending;
        if (size === 255) flush();
        pending >>>= 8;
        shift -= 8;
      }
    }
    function clear() {
      emit(256);
      for (let i = 258; i < next; i++) codes[keys[i]] = 0;
      next = 258;
      longest = 1;
      bits = 9;
    }
    function append(index) {
      if (prefix < 0) {
        prefix = index;
        return;
      }
      const key = (prefix << 8) | index;
      const match = codes[key];
      if (match) {
        prefix = match;
        return;
      }
      emit(prefix);
      // The decoder creates each dictionary entry one code later.
      if (next === 1 << bits && bits < 12) bits++;
      if (next === 4096) clear();
      else {
        if (index === 255 && prefix === transparent[longest]) transparent[++longest] = next;
        keys[next] = key;
        codes[key] = next++;
      }
      prefix = index;
    }
    // A run of N transparent pixels can be extended only after the first
    // N-1 are in the dictionary. Track the code for each length as we go.
    function skip(count) {
      while (count > 0) {
        if (prefix === 255) {
          const length = Math.min(count + 1, longest);
          prefix = transparent[length];
          count -= length - 1;
          if (!count) break;
        }
        append(255);
        count--;
      }
    }
    byte(8);
    clear();
    let j = 0,
      gap = 0;
    // The compressed rectangle omits row margins. Count only gaps inside
    // it, joining the tail of each row to the start of the next.
    for (let row = y; row < y + h; row++) {
      let cursor = row * width + x;
      const end = cursor + w;
      while (j < changed && changes[j] < end) {
        const at = changes[j++];
        gap += at - cursor;
        if (gap) skip(gap);
        gap = 0;
        append(previous[at]);
        cursor = at + 1;
      }
      gap += end - cursor;
    }
    if (gap) skip(gap);
    emit(prefix);
    if (next === 1 << bits && bits < 12) bits++;
    emit(257);
    if (shift) block[size++] = pending;
    if (size) flush();
    byte(0);
  }
  function image(x, y, w, h, delay) {
    // Disposal 1 retains the composited canvas for the next update.
    byte(33);
    byte(249);
    byte(4);
    byte(5);
    word(delay);
    byte(255);
    byte(0);
    byte(44);
    word(x);
    word(y);
    word(w);
    word(h);
    byte(0);
    compress(x, y, w, h);
  }
  function add(rgba, delay) {
    let x0 = width,
      x1 = -1,
      y0 = height,
      y1 = -1;
    changed = 0;
    for (let y = 0, i = 0; y < height; y++) {
      for (let x = 0; x < width; x++, i++) {
        const index = lookup[colorBin(rgba, i * 4)];
        if (index === previous[i]) continue;
        changes[changed++] = i;
        previous[i] = index;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        y1 = y;
      }
    }
    if (x1 < 0) x0 = x1 = y0 = y1 = 0;
    // Split long holds into even pieces that fit GIF's 16-bit delay.
    // Transparent continuation frames leave the last drawing intact.
    const pieces = Math.ceil(delay / 65535);
    image(x0, y0, x1 - x0 + 1, y1 - y0 + 1, Math.floor(delay / pieces));
    if (pieces > 1) {
      changed = 0;
      for (let i = 1; i < pieces; i++)
        image(
          0,
          0,
          1,
          1,
          Math.floor(((i + 1) * delay) / pieces) - Math.floor((i * delay) / pieces),
        );
    }
  }
  function finish() {
    byte(59);
    parts.push(buffer.subarray(0, pos));
    return new Blob(parts, { type: 'image/gif' });
  }
  return { add, finish };
}
