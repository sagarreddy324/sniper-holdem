export function planDrama(from) {
  const d = {};
  let t = 0.4;
  for (let i = from; i < 5; i++) {
    if (i < 3) {
      d[i] = t + i * 0.15;
      if (i === 2) t += 1.5;
    } else if (i === 3) {
      d[i] = t;
      t += 1.9;
    } else d[i] = Math.max(t, 1.6);
  }
  return { d, len: Math.round((d[4] + 2.2) * 1000) };
}
