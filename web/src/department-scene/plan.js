const pitchX = 1.98;
const pitchZ = 2.45;
const gap = .82;

const finishes = new Map([
  ['direction', ['#c88a55', '#92624e']],
  ['engineering', ['#73a5ab', '#527880']],
  ['assurance', ['#af94c5', '#746b88']],
  ['comms', ['#dc998e', '#9c6963']],
  ['creative', ['#d990a6', '#9e6a7e']],
  ['growth', ['#8bc1b2', '#5d8b83']],
  ['publishing', ['#d4ae62', '#927846']],
  ['knowledge', ['#a9b797', '#677e60']],
]);
const otherFinishes = [['#8bc1b2', '#5d8b83'], ['#d4ae62', '#927846'], ['#b193b4', '#84668c']];

export function officePlan(departments, landscape = false) {
  const groups = new Map();
  departments.forEach((department, index) => {
    if (!groups.has(department)) groups.set(department, []);
    groups.get(department).push(index);
  });

  const rooms = [...groups].map(([name, indices], index) => {
    const columns = Math.ceil(Math.sqrt(indices.length * 1.51));
    const rows = Math.ceil(indices.length / columns);
    const [accent, carpet] = finishes.get(name.toLowerCase()) ?? otherFinishes[index % otherFinishes.length];
    return { name, indices, columns, width: columns * pitchX + .54, depth: rows * pitchZ + 1.08, accent, carpet };
  });

  // Try progressively wider corridors and keep compact rows of whole rooms.
  // A department's workspace never splits across another department or a corridor.
  let best;
  const minimum = Math.max(5, ...rooms.map(room => room.width));
  const maximum = rooms.reduce((sum, room) => sum + room.width + gap, 0);
  for (let capacity = minimum; capacity <= Math.max(minimum, maximum) + 1; capacity += 1) {
    const bands = [{ rooms: [], width: 0, depth: 0 }];
    for (const room of rooms) {
      let band = bands.at(-1);
      if (band.rooms.length && band.width + gap + room.width > capacity) {
        band = { rooms: [], width: 0, depth: 0 };
        bands.push(band);
      }
      band.width += (band.rooms.length ? gap : 0) + room.width;
      band.depth = Math.max(band.depth, room.depth);
      band.rooms.push(room);
    }
    const width = Math.max(5, ...bands.map(band => band.width));
    const depth = Math.max(4, bands.reduce((sum, band) => sum + band.depth, gap * (bands.length - 1)));
    const aspect = (width + 2.05) / (depth + 2.35);
    const preferred = landscape ? 2.02 : 1.08;
    const score = width * depth * (1 + 2.1 * Math.abs(Math.log(aspect / preferred)));
    if (!best || score < best.score) best = { bands, width, depth, score };
  }

  const seats = [];
  let z = -best.depth / 2;
  for (const band of best.bands) {
    let x = -band.width / 2;
    for (const room of band.rooms) {
      Object.assign(room, { x: x + room.width / 2, z: z + band.depth / 2, rearClearance: (band.depth - room.depth) / 2 });
      room.indices.forEach((index, position) => {
        const column = position % room.columns;
        const row = Math.floor(position / room.columns);
        const across = Math.min(room.columns, room.indices.length - row * room.columns);
        seats[index] = {
          x: room.x + (column - (across - 1) / 2) * pitchX,
          z: room.z - room.depth / 2 + 1.03 + row * pitchZ,
          accent: room.accent,
        };
      });
      x += room.width + gap;
    }
    z += band.depth + gap;
  }

  return { rooms, seats, width: best.width + 2.05, depth: best.depth + 2.35 };
}

export function variation(id) {
  let hash = 2166136261;
  for (const letter of id) hash = Math.imul(hash ^ letter.codePointAt(0), 16777619);
  return hash >>> 0;
}
