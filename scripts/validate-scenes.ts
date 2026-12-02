import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { requireCurrentAnchorReviews, summarizeAnchorReviews } from "./model-anchor-reviews.mjs";
import {
  assertValidSceneGraph,
  assertSceneAssetIntegrity,
  resolveSceneAssets,
  type Label,
  type Portal,
  type Scene,
  type SceneAnchorAudit,
  type SceneDetailZone,
} from "../app/domain/index";

interface SceneManifest {
  schemaVersion: number;
  rootSceneId: string;
  scenes: Array<{ id: string; title: string; parentId: string | null }>;
}

type VisualRegionKind = "whole" | "object" | "part" | "diagram";

interface VisualRegion {
  id: string;
  description: string;
  kind: VisualRegionKind;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface AuditedLabel extends Label {
  sourceVisualRegion: string;
}

interface AuditedPortal extends Portal {
  sourceVisualRegion: string;
}

interface AuditedScene extends Scene {
  anchorAudit: SceneAnchorAudit;
  visualRegions: VisualRegion[];
  detailZones?: SceneDetailZone[];
  labels: AuditedLabel[];
  portals: AuditedPortal[];
}

interface SemanticManifest {
  entryCount: number;
  shards: Array<{ path: string }>;
}

interface SemanticNode {
  id: string;
  word: string;
}

const projectRoot = resolve(import.meta.dirname, "..");
const dataRoot = resolve(projectRoot, "public/data/scenes");
const publicRoot = resolve(projectRoot, "public");
const MIN_MATURE_SCENES = 37;
const MIN_ROOT_BRANCHES = 4;
const MIN_MATURE_ROOT_BRANCHES = 4;
const MIN_SCENES_PER_MATURE_ROOT_BRANCH = 4;
const MIN_DEEP_PATHS = 6;
const MIN_DEEP_PATH_SCENES = 5;
const DENSITY_LEVELS = [0, 1, 2, 3, 4] as const;
const PREMIUM_DENSITY_MINIMUMS: Readonly<Record<string, number>> = {
  "world-map": 32,
  apartment: 32,
  kitchen: 32,
  "coffee-machine": 32,
  "water-tank": 32,
  "pond-edge": 32,
  // One terminal external-anatomy portrait visibly supports 34 features.
  // The lower floor allows evidence-led revisions without adding internal anatomy.
  frog: 28,
  // The upgraded terminal polymer exhibit resolves distinct macro,
  // morphological and molecular structures. Its evidence floor stays at 50
  // while the explicit ceiling below blocks invisible properties and
  // near-synonyms from inflating the scene.
  polymer: 50,
  bedroom: 32,
  bathroom: 36,
  "wardrobe-interior": 32,
  "cotton-shirt": 32,
  "city-street": 32,
  "transit-hub": 32,
  // The aerial view resolves 70 distinct points across the campuses and paths.
  // Interior rooms and parts hidden at this scale stay in the scene index.
  "urban-services": 70,
  // Five departments plus the atrium have photographed objects and signs.
  // Clinical conditions and the names of medicines stay in the hospital index.
  hospital: 124,
  // The dedicated radiology photograph resolves CT, MRI, X-ray, mammography,
  // ultrasound and preparation fixtures without adding patient or dose claims.
  "radiology-suite": 64,
  "ultrasound-exam-room": 75,
  "hospital-reception": 80,
  "outpatient-registration": 45,
  "lab-patient-services": 55,
  "lab-report-kiosk": 40,
  "optometry-exam-room": 45,
  "dental-operatory": 40,
  "dental-instrument-tray": 28,
  "hemodialysis-unit": 80,
  // Acute-care scenes retain only visible triage, resuscitation, examination,
  // theatre, scrub, sterile-store and recovery fixtures.
  "emergency-department": 90,
  "emergency-triage-reception": 291,
  "emergency-assessment-bay": 145,
  "operating-theatre": 90,
  "post-anesthesia-care-unit": 120,
  "intensive-care-unit": 140,
  "bedside-monitor-station": 140,
  "infusion-pump-rack": 140,
  // The lab photograph shows instruments, glassware, storage and work surfaces.
  "pathology-lab": 110,
  "microscope-workstation": 145,
  "histology-sectioning-workstation": 108,
  // The pharmacy and counting bench label visible objects. Generic medicine
  // names remain searchable in the pharmacy index.
  "hospital-pharmacy": 86,
  "tablet-counting-bench": 57,
  "automated-dispensing-cabinet": 145,
  // The terminal raster resolves passenger processing, security, gate, baggage
  // claim and airside structures with a bounded, independently pointable set.
  airport: 100,
  "airport-apron": 65,
  "airport-baggage-cart": 75,
  // The standalone baggage-claim photograph resolves carousel, luggage,
  // arrivals, customs and service fixtures without inferring flight states.
  "baggage-claim": 64,
  "baggage-service-desk": 106,
  "suitcase-packing-table": 90,
  // This photograph resolves 60 distinct labels. All 153 terms remain searchable.
  "check-in-counter": 60,
  "airport-flight-information": 55,
  // The photo resolves 71 objects and parts. The other 84 terms are searchable.
  "baggage-drop-station": 71,
  "airport-conveyor-drive-unit": 145,
  // The checkpoint and close-up index equipment functions that the photo cannot establish.
  "security-checkpoint": 75,
  "carry-on-baggage-scanner": 61,
  "boarding-gate": 80,
  "passenger-boarding-bridge": 110,
  // Distant or hidden cabin fittings are searchable from the scene index.
  "aircraft-cabin": 83,
  "passenger-seat-row": 100,
  "inflight-meal-tray": 81,
  "aircraft-galley-equipment": 145,
  "aircraft-lavatory": 120,
  // All five areas share one atrium photograph. Finer equipment stays searchable.
  "office-building": 87,
  "office-elevator-car": 120,
  "office-break-room": 138,
  "office-refrigerator-interior": 100,
  "office-coffee-station": 100,
  "office-tea-station": 116,
  "open-plan-workstation": 111,
  "desktop-workstation-equipment": 91,
  "conference-room": 87,
  "video-conferencing-console": 68,
  // The standalone service-core photograph resolves electrical, HVAC, fire,
  // janitorial and loading hardware as a bounded facilities vocabulary.
  "service-core": 80,
  "office-network-rack": 145,
  // The hotel exterior and connected lobby/rooms photographs keep facade,
  // arrival, guest-room, bathroom and housekeeping parts independently visible.
  "hotel-exterior": 64,
  "hotel-lobby-rooms": 90,
  "hotel-guest-room": 40,
  "hotel-guest-bathroom": 45,
  // The connected supermarket backroom keeps receiving, material-handling,
  // pallet-rack, refrigeration, packing and sanitation hardware visible.
  "supermarket-backroom": 120,
  "supermarket-checkout-station": 120,
  "refrigerated-display-case": 130,
  "supermarket-produce-department": 140,
  "produce-weighing-station": 140,
  // The connected walk-in cooler resolves dairy, produce, mobile storage,
  // refrigeration, doorway and insulated-room parts without temperature claims.
  "supermarket-walk-in-cooler": 120,
  "city-cafe": 36,
  "cafe-pastry-case": 48,
  "electric-bus": 32,
  "railway-platform": 32,
  "train-carriage": 32,
  "rail-bogie": 32,
  battery: 32,
  // The terminal prismatic-cell study resolves 32 independently pointable
  // enclosure, terminal, winding and unfolded-layer structures. Its ceiling
  // blocks invisible electrochemistry and performance terms from returning.
  "lithium-ion-cell": 28,
  "science-museum": 32,
  "dinosaur-hall": 36,
  "human-body": 32,
  heart: 32,
  "blood-cell": 28,
  "community-garden": 40,
  "greenhouse-interior": 40,
  "tomato-plant": 40,
  "potting-workbench": 40,
  "city-park": 32,
  "oak-tree": 32,
  leaf: 32,
  "plant-cell": 32,
  // The terminal oxygen scene now exposes a richer anatomical exchange path;
  // the lower floor leaves room for future evidence-led revisions without
  // allowing the image to regress to a token handful.
  "oxygen-molecule": 50,
  // The reviewed alpha2-beta2 render now exposes distinct heme, ribbon and
  // coordination structures; the lower floor keeps future revisions evidence-led.
  hemoglobin: 44,
  // The reviewed school-campus photograph supports distinct classroom,
  // library, arts, music, gym, infirmary, locker, utility and grounds parts.
  "school-campus": 64,
  "primary-classroom": 145,
  "school-gymnasium-equipment": 145,
  "school-art-studio": 145,
  "school-music-room": 145,
  "school-infirmary": 145,
  "school-science-preparation-room": 145,
  "school-corridor": 145,
  "school-science-laboratory": 145,
  "school-dining-hall": 145,
  "school-catering-kitchen": 145,
  // The terminal locker crop supports 75 individually placed hardware,
  // compartment, school-bag and bench anchors across five focused zones.
  "school-locker-bank": 70,
  // This terminal specialist image supports 28 distinct structures. Requiring
  // 32 produced synonym pairs at identical pixels, which is worse than an
  // explicit evidence-based exception.
  "chloroplast-interior": 32,
};
const PREMIUM_DENSITY_MAXIMUMS: Readonly<Record<string, number>> = {
  // The final bright park raster resolves separate bridge, pond, playground,
  // fountain, gazebo, oak, bench, daisy and picnic parts without activity or
  // wildlife inference; the ceiling blocks ornamental padding.
  // The final park raster also resolves bridge arches, pond waterlines, plant
  // veins, bark grooves, root forks and small fixture parts for 114 anchors.
  "city-park": 114,
  "city-street": 145,
  // The remaining 24 home terms are searchable without a pin on the cutaway.
  apartment: 149,
  "urban-services": 70,
  // The latest professional-depth passes add reviewed equipment, medicine,
  // airside, imaging, dispensing and conference-room bands to each facility.
  hospital: 124,
  // The remaining 13 radiology terms have no separate visible feature in this image.
  "radiology-suite": 74,
  // The equipment, furniture and supplies in the seven photographed areas
  // have 107 distinct points. Scan modes and unmarked settings belong in the index.
  "ultrasound-exam-room": 107,
  // Counter equipment, office supplies and the visible dialysis doorway.
  "hospital-reception": 112,
  // The remaining clinical and concealed equipment terms belong in the index.
  "hemodialysis-unit": 106,
  "emergency-department": 108,
  "emergency-triage-reception": 291,
  // Keep the assessment scene bounded to its seven visually reviewed object groups.
  "emergency-assessment-bay": 148,
  "operating-theatre": 109,
  "post-anesthesia-care-unit": 134,
  "intensive-care-unit": 159,
  "bedside-monitor-station": 150,
  "infusion-pump-rack": 150,
  "pathology-lab": 110,
  "microscope-workstation": 155,
  "histology-sectioning-workstation": 120,
  "hospital-pharmacy": 86,
  "tablet-counting-bench": 57,
  "automated-dispensing-cabinet": 150,
  // The terminal photo resolves 105 points, including the kiosk screens and luggage shells.
  // Concealed mechanisms and unreadable documents belong in the scene index.
  airport: 105,
  // Exterior equipment and the luggage on the trailer have separate close-ups.
  "airport-apron": 89,
  "airport-baggage-cart": 102,
  // Hidden conveyor mechanisms and unidentifiable small parts stay in the index.
  "baggage-claim": 84,
  "baggage-service-desk": 106,
  "suitcase-packing-table": 90,
  "check-in-counter": 60,
  "baggage-drop-station": 71,
  "airport-conveyor-drive-unit": 155,
  "security-checkpoint": 75,
  "carry-on-baggage-scanner": 61,
  "boarding-gate": 80,
  "passenger-boarding-bridge": 110,
  "aircraft-cabin": 83,
  "passenger-seat-row": 100,
  "inflight-meal-tray": 81,
  "aircraft-galley-equipment": 150,
  "aircraft-lavatory": 138,
  "office-building": 87,
  "office-elevator-car": 150,
  "office-break-room": 138,
  "office-refrigerator-interior": 100,
  "office-coffee-station": 100,
  "office-tea-station": 116,
  // The other 39 workstation terms stay searchable without a pin.
  "open-plan-workstation": 111,
  "desktop-workstation-equipment": 91,
  // The remaining 56 conference terms are searchable without a pin on the photograph.
  "conference-room": 87,
  "video-conferencing-console": 68,
  // The service-core render supports 90 distinct visible facility parts while
  // excluding hidden system states, operational claims and duplicate names.
  "service-core": 90,
  "office-network-rack": 155,
  "hotel-exterior": 69,
  "hotel-lobby-rooms": 107,
  "supermarket-backroom": 143,
  "supermarket-checkout-station": 123,
  "refrigerated-display-case": 141,
  "supermarket-produce-department": 150,
  "produce-weighing-station": 150,
  "supermarket-walk-in-cooler": 144,
  // The bright gallery resolves separate fossil, optical, robotic, physics and
  // life-science parts; the ceiling blocks roles, venues and signage claims.
  // The final pixel pass also retains separately visible fossil, telescope,
  // microscope, robot, optics and anatomy subparts for a 149-anchor set.
  "science-museum": 149,
  // The reviewed photograph grounds 139 objects and parts. The scene index
  // also retains vocabulary for objects that cannot be identified here.
  kitchen: 139,
  // The final raster has clear macro forms, microstructure and one coherent
  // molecular model; the 60-anchor ceiling excludes unsupported chemistry
  // while admitting separately visible edges, junctions and fracture parts.
  polymer: 60,
  // The closed toilet, cabinet and shower hardware support 104 photo points.
  // The index retains the other words, including concealed hinges and drains.
  bathroom: 104,
  // The bright bedroom resolves separate bedding, study, window, storage and
  // room-finish parts; the ceiling blocks moods, actions and hidden routines.
  bedroom: 106,
  // Fifty further railway and concourse terms are available in the index.
  "transit-hub": 125,
  // The wide cafe photo and its pastry close-up each have their own reviewed anchors.
  "city-cafe": 90,
  "cafe-pastry-case": 63,
  // The bright oak raster resolves separate bark, web, nest, leaf, acorn,
  // root, moss, fern, flower and grass parts; the ceiling blocks invisible
  // biology and synonym padding while retaining the complete Leaf portal.
  "oak-tree": 68,
  "coffee-machine": 60,
  "cotton-shirt": 55,
  // The clear reservoir resolves additional lid, wall, water-surface, filter
  // and base parts without reintroducing hidden sensors or actions.
  "water-tank": 61,
  // The bright pond raster resolves distinct emergent leaves and seed heads,
  // floating-garden parts, water ripples, shallow-water life, bank textures and
  // external frog details; the ceiling blocks absent wildlife and behaviors.
  "pond-edge": 65,
  // The bright frog portrait resolves separate head, skin, limb, toe and
  // supporting-stone details; the ceiling blocks internal anatomy, life stages
  // and behavior that are not visible in the single resting frame.
  frog: 59,
  // The sunlit gallery exposes separate skull, jaw, vertebra, limb, horn,
  // fossil and preparation-tool parts; the ceiling blocks behavior, era,
  // species claims and museum activities that are not visible in one frame.
  "dinosaur-hall": 69,
  // The cutaway exposes 63 distinct parts and surfaces. Hidden equipment
  // such as the brake disc and emergency hammer stays in the scene index.
  "electric-bus": 63,
  "human-body": 60,
  // The cabin, underfloor cabinet and exposed running gear have 68 distinct
  // photo points. The slab has no separate sleeper, and bearings are hidden.
  "train-carriage": 68,
  // The bright bogie raster resolves frame welds/ribs, wheel and motor
  // subparts, suspension seats, linkage pins and track fasteners; the ceiling
  // blocks maintenance actions, failure states and hidden load concepts.
  "rail-bogie": 65,
  // The photo supports 100 platform, train, catenary and track points.
  // The scene index also includes fasteners and joints too small to identify.
  "railway-platform": 100,
  // The pack cutaway resolves 61 points, including the hole in the mounting
  // ear. The floating lid has no visible hinge, and coolant flow is unmarked.
  battery: 61,
  // The prismatic-cell cutaway resolves terminal seals, tab roots, winding
  // surfaces, sheet folds and collector edges while still excluding invisible
  // electrochemistry and performance claims.
  "lithium-ion-cell": 60,
  // The school-campus crop keeps one bounded label per newly reviewed fixture
  // or part; the ceiling blocks activities, signage and duplicate furniture.
  "school-campus": 73,
  "primary-classroom": 150,
  "school-gymnasium-equipment": 155,
  "school-art-studio": 155,
  "school-music-room": 155,
  "school-infirmary": 155,
  "school-science-preparation-room": 155,
  "school-corridor": 155,
  "school-science-laboratory": 155,
  "school-dining-hall": 155,
  "school-catering-kitchen": 155,
  // Lock the visible-object ceiling to the reviewed 75-label crop; do not pad
  // the terminal scene with unseen contents or repeated locker synonyms.
  "school-locker-bank": 75,
  // The bright cutaway resolves chamber walls, individual cusps, connected
  // vessel openings, coronary surface branches and a readable red-cell rim;
  // the ceiling still excludes invisible physiology and conduction claims.
  heart: 61,
  // The bright capillary cutaway resolves endothelial boundaries, distinct
  // red-cell surfaces, a membrane/cytoskeleton mesh, neutrophil granules and
  // platelet projections; the ceiling blocks unsupported immune processes.
  "blood-cell": 61,
  // The bright garden resolves greenhouse fittings, raised-bed crops, tools,
  // compost, rain collection and a flowering border; the ceiling blocks
  // gardening activities and inferred ecological processes.
  "community-garden": 78,
  // The greenhouse raster resolves shell hardware, benches, propagation trays,
  // soil, aisle equipment and the complete tomato portal; the ceiling blocks
  // invisible growing processes and climate claims. The focused propagation
  // crop adds eleven individually visible tray, seedling and pot parts.
  "greenhouse-interior": 82,
  // The close tomato raster resolves external stem, leaf, flower, fruit,
  // support, substrate and pest evidence; the ceiling blocks invisible plant
  // physiology and unsupported underground structures.
  "tomato-plant": 69,
  // The final workbench raster resolves timber joints, containers, seedlings,
  // tool edges and watering fittings; the ceiling blocks actions and claims
  // about plant health or material quality. The focused lower-shelf crop adds
  // twelve visible sack, pot, fibre and shelf parts.
  "potting-workbench": 86,
  // The photographed wardrobe resolves a complete cabinet, garment rack,
  // shirt construction and accessory shelf; the ceiling blocks fabric and
  // stitching claims while allowing the reviewed 60-anchor set.
  "wardrobe-interior": 60,
  // The rendered cell has separable cytoplasm, nuclear, chloroplast and
  // membrane substructures; the ceiling rejects invisible molecular steps.
  // The bright plant-cell cutaway resolves additional ER, Golgi, vacuole,
  // chloroplast, mitochondrion and wall subparts without process padding.
  "plant-cell": 60,
  // The final gas-exchange cutaway resolves airway, alveolar, barrier,
  // capillary, erythrocyte and molecular parts; the ceiling blocks invisible
  // gas metrics and process claims.
  "oxygen-molecule": 60,
  // The alpha2-beta2 render resolves four hemes, colored globin ribbons,
  // central interfaces and one enlarged coordination pocket; the ceiling
  // blocks invisible affinity, disease and binding-behavior claims.
  hemoglobin: 51,
  // The final chloroplast raster resolves separate grana, lamella, DNA,
  // stromal-particle and membrane-complex details without process padding.
  "chloroplast-interior": 51,
};
const MIN_PREMIUM_OVERVIEW_LABELS = 12;
const MIN_PREMIUM_LABELS_PER_LOD = 3;
const MIN_PREMIUM_DETAIL_ZONES = 4;
const MIN_DETAIL_ZONE_LABELS = 4;
const MIN_DETAIL_ZONE_COVERAGE = 0.6;
const PREMIUM_LOD_MINIMUMS: Readonly<Record<string, number>> = {
  "community-garden": 7,
  "greenhouse-interior": 9,
  "tomato-plant": 8,
  "potting-workbench": 9,
  "chloroplast-interior": 7,
};
const PREMIUM_DETAIL_ZONE_MINIMUMS: Readonly<Record<string, number>> = {
  "community-garden": 6,
  "greenhouse-interior": 6,
  "tomato-plant": 5,
  "potting-workbench": 6,
  "chloroplast-interior": 5,
};
const MIN_SPATIAL_LEXICON_LINKS = 180;
const MAX_RASTER_BYTES = 1_228_800;
const RASTER_BUDGET_REFERENCE_AREA = 1_600 * 900;
const VISUAL_REGION_KINDS = new Set<VisualRegionKind>([
  "whole",
  "object",
  "part",
  "diagram",
]);

const FORBIDDEN_UNGROUNDED: Readonly<Record<string, readonly string[]>> = {
  "city-park": [
    "sprinkler",
    "barbecue",
    "rabbit",
    "skateboarding",
    "drinking fountain",
    "bird feeder",
    "walking trail",
    "fallen leaves",
  ],
  kitchen: ["boiling", "frying", "recipe", "ingredient"],
  "coffee-machine": ["thermostat", "heating coil", "automatic mode", "espresso aroma"],
  "water-tank": [
    "float switch",
    "overflow",
    "pressure sensor",
    "hydrostatic pressure",
    "refill",
    "watertight",
  ],
  "pond-edge": ["heron", "kingfisher", "turtle", "fish jumping", "swimming", "hunting"],
  bedroom: ["sleep", "dream", "cozy", "alarm clock", "slippers"],
  bathroom: ["humidity", "cleanliness", "hot water"],
  "railway-platform": ["bicycle", "drainage channel", "station sign"],
  "electric-bus": [
    "driver",
    "passenger",
    "route number",
    "destination sign",
    "regenerative braking",
    "climate control",
  ],
  "train-carriage": [
    "route display",
    "passenger",
    "intercom",
    "power socket",
    "fire extinguisher",
    "crowded",
  ],
  "rail-bogie": [
    "lubricant",
    "alignment",
    "vibration",
    "accelerate",
    "inspect",
    "misaligned",
    "load bearing",
    "derailment",
  ],
  battery: ["negative terminal", "temperature sensor", "current sensor", "pressure-relief valve"],
  "lithium-ion-cell": [
    "ion migration",
    "electron flow",
    "electrolyte droplet",
    "capacity",
    "cycle life",
    "overcharge",
    "flammable",
  ],
  "city-cafe": ["barista", "brand", "menu text", "aroma", "music", "queue"],
  "dinosaur-hall": ["living dinosaur", "roaring", "predator", "Cretaceous period", "extinction", "paleontologist", "excavation"],
  hemoglobin: ["affinity", "cooperativity", "saturation", "allostery", "anemia", "mutation"],
  heart: [
    "oxygenated blood",
    "deoxygenated blood",
    "electrocardiogram",
    "flow",
    "sinoatrial node",
    "cardiac output",
    "murmur",
    "cardiac cycle",
  ],
  "blood-cell": [
    "antibody",
    "bacteria",
    "oxygen marker",
    "phagocytosis",
    "hematocrit",
    "fibrin",
    "donation",
  ],
  "wardrobe-interior": ["garment", "closet", "buttonhole", "seam", "cotton", "hang up", "denim"],
  "cotton-shirt": [
    "loom",
    "sewing machine",
    "dye",
    "harvest",
    "iron",
    "breathable",
    "shrinkage",
    "absorbency",
  ],
  polymer: ["thermoplastic", "polymerization", "molecular weight", "recycling"],
  "oxygen-molecule": [
    "combustion",
    "oxidation",
    "hypoxia",
    "inhale",
    "electron pair",
    "molecular orbital",
    "type II pneumocyte",
    "smooth muscle",
  ],
  frog: [
    "jump",
    "hibernate",
    "food chain",
    "cricket",
    "tongue",
    "heart",
    "blood vessel",
    "egg mass",
    "polliwog",
  ],
  "community-garden": [
    "volunteering",
    "harvest",
    "sustainability",
    "pollination",
    "composting",
    "organic",
  ],
  "greenhouse-interior": [
    "photosynthesis",
    "humidity",
    "ventilation",
    "germination",
    "growth",
    "watering",
    "temperature",
  ],
  "tomato-plant": [
    "photosynthesis",
    "pollination",
    "ripening",
    "transpiration",
    "nutrient uptake",
    "disease resistance",
    "growth",
  ],
  "potting-workbench": [
    "potting",
    "repotting",
    "watering",
    "tying",
    "pruning",
    "soil fertility",
    "plant growth",
    "sharp",
    "durable",
  ],
};

/** Exact spelling is insufficient when the 10k node selects another sense. */
const FORBIDDEN_CONTEXTUAL_LEXEME_LINKS: Readonly<Record<string, readonly string[]>> = {
  apartment: ["television"],
  battery: ["battery", "module", "cable", "controller"],
  "city-park": ["path", "branch", "picnic"],
  "city-street": ["van", "intersection", "skeleton"],
  "coffee-machine": ["lid", "cable", "screw"],
  "electric-bus": ["seat", "battery"],
  frog: ["pupil", "spots", "heart"],
  heart: ["heart", "chamber"],
  "human-body": ["heart"],
  "lithium-ion-cell": ["tab"],
  "oak-tree": ["branch", "soil"],
  polymer: ["chain", "branch"],
  "railway-platform": ["track"],
  "science-museum": ["globe", "horn", "button"],
  "water-tank": ["reflection", "foot"],
  "world-map": ["path", "table"],
};

// Transcribe the identifiers as printed in each cell of the departures photograph.
const DEPARTURE_BOARD_CODES = new Map([
  ["airport-flight-information-region-nx-214", "NX 214"],
  ["airport-flight-information-region-b12", "B12"],
  ["airport-flight-information-region-nx-308", "NX 308"],
  ["airport-flight-information-region-c06", "C06"],
  ["airport-flight-information-region-nx-406", "NX 406"],
  ["airport-flight-information-region-a04", "A04"],
]);

function rejectLegacyProfessionalGrids(scene: AuditedScene): void {
  const batches = new Map<string, Label[]>();
  for (const label of scene.labels) {
    const batch = /-pro-(\d+)$/.exec(label.id)?.[1];
    if (!batch) continue;
    const labels = batches.get(batch) ?? [];
    labels.push(label);
    batches.set(batch, labels);
  }
  for (const [batch, labels] of batches) {
    if (labels.length !== 30) continue;
    const columns = new Set(labels.map(label => label.x));
    const rows = new Set(labels.map(label => label.y));
    const points = new Set(labels.map(label => `${label.x},${label.y}`));
    if (columns.size === 6 && rows.size === 5 && points.size === 30) {
      throw new Error(`${scene.id}/pro-${batch} still uses the legacy 6×5 term grid. Put unlocated terms in relatedWords.`);
    }
  }
}

function validateAnchorAudit(
  scene: AuditedScene,
  lexiconById: ReadonlyMap<string, SemanticNode>,
): void {
  rejectLegacyProfessionalGrids(scene);
  const { anchorAudit } = scene;
  if (!anchorAudit || !["human-verified", "image-reviewed"].includes(anchorAudit.status)) {
    throw new Error(`Scene ${scene.id} has no recognized visual audit`);
  }
  if (anchorAudit.policy !== "visible-object-or-part-only") {
    throw new Error(`Scene ${scene.id} uses an unsupported anchor policy`);
  }
  if (anchorAudit.reviewedAsset !== scene.asset) {
    throw new Error(`Scene ${scene.id} audit targets ${anchorAudit.reviewedAsset}, not ${scene.asset}`);
  }
  if (anchorAudit.rationale.trim().length < 40) {
    throw new Error(`Scene ${scene.id} needs a substantive visual-audit rationale`);
  }
  if (anchorAudit.retainedLabelCount !== scene.labels.length) {
    throw new Error(`Scene ${scene.id} retained count does not match its labels`);
  }
  if (
    anchorAudit.previousLabelCount - anchorAudit.retainedLabelCount !==
    anchorAudit.removedLabelCount
  ) {
    throw new Error(`Scene ${scene.id} audit counts do not reconcile`);
  }
  if (anchorAudit.removedExamples.length < 3) {
    throw new Error(`Scene ${scene.id} needs representative removed-label evidence`);
  }

  const regionById = new Map<string, VisualRegion>();
  for (const region of scene.visualRegions ?? []) {
    if (!region.id.trim() || regionById.has(region.id)) {
      throw new Error(`Scene ${scene.id} has a blank or duplicate visual region: ${region.id}`);
    }
    if (!VISUAL_REGION_KINDS.has(region.kind)) {
      throw new Error(`Scene ${scene.id}/${region.id} has invalid visual-region kind ${region.kind}`);
    }
    if (region.description.trim().length < 12) {
      throw new Error(`Scene ${scene.id}/${region.id} needs a concrete region description`);
    }
    if (
      !Number.isFinite(region.x) ||
      !Number.isFinite(region.y) ||
      !Number.isFinite(region.width) ||
      !Number.isFinite(region.height) ||
      region.width <= 0 ||
      region.height <= 0 ||
      region.x < 0 ||
      region.y < 0 ||
      region.x + region.width > scene.width ||
      region.y + region.height > scene.height
    ) {
      throw new Error(`Scene ${scene.id}/${region.id} has an invalid visual-region rectangle`);
    }
    regionById.set(region.id, region);
  }
  if (!regionById.size) throw new Error(`Scene ${scene.id} has no audited visual regions`);

  const densityBands = new Set(scene.labels.map((label) => label.minLevel));
  if (!DENSITY_LEVELS.every((level) => densityBands.has(level))) {
    throw new Error(`Scene ${scene.id} does not preserve all five authored zoom bands`);
  }
  const premiumMinimum = PREMIUM_DENSITY_MINIMUMS[scene.id];
  if (premiumMinimum !== undefined) {
    if (scene.labels.length < premiumMinimum) {
      throw new Error(
        `Premium scene ${scene.id} has ${scene.labels.length} labels; expected at least ${premiumMinimum}`,
      );
    }
    const premiumMaximum = PREMIUM_DENSITY_MAXIMUMS[scene.id];
    if (premiumMaximum !== undefined && scene.labels.length > premiumMaximum) {
      throw new Error(
        `Premium scene ${scene.id} has ${scene.labels.length} labels; evidence ceiling is ${premiumMaximum}`,
      );
    }
    const lodCounts = DENSITY_LEVELS.map((level) => (
      scene.labels.filter((label) => label.minLevel === level).length
    ));
    if (lodCounts[0] + lodCounts[1] < MIN_PREMIUM_OVERVIEW_LABELS) {
      throw new Error(`Premium scene ${scene.id} needs at least ${MIN_PREMIUM_OVERVIEW_LABELS} overview labels`);
    }
    const minLabelsPerLod = PREMIUM_LOD_MINIMUMS[scene.id] ?? MIN_PREMIUM_LABELS_PER_LOD;
    if (lodCounts.some((count) => count < minLabelsPerLod)) {
      throw new Error(
        `Premium scene ${scene.id} needs at least ${minLabelsPerLod} labels in every LOD`,
      );
    }
    const detailZones = scene.detailZones ?? [];
    const minDetailZones = PREMIUM_DETAIL_ZONE_MINIMUMS[scene.id] ?? MIN_PREMIUM_DETAIL_ZONES;
    if (detailZones.length < minDetailZones) {
      throw new Error(
        `Premium scene ${scene.id} has ${detailZones.length} detail zones; expected at least ${minDetailZones}`,
      );
    }
    const zonedLabels = new Set<string>();
    for (const zone of detailZones) {
      if (zone.description.trim().length < 24) {
        throw new Error(`Premium scene ${scene.id}/${zone.id} needs a concrete crop description`);
      }
      if (zone.labelIds.length < MIN_DETAIL_ZONE_LABELS) {
        throw new Error(
          `Premium scene ${scene.id}/${zone.id} has ${zone.labelIds.length} words; expected at least ${MIN_DETAIL_ZONE_LABELS}`,
        );
      }
      zone.labelIds.forEach((labelId) => zonedLabels.add(labelId));
    }
    if (zonedLabels.size / scene.labels.length < MIN_DETAIL_ZONE_COVERAGE) {
      throw new Error(
        `Premium scene ${scene.id} assigns only ${zonedLabels.size}/${scene.labels.length} anchors to detail zones`,
      );
    }
  }
  const displayWords = new Set(scene.labels.map((label) => label.word.toLocaleLowerCase()));
  for (const example of anchorAudit.removedExamples) {
    if (displayWords.has(example.toLocaleLowerCase())) {
      throw new Error(`Scene ${scene.id} still displays removed example ${example}`);
    }
  }
  for (const label of scene.labels) {
    if (!label.translation.trim()) throw new Error(`Label ${scene.id}/${label.id} has no translation`);
    const printedCode = scene.id === "airport-flight-information"
      ? DEPARTURE_BOARD_CODES.get(label.sourceVisualRegion)
      : undefined;
    if (printedCode !== undefined) {
      if (label.word !== printedCode) {
        throw new Error(`Label ${scene.id}/${label.id} must match the printed code ${printedCode}`);
      }
    } else if (!/^[a-z]+(?:[ '’-][a-z]+)*$/i.test(label.word)) {
      throw new Error(`Label ${scene.id}/${label.id} is not a natural English display term`);
    }
    const region = regionById.get(label.sourceVisualRegion);
    if (!region) {
      throw new Error(`Label ${scene.id}/${label.id} references no visual region`);
    }
    if (!pointInside(label.x, label.y, region)) {
      throw new Error(`Label ${scene.id}/${label.id} anchor is outside ${region.id}`);
    }
    if (label.lexemeId) {
      const lexeme = lexiconById.get(label.lexemeId);
      if (!lexeme) {
        throw new Error(`Label ${scene.id}/${label.id} references unknown 10k lexeme ${label.lexemeId}`);
      }
      if (normalizeWord(lexeme.word) !== normalizeWord(label.word)) {
        throw new Error(
          `Label ${scene.id}/${label.id} says ${label.word}, but ${label.lexemeId} is ${lexeme.word}`,
        );
      }
    }
  }
  for (const labelId of FORBIDDEN_CONTEXTUAL_LEXEME_LINKS[scene.id] ?? []) {
    if (scene.labels.find((label) => label.id === labelId)?.lexemeId) {
      throw new Error(`Label ${scene.id}/${labelId} restored a known wrong-sense 10k link`);
    }
  }
  for (const portal of scene.portals) {
    if (!portal.translation?.trim()) throw new Error(`Portal ${scene.id}/${portal.id} has no translation`);
    const region = regionById.get(portal.sourceVisualRegion);
    if (!region) {
      throw new Error(`Portal ${scene.id}/${portal.id} references no visual region`);
    }
    if (!rectangleInside(portal, region)) {
      throw new Error(`Portal ${scene.id}/${portal.id} is outside ${region.id}`);
    }
  }
}

function normalizeWord(value: string): string {
  return value.trim().toLocaleLowerCase().replace(/\s+/g, " ");
}

function pointInside(x: number, y: number, region: VisualRegion): boolean {
  return (
    x >= region.x &&
    x <= region.x + region.width &&
    y >= region.y &&
    y <= region.y + region.height
  );
}

function rectangleInside(
  rectangle: Pick<Portal, "x" | "y" | "width" | "height">,
  region: VisualRegion,
): boolean {
  return (
    rectangle.x >= region.x &&
    rectangle.y >= region.y &&
    rectangle.x + rectangle.width <= region.x + region.width &&
    rectangle.y + rectangle.height <= region.y + region.height
  );
}

function readJpegDimensions(asset: Buffer): { width: number; height: number } {
  const startOfFrameMarkers = new Set([
    0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf,
  ]);
  let offset = 2;
  while (offset + 8 < asset.length) {
    if (asset[offset] !== 0xff) {
      offset += 1;
      continue;
    }
    const marker = asset[offset + 1];
    offset += 2;
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (offset + 2 > asset.length) break;
    const segmentLength = asset.readUInt16BE(offset);
    if (segmentLength < 2 || offset + segmentLength > asset.length) break;
    if (startOfFrameMarkers.has(marker)) {
      return {
        height: asset.readUInt16BE(offset + 3),
        width: asset.readUInt16BE(offset + 5),
      };
    }
    offset += segmentLength;
  }
  throw new Error("JPEG has no readable frame dimensions");
}

async function validateSceneAssetFile(
  scene: AuditedScene,
  descriptor: ReturnType<typeof resolveSceneAssets>[number],
) {
  const assetPath = resolve(publicRoot, descriptor.src.replace(/^\//, ""));
  const assetStat = await stat(assetPath);
  if (!assetStat.isFile()) throw new Error(`Missing scene asset: ${descriptor.src}`);
  const asset = await readFile(assetPath);
  let decodedDimensions = { width: descriptor.width, height: descriptor.height };
  if (descriptor.src.endsWith(".svg")) {
    const source = asset.toString("utf8");
    const expectedViewBox = `viewBox="0 0 ${descriptor.width} ${descriptor.height}"`;
    if (!source.includes(expectedViewBox)) {
      throw new Error(`Asset ${descriptor.src} has the wrong viewBox`);
    }
    if (!source.includes("<title") || !source.includes("<desc")) {
      throw new Error(`Asset ${descriptor.src} needs an accessible title and description`);
    }
  } else if (descriptor.src.endsWith(".jpg") || descriptor.src.endsWith(".jpeg")) {
    if (asset[0] !== 0xff || asset[1] !== 0xd8 || asset[2] !== 0xff) {
      throw new Error(`Asset ${descriptor.src} is not a valid JPEG`);
    }
    decodedDimensions = readJpegDimensions(asset);
    // Keep a stable byte-per-source-pixel budget. Logical canvases can be much
    // larger than a base preview raster, so dividing by scene dimensions would
    // incorrectly punish large continuous atlases at every resolution tier.
    const sourceAreaRatio = descriptor.width * descriptor.height / RASTER_BUDGET_REFERENCE_AREA;
    const maximumBytes = Math.ceil(MAX_RASTER_BYTES * sourceAreaRatio);
    if (assetStat.size > maximumBytes) {
      throw new Error(`Asset ${descriptor.src} exceeds the ${maximumBytes}-byte density-adjusted raster budget`);
    }
  } else {
    throw new Error(`Unsupported scene asset type: ${descriptor.src}`);
  }

  const requiredSha256 = descriptor.sha256
    || (descriptor.tier === "base" && scene.id in PREMIUM_DENSITY_MINIMUMS
      ? scene.anchorAudit.reviewedAssetSha256
      : undefined);
  if (scene.assets || (descriptor.tier === "base" && scene.id in PREMIUM_DENSITY_MINIMUMS)) {
    if (!requiredSha256?.match(/^[a-f0-9]{64}$/)) {
      throw new Error(`Scene ${scene.id}/${descriptor.tier} needs a reviewed SHA-256`);
    }
  }
  const sha256 = createHash("sha256").update(asset).digest("hex");
  assertSceneAssetIntegrity(
    { ...descriptor, sha256: requiredSha256 },
    {
      ...decodedDimensions,
      sha256,
    },
  );
  if (
    descriptor.tier === "base"
    && scene.anchorAudit.reviewedAssetSha256
    && descriptor.sha256
    && descriptor.sha256 !== scene.anchorAudit.reviewedAssetSha256
  ) {
    throw new Error(`Scene ${scene.id} base descriptor and anchor-audit hashes disagree`);
  }
  return { tier: descriptor.tier, bytes: assetStat.size, sha256 };
}

async function main() {
  const manifestBytes = await readFile(resolve(dataRoot, "manifest.json"));
  const manifest = JSON.parse(manifestBytes.toString("utf8")) as SceneManifest;
  if (manifest.schemaVersion !== 1) throw new Error("Unsupported scene manifest schema");
  if (!manifest.rootSceneId) throw new Error("Scene manifest has no root");

  const semanticRoot = resolve(projectRoot, "public/data/semantic");
  const semanticManifest = JSON.parse(
    await readFile(resolve(semanticRoot, "manifest.json"), "utf8"),
  ) as SemanticManifest;
  const semanticShards = await Promise.all(
    semanticManifest.shards.map(async ({ path }) => (
      JSON.parse(await readFile(resolve(semanticRoot, path), "utf8")) as { nodes: SemanticNode[] }
    )),
  );
  const lexiconById = new Map(
    semanticShards.flatMap(({ nodes }) => nodes).map((node) => [node.id, node] as const),
  );
  if (lexiconById.size !== semanticManifest.entryCount || lexiconById.size !== 10_000) {
    throw new Error(`Spatial crosswalk loaded ${lexiconById.size} lexemes; expected the complete 10,000`);
  }

  const scenes = await Promise.all(
    manifest.scenes.map(async (manifestScene) => {
      const { id } = manifestScene;
      const bytes = await readFile(resolve(dataRoot, `${id}.json`));
      const scene = JSON.parse(bytes.toString("utf8")) as AuditedScene;
      if (scene.id !== id) throw new Error(`Scene file ID mismatch: ${id}`);
      if (scene.title !== manifestScene.title) {
        throw new Error(`Manifest title mismatch for ${id}`);
      }
      if ((scene.parentId ?? null) !== manifestScene.parentId) {
        throw new Error(`Manifest parent mismatch for ${id}`);
      }
      if (!scene.translation?.trim()) throw new Error(`Scene ${id} has no translation`);
      validateAnchorAudit(scene, lexiconById);
      const displayWords = scene.labels.map((label) => label.word.toLocaleLowerCase());
      if (new Set(displayWords).size !== displayWords.length) {
        throw new Error(`Scene ${id} repeats a display term`);
      }
      for (const forbidden of FORBIDDEN_UNGROUNDED[id] ?? []) {
        if (displayWords.includes(forbidden)) {
          throw new Error(`Scene ${id} contains a known ungrounded label: ${forbidden}`);
        }
      }
      const assets = await Promise.all(
        resolveSceneAssets(scene).map((descriptor) => validateSceneAssetFile(scene, descriptor)),
      );
      return {
        scene,
        source: bytes,
        assetSha256: assets.find(({ tier }) => tier === "base")?.sha256,
        assetBytes: assets.reduce((sum, asset) => sum + asset.bytes, 0),
      };
    }),
  );

  assertValidSceneGraph(scenes.map(({ scene }) => scene));
  const reviews = summarizeAnchorReviews(scenes);
  if (!process.argv.includes("--allow-image-reviewed")) {
    requireCurrentAnchorReviews(reviews);
  }
  const root = scenes.find(({ scene }) => scene.id === manifest.rootSceneId)?.scene;
  if (!root || root.parentId != null) throw new Error("Manifest root is not a root scene");
  if (scenes.length < MIN_MATURE_SCENES) {
    throw new Error(`World has ${scenes.length} scenes; expected at least ${MIN_MATURE_SCENES}`);
  }
  const labelCount = scenes.reduce((sum, { scene }) => sum + scene.labels.length, 0);
  const linkedLabelCount = scenes.reduce(
    (sum, { scene }) => sum + scene.labels.filter((label) => Boolean(label.lexemeId)).length,
    0,
  );
  const detailZoneCount = scenes.reduce(
    (sum, { scene }) => sum + (scene.detailZones?.length ?? 0),
    0,
  );
  if (linkedLabelCount < MIN_SPATIAL_LEXICON_LINKS) {
    throw new Error(
      `Only ${linkedLabelCount} spatial anchors are cross-linked to the 10k lexicon; expected at least ${MIN_SPATIAL_LEXICON_LINKS}`,
    );
  }
  if (root.portals.length < MIN_ROOT_BRANCHES) {
    throw new Error(`World root has ${root.portals.length} branches; expected at least ${MIN_ROOT_BRANCHES}`);
  }
  const portalCount = scenes.reduce((sum, { scene }) => sum + scene.portals.length, 0);
  if (portalCount !== scenes.length - 1) {
    throw new Error("The world must remain a deterministic tree with one portal per non-root scene");
  }

  const sceneById = new Map(scenes.map(({ scene }) => [scene.id, scene]));
  const descendants = (id: string): number => {
    const scene = sceneById.get(id);
    if (!scene) return 0;
    return 1 + scene.portals.reduce((sum, portal) => sum + descendants(portal.childSceneId), 0);
  };
  const branchCoverage = Object.fromEntries(
    root.portals.map((portal) => [portal.childSceneId, descendants(portal.childSceneId)]),
  );
  const matureRootBranchCount = Object.values(branchCoverage).filter(
    (count) => count >= MIN_SCENES_PER_MATURE_ROOT_BRANCH,
  ).length;
  if (matureRootBranchCount < MIN_MATURE_ROOT_BRANCHES) {
    throw new Error(
      `World has ${matureRootBranchCount} mature root branches; expected at least ${MIN_MATURE_ROOT_BRANCHES}`,
    );
  }

  const leafPaths: string[][] = [];
  const collectLeafPaths = (id: string, path: string[]) => {
    const current = sceneById.get(id);
    if (!current) return;
    const nextPath = [...path, id];
    if (!current.portals.length) {
      leafPaths.push(nextPath);
      return;
    }
    current.portals.forEach((portal) => collectLeafPaths(portal.childSceneId, nextPath));
  };
  collectLeafPaths(root.id, []);
  const deepPaths = leafPaths.filter((path) => path.length >= MIN_DEEP_PATH_SCENES);
  if (deepPaths.length < MIN_DEEP_PATHS) {
    throw new Error(`World has ${deepPaths.length} deep leaf paths; expected at least ${MIN_DEEP_PATHS}`);
  }

  const previousLabelCount = scenes.reduce(
    (sum, { scene }) => sum + scene.anchorAudit.previousLabelCount,
    0,
  );
  const removedLabelCount = scenes.reduce(
    (sum, { scene }) => sum + scene.anchorAudit.removedLabelCount,
    0,
  );
  const report = {
    schemaVersion: 2,
    rootSceneId: manifest.rootSceneId,
    sceneCount: scenes.length,
    labelCount,
    linkedLabelCount,
    detailZoneCount,
    previousLabelCount,
    removedLabelCount,
    ...reviews,
    minLabelsPerScene: Math.min(...scenes.map(({ scene }) => scene.labels.length)),
    maxLabelsPerScene: Math.max(...scenes.map(({ scene }) => scene.labels.length)),
    portalCount,
    rootBranchCount: root.portals.length,
    branchCoverage,
    deepPathCount: deepPaths.length,
    deepestPath: leafPaths.sort((a, b) => b.length - a.length)[0],
    uniqueDisplayWordCount: new Set(scenes.flatMap(({ scene }) => scene.labels.map((label) => label.word.toLocaleLowerCase()))).size,
    assetBytes: scenes.reduce((sum, { assetBytes }) => sum + assetBytes, 0),
    manifestSha256: createHash("sha256").update(manifestBytes).digest("hex"),
  };
  await mkdir(resolve(projectRoot, "artifacts/correctness"), { recursive: true });
  await writeFile(
    resolve(projectRoot, "artifacts/correctness/scene-integrity.json"),
    `${JSON.stringify(report, null, 2)}\n`,
  );
  console.log(JSON.stringify(report, null, 2));
}

await main();
