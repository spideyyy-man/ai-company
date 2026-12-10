# Standalone office rebuild

The numbered entries correspond to the original 50 environment findings. Features described here are implemented in the standalone desktop project. Automated acceptance covers one small company. Appearance, readability at distance, and how quickly a new visitor learns the layout require human evaluation.

| # | Original problem | Change or remaining gap |
|---|---|---|
| 1 | Arrival | Enter at eye height in reception beside the director's counter. |
| 2 | Circulation | A continuous central corridor connects departments on both sides. |
| 3 | Thresholds | Framed door openings are aligned with walkable passages. |
| 4 | Enclosure | The shell uses partitions, glazing, and end walls. Reception and review share the corridor. |
| 5 | Ceiling | The hall has repeated beams and luminaires. Studios have their own ceiling and pendants. |
| 6 | Outside context | End windows show a generated skyline. It is a flat distant view. |
| 7 | Adjacencies | Teams share a route between director and review. Department order follows the roster. Custom adjacency editing remains open. |
| 8 | Shared places | Reception, director's desk, and delivery counter have distinct locations. |
| 9 | Pagination | Every department exists simultaneously on one floor. |
| 10 | Growth | Desk count, room width and corridor length respond to the saved roster. |
| 11 | Opening composition | Eye-level arrival faces overhead directions and the studio entrances. |
| 12 | Viewport | The office expands to a full-window scene. |
| 13 | Human viewpoint | Walking eye height is 1.62 scene units. |
| 14 | Orbit-only movement | Keyboard walking, drag look, arrow-key turning and guided travel. |
| 15 | Room transitions | Guided travel follows the corridor and doorways in the mounted scene. |
| 16 | Worker visibility | Opposing desk rows give a side view of seated employees. |
| 17 | Collision | Visitor bounds allow corridor, doorway and aisles. Movable people and small furnishings have no dynamic physics. |
| 18 | Wayfinding | Fixed door signs, corridor blade signs, overhead sign and accessible destination list. |
| 19 | Return view | Return to the saved position and heading after a guided room visit. |
| 20 | Employee selection | A physical employee opens an in-world card. Profile editing is a second action. |
| 21 | Focal point | The director and review counters replace the astrolabe as interactive destinations. |
| 22 | Art direction | Wood, teal carpet, stoneware, warm metal, and glass recur throughout. |
| 23 | Silhouettes | Seating, equipment, planters and characters use distinct shapes. Bespoke character art remains open. |
| 24 | Construction | Mullions, chair casters, pendants, door jambs, work surfaces and timber slats provide detail. |
| 25 | Materials | Calibrated surface differences for metal, glazing, wood, carpet and paper. PBR scans and normal maps remain open. |
| 26 | Texture scale | Procedurally tiled stone and woven flooring. |
| 27 | Shadows | Shadow-casting and receiving surfaces are enabled. No baked indirect lighting. |
| 28 | Fixtures | Corridor and studio light sources sit beneath visible luminaires. |
| 29 | Department mood | Team-specific walls, equipment, art and warm or cool local lighting. |
| 30 | Sound | Optional positional office hum with listener movement and mute. A layered soundscape remains open. |
| 31 | Human outline | Articulated stylised seated figures and walking figures. Film-quality anatomy and rigs remain open. |
| 32 | Lower body | Thighs, shins, shoes, seat and casters. |
| 33 | Variation | Stable employee IDs select complexion, hair, clothing and animation phase at desks. Walking uniforms have less variation. |
| 34 | Roles | Role, employee name and assignment appear on the monitor and employee card. |
| 35 | Input | Forearms, hands, keyboard and mouse at the work surface. No finger-level animation. |
| 36 | Motion | Individual timing, head movement and typing tied to recorded generation. |
| 37 | Idle | Subtle independent head movement and reduced-motion support. |
| 38 | Attention | Seated posture faces the monitor. Eye targeting and partner gaze remain open. |
| 39 | Locomotion | A pending delivery visualises its owner walking to review. This is an illustration of the stored delivery state. |
| 40 | Collaboration | Shared assignments show owners and contributors. Synchronized conversation and pair-work animation remain open. |
| 41 | UI studio | Design bench and project brief use stored task data. No design-file rendering yet. |
| 42 | UX studio | A research station shows the assigned research brief. No interview or research-evidence importer yet. |
| 43 | Backend studio | Systems racks show stored work state. No service-health integration yet. |
| 44 | QA studio | The quality console reports real review counts and titles. No test-result integration yet. |
| 45 | Custom teams | Custom rooms display their own name, roster and work without a fabricated design role. |
| 46 | Work state | Room boards, monitors and the review counter use the same company board. |
| 47 | Monitor output | Name, role, task, current activity and available delivery excerpt. |
| 48 | Director | Physical counter opens the real work desk. Instructions can prepare an editable project brief using team matches and free capacity. General AI planning and autonomous multi-department execution remain open. |
| 49 | Review | Delivered versions and their contents appear at the counter with the existing review controls. |
| 50 | Memory | Delivery versions and work history remain available at review after restart. |

The visual workflow uses the existing permissions, database and work actions. A pending review means a delivery is awaiting a human decision. It does not establish that a department ran tests, designed a screen, or conducted research.

