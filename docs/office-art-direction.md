# Riseup Labs Studio — office art direction

Design review based on the supplied office reference and source inspection of `web/src/Office.jsx` and `web/src/main.jsx`. These are proposed acceptance criteria, not results of a rendered UI review.

## Direction

A bright, premium working studio: architectural daylight, warm oak, restrained charcoal metalwork, woven upholstery, believable greenery and human proportions. Borrow the reference's readable cutaway room, distinct work zones, open central floor and right-hand operations panel. Translate its pixel characters into natural-looking 3D humans; judge materials, lighting and scale against an architectural photograph. The office should feel inhabited and useful even when animation is paused.

## Implementation update · 15 December 2026

The notes below describe the original review. The current React office now receives occupancy, state and handoff information through TeamFloor. It shares station labels with the activity panel, can show the walking Connector in simulations and links private headcounts to active workers. The public simulation intentionally shows zero workers while paused. The reference still guides character polish, badge readability and physical-device testing. Private engineering and release handoffs require future runner integration.

## Original constraints and gaps

- The scene has six desks in two identical rows, six seated people, local procedural artwork, a fixed orthographic camera and selectable workstation outlines. Head turns and typing are the only human motion; there is no walking, handoff path, overhead status badge or office side panel.
- The public page supplies the canonical visible stations: **Strategy, Design, Engineering, Quality, Release, Feedback**. `Office.jsx` has different fallback names. Preserve the six lifecycle steps and use one naming source for scene, navigation and panel.
- `Office` currently receives only `active`, `stations` and `onSelect`; it receives no task state or activity events. Public sample descriptions and the 4.8-second desk tour are illustrative. Private project events exist separately below the room. Selection and tour progression cannot establish that an agent actually worked.
- Bodies and chairs are merged into static furniture geometry; heads and hands live in separate groups. Whole-person movement needs a coherent movable character group. Existing static shadow updates also need reconsideration for walking people.
- Retain lazy loading, capped pixel ratio, geometry/material reuse, hidden/offscreen suspension, reduced-motion handling and explicit cleanup. No visual recommendation requires network assets or another graphics framework.

## Layout recommendations

1. Make the office the primary destination: a compact brand/project bar above a broad room and a quieter activity panel. Move the large introductory copy above this workspace or shorten it so it does not take the room's usable width.
2. On wide screens, allocate roughly 74% to the office and 26% to the panel, with a 300–340 px readable panel. Stack the panel below the room when both cannot fit comfortably; recommend a breakpoint around 1100 px rather than shrinking all labels.
3. Arrange Strategy and Design at the rear left, Engineering and Quality at the rear/right, Release at the front right and Feedback beside a front-left client lounge. Leave a clear central collaboration table and a continuous aisle around it. This creates the reference's varied zones without changing the six-step lifecycle.
4. Keep two viewer-facing sides open, windows behind the work areas and tall storage/plants against walls. The camera must show each agent's head and upper body; desk monitors and foliage must not hide selected people or routes.
5. Reserve space above heads for labels, including at the rear wall. Fit the camera to people, badges and handoff paths as well as the room slab. Use a stable three-quarter view; any optional inspection view must have an obvious reset.
6. At 320 px, retain a room overview and readable agent controls below it. Allow selecting an agent to reveal an enlarged badge/detail view; do not reduce all six head labels to unreadable text or force horizontal page scrolling.

## Acceptance criteria

### Architecture and people

- Wood grain and furniture dimensions agree with human scale. People have grounded feet, plausible seated posture and consistent lighting. Screens remain subtle emissive surfaces; highlights retain detail and shadows anchor furniture and feet.
- Work zones differ through tools and arrangement, not six unrelated color themes. Use ember for selection, a restrained secondary accent for handoffs, and text/icons for status meaning. Avoid oversized heads, glossy plastic skin and excessive glowing outlines.
- At the default desktop view, every station and agent is identifiable. On selection, a crisp highlight identifies one owner and the activity panel shows that same owner without a camera jump.

### Motion and directional handoffs

