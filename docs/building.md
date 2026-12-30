# The 3D building

The default roster has 29 people in seven departments. The building has seven storeys and 27 tour stops. Each stop can have several camera views.

| Storey | Stops in tour order |
| --- | --- |
| G · Welcome | Main gate, Forecourt, Grand hall, Reception lounge, Nexora Café, Security center, Experience gallery |
| 1 · Departments | Direction, Engineering, Assurance, Creative |
| 2 · Departments | Growth, Publishing, Knowledge, Workshop studio |
| 3 · Infrastructure | Server hall, Operations center, Power and cooling |
| 4 · Games and coffee | Gaming arena, VR and racing bay, Coffee lounge, Wellness studio |
| 5 · Executive | Executive reception, CEO office, Boardroom, Executive offices |
| R · Sky terrace | Sky terrace |

`buildingPlan(employees.map(person => person.department))` takes one name per employee in roster order. It returns the storeys, stops and seats. A larger roster can widen the wings or add department floors. **Active only** passes a set of employee IDs to the scene and leaves the other desks empty. The plan stays the same.

## Where to look

In `web/src/`, `FullOffice.jsx` runs the simulation and `BuildingControls.jsx` provides the picker, directory, tour controls and map. `DepartmentScene.jsx` hosts the Three.js renderer, handles input and reports camera state and label positions. In `department-scene/`, `textures.js` draws textures and `variation.js` exports `variation(id)` for repeatable details.

| File in `web/src/department-scene/building/` | Purpose |
| --- | --- |
| `program.js` | Plain data for storeys, rooms, seats, walls and routes. `placeAt` finds a stop and `routeBetween` connects stops. |
| `parts.js` | Registers the building modules and indexes room modules by type. |
| `world.js` | Builds the scene in steps with `construct` or all at once with `raise`. Chooses visible layers and updates the scene. |
| `kit.js`, `props.js` | Shared shapes, materials, layers, signs and furniture. |
| `far.js` | Combines distant storeys and simplifies the grounds. |
| `shell.js`, `lobbies.js` | Floors, walls, glass, entrance pavilion, atrium, speed gates and lobbies. |
| `grounds.js`, `landscape.js` | Main gate, forecourt, planting, parking, street and skyline. |
| `rooms/*.js` | One module per room type, including shared types such as `department`. |
| `director.js` | Camera framing, tour views, transitions and elevator journeys. |
| `walker.js` | Paths around obstacles and collision checks for each step. |
| `lifts.js` | Glass elevator cars, doors and trips. The visitor uses the left car. |
| `people.js`, `life.js` | Poses and movement for guests and staff, plus activity between rooms. |
| `agents.js` | Roster members and their desks. Only these people count toward the simulation totals. |
| `marks.js`, `light.js` | Selection outlines and handoffs, daylight and room lighting. |

## Camera and input

Send `cameraCommand={{ seq, action, value }}` to `DepartmentScene`. Increment `seq` for each command, even when repeating an action. Storey and view indices start at zero. Use `room.id` for a stop and the employee ID for a desk.

| Mode | Commands |
| --- | --- |
| `building` | `reset`, `walkStop` and `freeStop` return to the whole building. |
| `level` | `level(index)` opens a storey from above. G is 0. |
| `desk` | `desk(id)` frames a person's desk on its storey. |
| `tour` | `walkStart(id)` starts at the given stop or the main gate. `walkNext` and `walkPrev` change stops. `walkView(index)` selects a view within the stop. `walkPause` and `walkPlay` control automatic progress. Reduced motion starts the tour paused. |
| `walk` | `freeStart(id)` starts in a room. Omit the ID to continue from the tour, start on the open storey or start at the street. `elevator(index)` takes the visitor to another storey. |

`walkTo(id)` opens a stop in the tour and preserves free walk if already walking. `zoomIn`, `zoomOut`, `rotateLeft` and `rotateRight` adjust the current view. In free walk, use WASD to move, left and right arrows to turn, Shift to speed up and Escape to leave. Drag to look or tap the floor to walk. The touch joystick writes `{ x, y }` in the range −1 to 1, with positive y forward.

`onCameraChange` reports the selected stop and view in a tour. During a ride, `riding` gives the departure and destination indices. The map uses `position.x` to the right, `position.z` down and `heading` in degrees clockwise from the top.

Set `--headroom` on `.fo-scene` in pixels to reserve space above the building or open storey. At container widths up to 620 px, `building-controls.css` reserves 62 px for the horizontal picker. The director caps the reserved space at 40% of the scene height. On a phone held sideways, **Focus** puts all controls in one row and the picker back on the left, so the picture keeps most of the screen.

## Add a room or view

1. In `program.js`, add a unique type to `rooms` with a name, description (`text`), accent, carpet and wall finish. Add `[type, width]` to a wing in `ground` or `upper`. List rooms from the lobby outward. Divide 16 nominal units among the rooms in each wing.
2. Create `rooms/<type>.js` with a default export like the example below. Match the filename to the type so the preview can load it. Import the module in `parts.js` and add it to the `rooms` array.
3. For another view of an existing stop, add an entry to its `tour` array or the array returned by `tour(room)`. Keep the path clear from the door to the first view and between views. Give each view a caption of up to 45 characters.
4. Inspect the room in the lab. Run `checkTours()` on the full building and `node --test qa/building.test.mjs qa/walkthrough.test.mjs` from the repository root. The second file builds the real building in Node, follows the guided tour through every view on foot and by elevator, and fails when the camera jumps or meets something solid.

