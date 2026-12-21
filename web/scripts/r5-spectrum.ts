// Radix-2 Hann-windowed power spectrum.
export function spectrum(x: Float32Array, start: number, n = 2048) {
  const re = new Float64Array(n), im = new Float64Array(n);
  for (let i = 0, j = 0; i < n; i++) {
    re[j] = (x[start + i] || 0) * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n));
    let b = n >> 1;
    while (j & b) { j ^= b; b >>= 1; }
    j ^= b;
  }
  for (let len = 2; len <= n; len *= 2) {
    for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(2 * Math.PI * k / len), s = -Math.sin(2 * Math.PI * k / len);
      for (let i = k; i < n; i += len) {
        const j = i + len / 2, a = c * re[j] - s * im[j], b = s * re[j] + c * im[j];
        re[j] = re[i] - a; im[j] = im[i] - b;
        re[i] += a; im[i] += b;
      }
    }
  }
  for (let i = 0; i < n / 2; i++) re[i] = re[i] ** 2 + im[i] ** 2;
  return re.subarray(0, n / 2);
}
