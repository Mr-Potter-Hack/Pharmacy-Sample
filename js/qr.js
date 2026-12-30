/**
 * Pure offline SVG QR Code generator (Model 2, Byte Mode, ECC Level M, Versions 1–6).
 * Zero external CDN dependencies — ideal for slow mobile networks & printed laminated standees.
 */
(function (global) {
  'use strict';

  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    EXP[i] = x;
    LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];

  function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return EXP[LOG[a] + LOG[b]];
  }

  function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsComputeEC(data, ecLen) {
    const gen = rsGeneratorPoly(ecLen);
    const res = new Uint8Array(data.length + ecLen);
    res.set(data);
    for (let i = 0; i < data.length; i++) {
      const coef = res[i];
      if (coef !== 0) {
        for (let j = 1; j < gen.length; j++) {
          res[i + j] ^= gfMul(gen[j], coef);
        }
      }
    }
    return Array.from(res.slice(data.length));
  }

  const VERSIONS_M = [
    null,
    { v: 1, size: 21, data: 16, ec: 10, blocks: 1, align: [] },
    { v: 2, size: 25, data: 28, ec: 16, blocks: 1, align: [6, 18] },
    { v: 3, size: 29, data: 44, ec: 26, blocks: 1, align: [6, 22] },
    { v: 4, size: 33, data: 64, ec: 18, blocks: 2, align: [6, 26] },
    { v: 5, size: 37, data: 86, ec: 24, blocks: 2, align: [6, 30] },
    { v: 6, size: 41, data: 108, ec: 16, blocks: 4, align: [6, 34] }
  ];

  // Format info BCH(15,5) masked with 0x5412 for ECC Level M (00), masks 0..7
  const FORMAT_INFO_M = [
    0x5412, 0x5125, 0x5e7c, 0x5b4b,
    0x45f9, 0x40ce, 0x4f97, 0x4aa0
  ];

  function encodeBytes(text) {
    if (typeof TextEncoder !== 'undefined') {
      return Array.from(new TextEncoder().encode(text));
    }
    const out = [];
    for (let i = 0; i < text.length; i++) out.push(text.charCodeAt(i) & 0xff);
    return out;
  }

  function buildCodewords(bytes, spec) {
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };

    pushBits(0b0100, 4);
    pushBits(bytes.length, 8);
    for (const b of bytes) pushBits(b, 8);

    const maxBits = spec.data * 8;
    const termLen = Math.min(4, maxBits - bits.length);
    pushBits(0, termLen);
    while (bits.length % 8 !== 0) bits.push(0);

    const codewords = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      codewords.push(byte);
    }

    let padIdx = 0;
    const pads = [0xec, 0x11];
    while (codewords.length < spec.data) {
      codewords.push(pads[padIdx % 2]);
      padIdx++;
    }

    const blockDataLen = spec.data / spec.blocks;
    const dataBlocks = [];
    const ecBlocks = [];
    for (let b = 0; b < spec.blocks; b++) {
      const slice = codewords.slice(b * blockDataLen, (b + 1) * blockDataLen);
      dataBlocks.push(slice);
      ecBlocks.push(rsComputeEC(slice, spec.ec));
    }

    const interleaved = [];
    for (let i = 0; i < blockDataLen; i++) {
      for (let b = 0; b < spec.blocks; b++) interleaved.push(dataBlocks[b][i]);
    }
    for (let i = 0; i < spec.ec; i++) {
      for (let b = 0; b < spec.blocks; b++) interleaved.push(ecBlocks[b][i]);
    }
    return interleaved;
  }

  function createMatrix(spec) {
    const n = spec.size;
    const grid = Array.from({ length: n }, () => new Array(n).fill(false));
    const fixed = Array.from({ length: n }, () => new Array(n).fill(false));

    const setModule = (r, c, dark, isFixed) => {
      if (r < 0 || c < 0 || r >= n || c >= n) return;
      grid[r][c] = dark;
      if (isFixed) fixed[r][c] = true;
    };

    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const r = r0 + dr;
          const c = c0 + dc;
          if (r < 0 || c < 0 || r >= n || c >= n) continue;
          const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const dark =
            inOuter &&
            (dr === 0 || dr === 6 || dc === 0 || dc === 6 ||
              (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
          setModule(r, c, dark, true);
        }
      }
    };

    drawFinder(0, 0);
    drawFinder(0, n - 7);
    drawFinder(n - 7, 0);

    for (const r of spec.align) {
      for (const c of spec.align) {
        if ((r < 9 && c < 9) || (r < 9 && c > n - 10) || (r > n - 10 && c < 9)) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setModule(r + dr, c + dc, dark, true);
          }
        }
      }
    }

    for (let i = 8; i < n - 8; i++) {
      setModule(6, i, i % 2 === 0, true);
      setModule(i, 6, i % 2 === 0, true);
    }

    setModule(n - 8, 8, true, true);

    for (let i = 0; i < 9; i++) {
      if (i !== 6) {
        fixed[8][i] = true;
        fixed[i][8] = true;
      }
    }
    for (let i = 0; i < 8; i++) {
      fixed[8][n - 1 - i] = true;
      if (i < 7) fixed[n - 1 - i][8] = true;
    }

    return { grid, fixed };
  }

  function applyFormatInfo(grid, n, mask) {
    const bits = FORMAT_INFO_M[mask];
    const getBit = (i) => ((bits >>> i) & 1) === 1;

    const tlCols = [0, 1, 2, 3, 4, 5, 7, 8];
    for (let i = 0; i < 8; i++) grid[8][tlCols[i]] = getBit(14 - i);
    const tlRows = [7, 5, 4, 3, 2, 1, 0];
    for (let i = 0; i < 7; i++) grid[tlRows[i]][8] = getBit(6 - i);

    for (let i = 0; i < 7; i++) grid[n - 1 - i][8] = getBit(14 - i);
    for (let i = 0; i < 8; i++) grid[8][n - 8 + i] = getBit(7 - i);
  }

  function maskFn(mask, r, c) {
    switch (mask) {
      case 0: return (r + c) % 2 === 0;
      case 1: return r % 2 === 0;
      case 2: return c % 3 === 0;
      case 3: return (r + c) % 3 === 0;
      case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
      case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
      case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      default: return false;
    }
  }

  function penaltyScore(grid) {
    const n = grid.length;
    let score = 0;
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (grid[r][c] === grid[r][c - 1]) run++;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (grid[r][c] === grid[r - 1][c]) run++;
        else { if (run >= 5) score += 3 + (run - 5); run = 1; }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = grid[r][c];
        if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) score += 3;
      }
    }
    let dark = 0;
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) if (grid[r][c]) dark++;
    }
    score += Math.floor(Math.abs((dark * 100) / (n * n) - 50) / 5) * 10;
    return score;
  }

  function generateMatrix(text) {
    const bytes = encodeBytes(text);
    const neededData = Math.ceil((4 + 8 + bytes.length * 8) / 8);
    let spec = null;
    for (let v = 1; v < VERSIONS_M.length; v++) {
      if (VERSIONS_M[v].data >= neededData) { spec = VERSIONS_M[v]; break; }
    }
    if (!spec) throw new Error('URL too long for compact QR encoder (max ~106 bytes).');

    const codewords = buildCodewords(bytes, spec);
    const dataBits = [];
    for (const cw of codewords) {
      for (let i = 7; i >= 0; i--) dataBits.push((cw >>> i) & 1);
    }

    const { grid: baseGrid, fixed } = createMatrix(spec);
    const n = spec.size;
    let bitIdx = 0;
    let upward = true;
    for (let c = n - 1; c >= 1; c -= 2) {
      if (c === 6) c = 5;
      for (let i = 0; i < n; i++) {
        const r = upward ? n - 1 - i : i;
        for (let dc = 0; dc < 2; dc++) {
          const cc = c - dc;
          if (!fixed[r][cc]) {
            baseGrid[r][cc] = bitIdx < dataBits.length ? dataBits[bitIdx] === 1 : false;
            bitIdx++;
          }
        }
      }
      upward = !upward;
    }

    let bestGrid = null;
    let bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      const candidate = baseGrid.map((row) => row.slice());
      for (let r = 0; r < n; r++) {
        for (let c = 0; c < n; c++) {
          if (!fixed[r][c] && maskFn(m, r, c)) candidate[r][c] = !candidate[r][c];
        }
      }
      applyFormatInfo(candidate, n, m);
      const s = penaltyScore(candidate);
      if (s < bestScore) { bestScore = s; bestGrid = candidate; }
    }
    return bestGrid;
  }

  function renderQRSVG(text, options) {
    const opts = Object.assign({ margin: 3, dark: '#0B1F1C', light: '#FFFFFF', title: 'QR Code' }, options || {});
    const matrix = generateMatrix(text);
    const n = matrix.length;
    const total = n + opts.margin * 2;
    let pathD = '';
    for (let r = 0; r < n; r++) {
      for (let c = 0; c < n; c++) {
        if (matrix[r][c]) pathD += 'M' + (c + opts.margin) + ',' + (r + opts.margin) + 'h1v1h-1z';
      }
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + total + ' ' + total + '" role="img" aria-label="' + opts.title + '" shape-rendering="crispEdges"><rect width="' + total + '" height="' + total + '" fill="' + opts.light + '"/><path d="' + pathD + '" fill="' + opts.dark + '"/></svg>';
  }

  global.PharmacyQR = {
    generateMatrix: generateMatrix,
    renderSVG: renderQRSVG
  };
})(window);