```js
export default {
  type: 'reading',
  mood: { ambient: 1.2, lamp: '#ffc27a', glow: 14 },
  tour: room => [
    { eye: [room.doorway, 1.8, -3.5], look: [0, 1.2, 1], text: 'Reading table' },
    { eye: [0, 1.8, -1], look: [0, 1, 2], text: 'A seat by the window' },
  ],
  build(room, kit, plan) {
    kit.part(null, 'bevel', '#925936', [0, .5, 2], [2, 1, .8], null, 'wood');
    kit.block(0, 2, 2, .8);
  },
};
```

`world.js` calls `build(room, kit, plan)` for rooms on each storey. The main gate, forecourt and grand hall get their geometry from the grounds and shell. Their room modules supply tour views. Optional `mood` settings override the daylight defaults in `light.js`.

### Coordinates and kit

One unit is about 87 cm. The x-axis runs right, y up and z toward the gate. A room's origin is the center of its floor. Both `eye` and `look` are local points. Eye height is 1.8.

- In a wing the corridor wall is at `z = -4.5` and the front glass at `z = 4.5`. Leave 1.4 units clear inside the 1.7-unit doorway at `x = room.doorway`.
- Side walls are at `x = ±room.width / 2`. For a corner room the outer side is glass. Use `room.width` and `room.height` to fit the available space.
- The shell supplies floors, walls, doors and ceilings. Use `kit.part(parent, shape, color, position, scale, rotation, material)` for furniture and `kit.block(x, z, width, depth)` for its footprint. A null parent means the room itself. `kit.rod(parent, color, from, to, radius, material)` joins two points.
- Use `kit.high` for tall pieces that hide a room from above, `kit.ceiling` for overhead pieces and `kit.fine` for small details. An open storey shows the base and fine layers. At eye level the current storey shows all four.
- `kit.decal(parent, { key, size, draw, at, scale, rotation, lit, transparent, rate })` draws a sign or screen. Give each drawing a unique key. The rate is redraws per second.
- `kit.person({ at, yaw, pose, seed, path, speed })` adds a guest. At zero yaw the person faces +z. A walking path contains `[x, z]` points.

Aim for at most 1,500 parts per room, including 600 fine parts, plus eight drawings and ten people. Limit animated screens to three per room at 512 × 256 and three redraws per second. Use the shared room light and emissive materials.

### Automatic doors

Create moving pieces under `kit.object(parent, position, yaw, true)`. Register a callback with `kit.animate((time, delta, context) => { ... })`. Time and delta are in seconds. `context.visitor` is the eye position in world coordinates, or null outside the eye-level modes. `context.walkers` contains world positions of people following paths on the ground floor and outside. Check the visitor's height as well as distance so someone upstairs cannot trigger a ground-floor door. See the turnstiles in `grounds.js`, pavilion doors in `shell.js` and speed gates in `lobbies.js`. Elevator doors follow the car in `lifts.js`.

### Distant storeys

`world.js` hides storeys above an open floor after they rise out of view. From the street and atrium, other storeys remain visible. `far.js` batches distant storeys that are resting in place. It skips the fine layer, simplifies small rounded parts and draws matching shapes and materials as instances. It packs fixed signs into a shared texture and follows moving parts as they animate. The grounds use a separate batch. Changing **Active only** refreshes the batches.

## Development previews

The two pages in `web/lab/` are development tools. Open `/lab/` for the whole building or use these queries.

| URL | View |
| --- | --- |
| `/lab/?room=cafe&shot=0` | First view of the café. A room ID or type selects the first match. |
| `/lab/?room=cafe&view=plan` | Room from above. |
| `/lab/?room=cafe&view=front` | Room through the glass. |
| `/lab/?room=cafe&eye=0,1.8,-3&look=0,1.2,3` | Custom camera and target in local coordinates. Omit `room` for world coordinates. |
| `/lab/?view=level&level=3` | Open storey 3. |
| `/lab/?view=site` or `/lab/?view=building` | Street or whole building. |

Add `all` to load all room modules with a room selected, `fov` for the field of view in degrees, `t` for a fixed time in seconds or `note` for statistics. The console exposes `lab.plan`, `lab.world`, `lab.rooms`, `labReady` and `labErrors`.

Run `checkTours()` in the console on **`/lab/` with all rooms loaded**. It checks for missing views, eye heights outside 1.8 ± 0.3, missing or long captions, nearby stationary people, blocked positions and blocked straight paths. An empty array means the checks passed.

### React scene

`/lab/scene.html` mounts `DepartmentScene` alone. Try these console helpers one command at a time.

| Helper | Result |
| --- | --- |
| `go('level', 3)`, `go('walkTo', 'cafe')`, `go('walkView', 1)` | Send camera commands. |
| `set({ paused: true, only: new Set(['connector-agent']) })` | Change scene props. Use `only: null` to restore everyone. |
| `state`, `layout`, `events`, `fallback` | Inspect the camera, visible labels, selections and fallback state. |
| `joystick.y = 1`, then `joystick.y = 0` | Walk forward in free walk, then stop. |
| `await track(4000, 250)` | Sample the camera every 250 ms for four seconds. |
| `await measure(2500)` | Measure frame rate and the five longest frame intervals. |
| `snap(640)` | Return a JPEG data URL. |
| `JSON.parse(await visit(['cafe', 'ceo'], 640))` | Capture every view and caption for those stops. Enable reduced motion first so each jump finishes immediately. |
