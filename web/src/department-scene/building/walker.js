// Walking on one storey: collisions and paths over flat footprints, [x0, x1, z0, z1].
// No three.js here, so the tests can run it in Node.
export const girth = .36;                   // radius of the visitor

export const footprints = blocks => blocks.map(([x, z, width, depth]) => [x - width / 2, x + width / 2, z - depth / 2, z + depth / 2]);

const limit = (value, low, high) => value < low ? low : value > high ? high : value;
const gap = (x, z, box) => Math.hypot(x - limit(x, box[0], box[1]), z - limit(z, box[2], box[3]));

// Push a visitor out of everything they touch.
function settle(x, z, boxes) {
  for (let pass = 0; pass < 4; pass++) {
    let touched = false;
    for (const box of boxes) {
      const nearX = limit(x, box[0], box[1]), nearZ = limit(z, box[2], box[3]);
      const dx = x - nearX, dz = z - nearZ, distance = Math.hypot(dx, dz);
      if (distance >= girth) continue;
      touched = true;
      if (distance > 1e-6) {
        x = nearX + dx / distance * girth;
        z = nearZ + dz / distance * girth;
      } else {
        // The centre is inside the footprint: leave through the nearest side.
        const sides = [x - box[0], box[1] - x, z - box[2], box[3] - z], least = Math.min(...sides);
        if (least === sides[0]) x = box[0] - girth;
        else if (least === sides[1]) x = box[1] + girth;
        else if (least === sides[2]) z = box[2] - girth;
        else z = box[3] + girth;
      }
    }
    if (!touched) break;
  }
  return [x, z];
}