- A running demonstration visibly includes independent working gestures and at least one complete walk along a clear aisle. Walking has alternating legs, arm swing, gradual turns and foot contact; people do not slide, teleport, intersect desks or carry their chairs with them.
- A handoff reads as **source → artifact → destination → receipt**: the source acknowledges, an arrow with a visible arrowhead identifies the destination, a small work item travels along the route, and the receiving agent acknowledges. Keep paths off faces and badges. Start with one emphasized transfer at a time.
- Show a short artifact label such as “Design specification” and a matching panel event naming sender and recipient. Preserve arrow direction when paused and in reduced motion. A revision returning from Quality to Engineering visibly reverses ownership rather than continuing a decorative clockwise loop.
- Separate scene motion controls from the existing desk tour: pausing motion stops walks and transfers; selecting a desk stops automatic touring but does not silently claim to stop real work. Manual selection remains usable during a transfer.

### Seven overhead status types

Interpretation for implementation: seven **status types**, with one current badge above each existing agent; this does not add a seventh lifecycle station. If seven simultaneous head badges are intended, an additional agent and its lifecycle mapping need definition.

| Proposed badge | Visible meaning |
| --- | --- |
| Idle | No current assignment |
| Thinking | Planning the assigned task |
| Working | Producing the assigned artifact |
| Handing off | Sending work to a named recipient |
| Reviewing | Checking received work |
| Blocked | Waiting on a dependency or decision |
| Done | Assignment completed with supporting evidence |

- Keep agent/role identity separate from status. Use camera-facing, screen-sized labels anchored just above the moving head; labels must follow the complete walk without drifting. Target at least 12 px status text on desktop and 14 px in the mobile detail view.
- Resolve overlaps by offsetting labels with short leader lines. Preserve selected and blocked labels first; do not clip them behind a wall or outside the scene. Repeat every current status in accessible DOM controls/panel text.
- Status uses an icon plus a word, not color alone. Use solid, high-contrast label surfaces. Only the current status appears overhead; the full seven-state legend belongs in the panel.
- The seven names are a proposed display vocabulary, not inferred backend states. Explicitly map supported events to them. Unknown, unavailable or stale data is identified as such; it must not default to Done or Working.

### Activity panel and input

- Order the panel as project/data mode, selected agent, current task/status, then recent handoffs/activity. A handoff row includes time, sender → recipient, artifact and result. Keep recent history bounded and independently scrollable with a visible “Latest activity” control when the user has scrolled away.
- Agent, desk, badge and panel selection share one state. Mouse, touch and keyboard users can reach the same detail; use visible focus and touch targets of at least 44 × 44 px. A touch scroll must not trigger selection.
- Public animations and generated event rows are persistently marked **Sample project / Simulation**. Private activity uses actual project events and shows loading, empty, unavailable and stale states. A disconnected Cindy route cannot appear as live agent execution.
- Announce meaningful selection/status changes politely to assistive technology; do not announce every animation frame or repeatedly steal focus as events arrive. Keep a usable text/list fallback if WebGL fails.

### Motion accessibility and resource use

- Reduced motion replaces walking and travelling work items with static source/destination emphasis and immediate state changes. Pause/resume is available independently of the operating-system preference. No essential meaning relies on animation.
- Reuse one renderer; selection and panel changes do not rebuild the room. Keep furniture merged and move only character assemblies and active handoff elements. Use lightweight projected DOM badges, bounded event history and restrained shadow work instead of heavy post-processing.
- Provisional performance target: sustained 30 fps on the intended modest device, with no continuous scene animation while hidden, offscreen or motion-paused. Degrade shadows and visual detail before losing status readability. This target requires later measurement; no performance claim was verified in this review.

## Later visual sign-off

Capture the full desktop room with all labels; an agent mid-walk; forward and return handoffs; a blocked agent with panel context; the 320 px layout; keyboard focus; reduced motion; and the WebGL fallback. Acceptance depends on readable ownership and believable scale in those views, not only on a polished empty-room screenshot. No browser, build or deployment was used for this document.
