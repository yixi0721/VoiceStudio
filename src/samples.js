// Transfer decoded samples once. Only the compact peak envelope returns to React.
self.onmessage = ({ data: { key, samples, duration } }) => {
  const count = Math.min(12000, Math.max(960, Math.round(duration * 60))),
    values = new Float32Array(count);
  let max = 1e-7;
  for (let i = 0; i < samples.length; i++) {
    const v = Math.abs(samples[i]),
      idx = Math.floor((i * count) / samples.length);
    if (v > values[idx]) values[idx] = v;
    if (v > max) max = v;
  }
  for (let i = 0; i < count; i++) values[i] /= max;
  self.postMessage(
    { key, bars: values, duration, peak: 20 * Math.log10(max) },
    [values.buffer],
  );
};