// Everything solid on a storey, ready for walking. bounds: the area a visitor can reach.
export function survey(boxes, bounds, cell = .25) {
  const [left, right, back, front] = bounds;
  const columns = Math.ceil((right - left) / cell), rows = Math.ceil((front - back) / cell);
  let room = null;                          // distance from each cell to the nearest obstacle, up to one unit

  function measure() {
    room = new Float32Array(columns * rows).fill(1);
    for (const box of boxes) {
      const x0 = Math.max(0, Math.floor((box[0] - 1 - left) / cell)), x1 = Math.min(columns - 1, Math.ceil((box[1] + 1 - left) / cell));
      const z0 = Math.max(0, Math.floor((box[2] - 1 - back) / cell)), z1 = Math.min(rows - 1, Math.ceil((box[3] + 1 - back) / cell));
      for (let row = z0; row <= z1; row++) for (let column = x0; column <= x1; column++) {
        const at = row * columns + column;
        room[at] = Math.min(room[at], gap(left + (column + .5) * cell, back + (row + .5) * cell, box));
      }
    }
  }

  // Is the straight line free for a visitor?
  function clear([x0, z0], [x1, z1], margin = girth - .03) {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, z1 - z0) / .12));
    const low = [Math.min(x0, x1) - margin, Math.min(z0, z1) - margin], high = [Math.max(x0, x1) + margin, Math.max(z0, z1) + margin];
    const near = boxes.filter(box => box[1] > low[0] && box[0] < high[0] && box[3] > low[1] && box[2] < high[1]);
    for (let i = 0; i <= steps; i++) {
      const x = x0 + (x1 - x0) * i / steps, z = z0 + (z1 - z0) * i / steps;
      for (const box of near) if (gap(x, z, box) < margin) return false;
    }
    return true;
  }

  const cellAt = ([x, z]) => [limit(Math.floor((x - left) / cell), 0, columns - 1), limit(Math.floor((z - back) / cell), 0, rows - 1)];
  const centre = at => [left + (at % columns + .5) * cell, back + (Math.floor(at / columns) + .5) * cell];

  // The closest cell where a visitor fits.
  function freeCell(point) {
    const [column, row] = cellAt(point);
    let best = -1, closest = Infinity;
    for (let reach = 0; reach <= 10 && best < 0; reach++) {
      for (let dz = -reach; dz <= reach; dz++) for (let dx = -reach; dx <= reach; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dz)) !== reach) continue;
        const x = column + dx, z = row + dz;
        if (x < 0 || z < 0 || x >= columns || z >= rows || room[z * columns + x] < girth) continue;
        const distance = dx * dx + dz * dz;
        if (distance < closest) { closest = distance; best = z * columns + x; }
      }
    }
    return best;
  }

  // Shortest comfortable way between two points: a list of [x, z], or null when there is none.
  function path(from, to) {
    if (clear(from, to)) return [from, to];
    if (!room) measure();
    const start = freeCell(from), end = freeCell(to);
    if (start < 0 || end < 0) return null;
    const cost = new Float32Array(columns * rows).fill(Infinity), previous = new Int32Array(columns * rows).fill(-1);
    const [goalX, goalZ] = [end % columns, Math.floor(end / columns)];
    const guess = at => Math.hypot(at % columns - goalX, Math.floor(at / columns) - goalZ);
    const heap = [[guess(start), start]];
    const push = item => {
      let i = heap.push(item) - 1;
      while (i) {
        const parent = i - 1 >> 1;
        if (heap[parent][0] <= item[0]) break;
        heap[i] = heap[parent];
        i = parent;
      }
      heap[i] = item;
    };
    const pop = () => {
      const top = heap[0], last = heap.pop();
      if (heap.length) {
        let i = 0;
        for (;;) {
          let child = i * 2 + 1;
          if (child >= heap.length) break;
          if (child + 1 < heap.length && heap[child + 1][0] < heap[child][0]) child++;
          if (heap[child][0] >= last[0]) break;
          heap[i] = heap[child];
          i = child;
        }
        heap[i] = last;
      }
      return top;
    };
    cost[start] = 0;
    while (heap.length) {
      const [score, at] = pop();
      if (at === end) break;
      if (score > cost[at] + guess(at) + 1e-3) continue;
      const column = at % columns, row = Math.floor(at / columns);
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        const x = column + dx, z = row + dz;
        if (!dx && !dz || x < 0 || z < 0 || x >= columns || z >= rows) continue;
        const next = z * columns + x;
        if (room[next] < girth || dx && dz && (room[row * columns + x] < girth || room[z * columns + column] < girth)) continue;
        // Keep a comfortable distance from walls and furniture where there is space.
        const total = cost[at] + Math.hypot(dx, dz) * (1 + (1 - room[next]) * 1.6);
        if (total >= cost[next]) continue;
        cost[next] = total;
        previous[next] = at;
        push([total + guess(next), next]);
      }
    }
    if (end !== start && previous[end] < 0) return null;
    const cells = [];
    for (let at = end; at >= 0; at = previous[at]) cells.unshift(centre(at));
    // Stop beside an obstacle when the goal itself is inside it.
    const points = [from, ...cells, ...clear(to, to) ? [to] : []];
    // Pull the path straight: keep only the turns it needs.
    const result = [from];
    for (let i = 0; i < points.length - 1;) {
      let next = i + 1;
      for (let j = points.length - 1; j > i + 1; j--) {
        if (clear(points[i], points[j], .5) || j < i + 12 && clear(points[i], points[j])) { next = j; break; }
      }
      result.push(points[next]);
      i = next;
    }
    return result;
  }

  // The closest point a visitor can reach before the edge of the storey.
  const within = (x, z) => [limit(x, left + girth, right - girth), limit(z, back + girth, front - girth)];

  return {
    boxes, bounds, clear, path, within,
    // One step of free walking. Fast steps are split, so nobody passes through a thin wall.
    stride(x, z, dx, dz) {
      const steps = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .15));
      for (let i = 0; i < steps; i++) [x, z] = settle(x + dx / steps, z + dz / steps, boxes);
      return within(x, z);
    },
  };
}
