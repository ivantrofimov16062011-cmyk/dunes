const T = await import('../src/worlds/taiga.js');
function stat(fn, label) {
  let big = 0, n = 0, mx = 0, at = null;
  for (let x = -2000; x < 2000; x += 10) for (let z = -2000; z < 2000; z += 40) {
    const a = fn(x, z), b = fn(x + 2, z), c = fn(x, z + 2);
    const g = Math.hypot(b - a, c - a) / 2; if (g > mx) { mx = g; at = [x, z]; } if (g > 1) big++; n++;
  }
  console.log(label, 'max', mx.toFixed(2), 'at', at, '>45°', (big / n * 100).toFixed(2) + '%');
}
stat(T.heightAt, 'final');
