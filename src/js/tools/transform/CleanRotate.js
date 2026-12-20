/*!
  Edge rules adapted from CleanRotate 1.0.0 by Astropulse.
  Copyright (c) Astropulse
  Permission is hereby granted, free of charge, to any person obtaining a copy
  of this software and associated documentation files (the "Software"), to deal
  in the Software without restriction, including without limitation the rights
  to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
  copies of the Software, and to permit persons to whom the Software is
  furnished to do so, subject to the following conditions:
  The above copyright notice and this permission notice shall be included in all
  copies or substantial portions of the Software.
  THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
  IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
  FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
  LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
  OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
  SOFTWARE.
*/
(function () {
  const ns = $.namespace("pskl.tools.transform");
  const diagonalRadius = Math.SQRT1_2;
  const slopeRadius = Math.sqrt(5) / 2;

  // Piskel packs RGBA into a single integer, with alpha in the high byte.
  function distance(a, b) {
    if (a === b) {
      return 0;
    }
    return Math.sqrt(
      ((a & 255) - (b & 255)) ** 2 +
        (((a >>> 8) & 255) - ((b >>> 8) & 255)) ** 2 +
        (((a >>> 16) & 255) - ((b >>> 16) & 255)) ** 2 +
        ((a >>> 24) - (b >>> 24)) ** 2
    );
  }

  function higher(a, b) {
    return a >>> 24 === b >>> 24
      ? distance(a, 0xffffffff) < distance(b, 0xffffffff)
      : a >>> 24 > b >>> 24;
  }

  // Inspect one corner in local coordinates. f is forward, d is down.
  //   ub   u  uf  uff
  //    b   c   f   ff
  //   db   d  df  dff
  //  ddb  dd ddf
  // Reflect the reads for the adjacent corners without copying the frame.
  function corner(frame, col, row, sx, sy, c, x, y) {
    const diagonal = x + y;
    const shallow = x + 2 * y;
    const steep = 2 * x + y;
    // No one-pixel edge can reach this sample.
    if (
      diagonal < 1 - diagonalRadius &&
      Math.max(shallow, steep) < 1.5 - slopeRadius
    ) {
      return c;
    }
    function read(i, j) {
      return frame.getPixel(col + i * sx, row + j * sy) || 0;
    }
    const f = read(1, 0),
      d = read(0, 1);
    if (c === f && c === d) {
      return c;
    }
    const u = read(0, -1),
      b = read(-1, 0),
      uf = read(1, -1),
      db = read(-1, 1),
      df = read(1, 1);
    // Keep alternating dither pixels distinct.
    if (
      f === d &&
      b === u &&
      c !== f &&
      uf === df &&
      df === db &&
      db === read(-1, -1)
    ) {
      return c;
    }
    const ff = read(2, 0),
      dd = read(0, 2),
      dff = read(2, 1),
      ddf = read(1, 2);
    // Compare the two diagonal gradients. The normalized 0.001 tie
    // tolerance becomes 0.255 when using byte channels.
    const across =
      4 * distance(f, d) +
      distance(uf, c) +
      distance(c, db) +
      distance(ff, df) +
      distance(df, dd);
    const along =
      4 * distance(c, df) +
      distance(u, f) +
      distance(f, dff) +
      distance(b, d) +
      distance(d, ddf);
    const high = higher(c, f);
    if (across >= along && (high || across >= along + 0.255)) {
      return c;
    }

    // For each candidate slope, test the distance to a unit-width line.
    // All decisions return a source pixel, never a blend.
    const uff = read(2, -1),
      ddb = read(-1, 2);
    if (f === d) {
      const holdX = c === uf && uf === uff && c !== ff && d !== uff;
      const holdY = c === db && db === ddb && c !== dd && f !== ddb;
      if (d === db && d !== b && uf !== db) {
        const flip = c !== df && (high || u === f);
        const covered = flip
          ? shallow >= slopeRadius - 0.5
          : shallow >= 1.5 - slopeRadius ||
            (c === uf && !holdX && diagonal >= 1 - diagonalRadius);
        return covered ? f : c;
      }
      if (uf === f && u !== f && uf !== db) {
        const flip = c !== df && (high || b === d);
        const covered = flip
          ? steep >= slopeRadius - 0.5
          : steep >= 1.5 - slopeRadius ||
            (c === db && !holdY && diagonal >= 1 - diagonalRadius);
        return covered ? f : c;
      }
      const flip =
        c === df && high
          ? c !== dd && c !== ff
          : high ||
            (c !== b && b === f && d === u) ||
            (df === f &&
              c !== df &&
              ((f === db && u === f) || (uf === d && b === d)));
      if (flip) {
        return diagonal >= diagonalRadius ? f : c;
      }
      if (
        (holdX && shallow < 1.5 - slopeRadius) ||
        (holdY && steep < 1.5 - slopeRadius)
      ) {
        return c;
      }
      return diagonal >= 1 - diagonalRadius ? f : c;
    }
    // Continue slopes from the next column or row.
    if (ff === df && df === d && df !== c && uff !== d) {
      const flip = f !== dff && (higher(f, ff) || uf === ff);
      return shallow >= (flip ? slopeRadius + 0.5 : 2.5 - slopeRadius) ? ff : c;
    }
    if (f === df && df === dd && c !== df && f !== ddb) {
      const flip = d !== ddf && (higher(d, dd) || db === dd);
      return steep >= (flip ? slopeRadius + 0.5 : 2.5 - slopeRadius) ? dd : c;
    }
    return c;
  }

  ns.cleanRotateSample = function (frame, x, y) {
    const col = Math.round(x),
      row = Math.round(y);
    const sx = x < col ? -1 : 1,
      sy = y < row ? -1 : 1;
    const rx = Math.abs(x - col),
      ry = Math.abs(y - row);
    let color = frame.getPixel(col, row) || 0;
    color = corner(frame, col, row, sx, sy, color, rx, ry);
    color = corner(frame, col, row, -sx, sy, color, -rx, ry);
    return corner(frame, col, row, sx, -sy, color, rx, -ry);
  };
})();
