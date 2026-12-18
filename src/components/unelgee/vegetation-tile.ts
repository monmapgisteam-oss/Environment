type Cover = "sprout" | "trees" | "flower";
const tiles = new Map<Cover, string>();

/** Reusable, transparent map textures. No individual plant locations are inferred. */
export function vegetationTile(kind: Cover) {
  if (tiles.has(kind)) return tiles.get(kind);
  if (typeof document === "undefined") return;
  const size = 192;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  let seed = 713;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  // Wrap the marks that touch an edge for seamless repetition across the polygon.
  const dot = (x: number, y: number, r: number, paint: string) => {
    const u = (x + size) % size;
    const v = (y + size) % size;
    ctx.fillStyle = paint;
    ctx.beginPath();
    for (let a = u + r > size ? u - size : u; a < size + r; a += size) {
      for (let b = v + r > size ? v - size : v; b < size + r; b += size) {
        ctx.moveTo(a + r, b);
        ctx.arc(a, b, r, 0, 2 * Math.PI);
      }
    }
    ctx.fill();
  };

  if (kind === "sprout") {
    const pixels = ctx.createImageData(size, size);
    for (let i = 0; i < size * size; i++) {
      const stripe = Math.floor(((i % size) + Math.floor(i / size)) / 24) % 2;
      const light = 55 * (random() - .5) + 13 * stripe;
      pixels.data[i * 4] = 122 + light;
      pixels.data[i * 4 + 1] = 176 + light;
      pixels.data[i * 4 + 2] = 55 + light;
      pixels.data[i * 4 + 3] = 141;
    }
    ctx.putImageData(pixels, 0, 0);
  } else if (kind === "trees") {
    // Irregular sunlit crowns with a soft shadow on the southeast edge.
    const shades = ["#184c28", "#27612a", "#36722b", "#4c8c30", "#70a539", "#92bd44", "#bddb64"];
    ctx.globalAlpha = .9;
    for (let i = 0; i < 75; i++) {
      const x = random() * size, y = random() * size;
      const r = 6 + random() * 10;
      dot(x + 3, y + 4, r * 1.17, "#102e2066");
      dot(x + 2, y + 2, r, "#123f27b0");
      dot(x, y, r * .91, "#386e2dcd");
      const light = random() * 1.7;
      for (let j = 0; j < 70; j++) {
        const a = random() * 2 * Math.PI, d = Math.sqrt(random());
        const dx = d * Math.cos(a), dy = d * Math.sin(a);
        const shade = Math.floor(3 + light + random() * 2 - 2 * d - 1.7 * (dx + dy));
        dot(x + dx * r, y + dy * r, r * (.08 + random() * .16), shades[Math.max(0, Math.min(6, shade))]);
      }
    }
  } else {
    const blooms = ["#f45178", "#ff93b3", "#ffbf3b", "#fff6dc"];
    for (let i = 0; i < 32; i++) {
      const x = random() * size, y = random() * size;
      dot(x, y, 7, "#244920a6");
      for (let j = 0; j < 9; j++) {
        dot(x + random() * 11 - 5, y + random() * 11 - 5, 1.6 + random(), blooms[j < 6 ? i % 3 : 3]);
      }
    }
  }
  const url = canvas.toDataURL();
  tiles.set(kind, url);
  return url;
}
