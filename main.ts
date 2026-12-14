// Top-10 word frequency, least CPU.
//
// One pass over the raw bytes. Each word is folded into two base-27
// polynomial accumulators over its even and odd positions, combined
// into one key. For words of at most 6 letters this key is exact, not
// a hash: the byte digits lie in [97,122], a range narrower than the
// base, so each accumulator determines its subsequence, and the
// combination multiplier exceeds the accumulators' range width at
// that length, so distinct short words never share a key. Short-word
// repeats are therefore counted with no byte comparison at all.
// Longer words use the same polynomial as a 32-bit hash in a custom
// open-addressing table and are confirmed by a full byte comparison
// (backwards for medium words, so words sharing a long prefix
// reject on the last byte; native memcmp via Buffer.compare past 32),
// so hash collisions of any family can never merge two words. No
// string is allocated per word; words are referenced by offset.
//
// Table entries are 3 int32s: key, start offset, and a packed field
// (count in the high 20 bits, length in the low 12). That covers the
// stated limits (length <= 3000, count <= 131074) with wide margin;
// anything beyond the packed range restarts in an unpacked variant.

const fs = require('fs');

function solvePacked(buf) {
  const n = buf.length;
  let cap = 1024;
  const target = n >> 5;
  while (cap < target && cap < 1048576) cap <<= 1;
  let mask = cap - 1;
  let growAt = cap >> 1;
  let size = 0;
  let tab = new Int32Array(cap * 3);
  let slots = new Int32Array(cap);
  let i = 0;

  while (i < n) {
    while (i < n && buf[i] <= 32) i++;
    if (i >= n) break;
    const s = i;
    // Two interleaved accumulators (even/odd positions) break the
    // multiply dependency chain; combined below into one key.
    let h1 = 0;
    let h2 = 0;
    for (;;) {
      if (i >= n) break;
      let c = buf[i];
      if (c <= 32) break;
      h1 = Math.imul(h1, 27) + c;
      i++;
      if (i >= n) break;
      c = buf[i];
      if (c <= 32) break;
      h2 = Math.imul(h2, 27) + c;
      i++;
    }
    const len = i - s;
    const h = (Math.imul(h1, 100000) + h2) | 0;
    if (len > 4095) return solveGeneral(buf);
    let idx = Math.imul(h, 2654435761) & mask;
    for (;;) {
      const o = idx * 3;
      const p = tab[o + 2];
      if (p === 0) {
        tab[o] = h;
        tab[o + 1] = s;
        tab[o + 2] = 4096 + len;
        slots[size++] = idx;
        if (size >= growAt) {
          const old = tab;
          const ocap = cap;
          cap <<= 1;
          mask = cap - 1;
          growAt = cap >> 1;
          tab = new Int32Array(cap * 3);
          slots = new Int32Array(cap);
          let sc = 0;
          for (let j = 0; j < ocap; j++) {
            const oo = j * 3;
            if (old[oo + 2] !== 0) {
              let ni = Math.imul(old[oo], 2654435761) & mask;
              while (tab[ni * 3 + 2] !== 0) ni = (ni + 1) & mask;
              const no = ni * 3;
              tab[no] = old[oo];
              tab[no + 1] = old[oo + 1];
              tab[no + 2] = old[oo + 2];
              slots[sc++] = ni;
            }
          }
        }
        break;
      }
      if ((p & 4095) === len && tab[o] === h) {
        if (len <= 6) {
          if (p === len - 4096) return solveGeneral(buf); // count would wrap
          tab[o + 2] = p + 4096;
          break;
        }
        const st = tab[o + 1];
        let equal;
        if (len > 32) {
          equal = buf.compare(buf, st, st + len, s, s + len) === 0;
        } else {
          let k = len - 1;
          while (k >= 0 && buf[st + k] === buf[s + k]) k--;
          equal = k < 0;
        }
        if (equal) {
          if (p === len - 4096) return solveGeneral(buf);
          tab[o + 2] = p + 4096;
          break;
        }
      }
      idx = (idx + 1) & mask;
    }
  }

  const top = new Int32Array(10);
  let tl = 0;
  for (let si = 0; si < size; si++) {
    const idx = slots[si];
    const o = idx * 3;
    const c = tab[o + 2] >>> 12;
    if (tl === 10 && c < (tab[top[9] * 3 + 2] >>> 12)) continue;
    let pos = tl;
    while (pos > 0) {
      const pidx = top[pos - 1];
      const po = pidx * 3;
      const pc = tab[po + 2] >>> 12;
      if (pc > c) break;
      if (pc === c) {
        const a = tab[po + 1];
        const al = tab[po + 2] & 4095;
        const b = tab[o + 1];
        const bl = tab[o + 2] & 4095;
        let k = 0;
        const m = al < bl ? al : bl;
        while (k < m && buf[a + k] === buf[b + k]) k++;
        if ((k < m ? buf[a + k] - buf[b + k] : al - bl) < 0) break;
      }
      if (pos < 10) top[pos] = pidx;
      pos--;
    }
    if (pos < 10) top[pos] = idx;
    if (tl < 10) tl++;
  }

  let out = '';
  for (let t = 0; t < tl; t++) {
    const o = top[t] * 3;
    out += buf.toString('latin1', tab[o + 1], tab[o + 1] + (tab[o + 2] & 4095)) +
      ' ' + (tab[o + 2] >>> 12) + '\n';
  }
  return out;
}

// Unpacked fallback for inputs beyond the packed field's range
// (word length > 4095 or a count above 2^20 - 1). Same algorithm,
// 4 int32s per entry: key, start, length, count.
function solveGeneral(buf) {
  const n = buf.length;
  let cap = 1024;
  const target = n >> 5;
  while (cap < target && cap < 1048576) cap <<= 1;
  let mask = cap - 1;
  let growAt = cap >> 1;
  let size = 0;
  let tab = new Int32Array(cap * 4);
  let slots = new Int32Array(cap);
  let i = 0;

  while (i < n) {
    while (i < n && buf[i] <= 32) i++;
    if (i >= n) break;
    const s = i;
    // Two interleaved accumulators (even/odd positions) break the
    // multiply dependency chain; combined below into one key.
    let h1 = 0;
    let h2 = 0;
    for (;;) {
      if (i >= n) break;
      let c = buf[i];
      if (c <= 32) break;
      h1 = Math.imul(h1, 27) + c;
      i++;
      if (i >= n) break;
      c = buf[i];
      if (c <= 32) break;
      h2 = Math.imul(h2, 27) + c;
      i++;
    }
    const len = i - s;
    const h = (Math.imul(h1, 100000) + h2) | 0;
    let idx = Math.imul(h, 2654435761) & mask;
    for (;;) {
      const o = idx << 2;
      const l = tab[o + 2];
      if (l === 0) {
        tab[o] = h;
        tab[o + 1] = s;
        tab[o + 2] = len;
        tab[o + 3] = 1;
        slots[size++] = idx;
        if (size >= growAt) {
          const old = tab;
          const ocap = cap;
          cap <<= 1;
          mask = cap - 1;
          growAt = cap >> 1;
          tab = new Int32Array(cap * 4);
          slots = new Int32Array(cap);
          let sc = 0;
          for (let j = 0; j < ocap; j++) {
            const oo = j << 2;
            if (old[oo + 2] !== 0) {
              let ni = Math.imul(old[oo], 2654435761) & mask;
              while (tab[(ni << 2) + 2] !== 0) ni = (ni + 1) & mask;
              const no = ni << 2;
              tab[no] = old[oo];
              tab[no + 1] = old[oo + 1];
              tab[no + 2] = old[oo + 2];
              tab[no + 3] = old[oo + 3];
              slots[sc++] = ni;
            }
          }
        }
        break;
      }
      if (l === len && tab[o] === h) {
        if (len <= 6) {
          tab[o + 3]++;
          break;
        }
        const st = tab[o + 1];
        let equal;
        if (len > 32) {
          equal = buf.compare(buf, st, st + len, s, s + len) === 0;
        } else {
          let k = len - 1;
          while (k >= 0 && buf[st + k] === buf[s + k]) k--;
          equal = k < 0;
        }
        if (equal) {
          tab[o + 3]++;
          break;
        }
      }
      idx = (idx + 1) & mask;
    }
  }

  const top = new Int32Array(10);
  let tl = 0;
  for (let si = 0; si < size; si++) {
    const idx = slots[si];
    const o = idx << 2;
    const c = tab[o + 3];
    if (tl === 10 && c < tab[(top[9] << 2) + 3]) continue;
    let pos = tl;
    while (pos > 0) {
      const pidx = top[pos - 1];
      const po = pidx << 2;
      const pc = tab[po + 3];
      if (pc > c) break;
      if (pc === c) {
        const a = tab[po + 1];
        const al = tab[po + 2];
        const b = tab[o + 1];
        const bl = tab[o + 2];
        let k = 0;
        const m = al < bl ? al : bl;
        while (k < m && buf[a + k] === buf[b + k]) k++;
        if ((k < m ? buf[a + k] - buf[b + k] : al - bl) < 0) break;
      }
      if (pos < 10) top[pos] = pidx;
      pos--;
    }
    if (pos < 10) top[pos] = idx;
    if (tl < 10) tl++;
  }

  let out = '';
  for (let t = 0; t < tl; t++) {
    const o = top[t] << 2;
    out += buf.toString('latin1', tab[o + 1], tab[o + 1] + tab[o + 2]) +
      ' ' + tab[o + 3] + '\n';
  }
  return out;
}

const inDir = process.argv[2] || '/input';
const outDir = process.argv[3] || '/output';
const names = fs.readdirSync(inDir);
let name = names[0];
for (let j = 0; j < names.length; j++) {
  if (names[j].endsWith('.in')) { name = names[j]; break; }
}
const id = name.endsWith('.in') ? name.slice(0, -3) : name;
const answer = solvePacked(fs.readFileSync(inDir + '/' + name));
try {
  fs.writeFileSync(outDir + '/' + id + '.out', answer);
} catch (e) {
  fs.mkdirSync(outDir, { recursive: true });
  fs.writeFileSync(outDir + '/' + id + '.out', answer);
}
