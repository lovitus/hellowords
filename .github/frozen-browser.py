"""Verify the airport arrivals and customs route and retain the existing journeys."""
import base64
from collections import Counter
import hashlib
import json
import math
import os
from pathlib import Path
import re
import struct
import subprocess
import sys


MINIMAP = ("e2e/scene-minimap.spec.ts",
           "the photograph and minimap open their own destinations where their buttons overlap")
OFFICE = ("e2e/office-conference.spec.ts", "returning to the office restores the atrium photograph and its own object labels")
DISTRICT_ZONES = ("e2e/world.spec.ts", "urban services exposes hospital, airport and office vocabulary through the transit path")
BAGGAGE = ("e2e/baggage-services.spec.ts",
           "baggage services opens the wooden counter and the open suitcase, then restores both parent scenes")
CHECKIN = ("e2e/airport-bag-drop.spec.ts",
           "airport check-in opens the nearest self-service kiosk from its dot and reads the card reader without moving the photograph")
SECURITY = ("e2e/airport-bag-drop.spec.ts",
            "airport security checkpoint reads the front stanchion pole, looks up its collar and returns from both child scenes")
SECURITY_RECHECK = ("e2e/airport-bag-drop.spec.ts",
                    "the checkpoint and carry-on scanner read their photographed equipment and keep the drawer handle in the index")
ARRIVALS = ("e2e/arrivals-customs.spec.ts",
            "travelers read photographed objects from baggage claim to customs inspection and back")
TERMINAL = ("e2e/airport-terminal.spec.ts",
            "the airport terminal reads the suitcase shell and carousel island and restores its words after baggage claim")
OVERVIEW = ("e2e/urban-services-overview.spec.ts",
            "urban services reads the photographed terminal roof and returns from all three destinations")
NARROW = ("e2e/urban-services-overview.spec.ts",
          "the bilingual phone reads the silver terminal roof after returning through the photographed airport entrance")
STREET_TRANSIT = ("e2e/street-transit-photo-reading.spec.ts",
                  "the street and transit round trip reads the museum column shaft and silver escalator side panel and keeps the pediment in the word index")
BUS_PLATFORM = ("e2e/bus-platform-photo-reading.spec.ts",
                "the transit hub journey reads bus seat upholstery and a platform tactile tile and keeps the emergency hammer in the index")
BATTERY_PORTALS = ("e2e/world.spec.ts", "battery pack exposes its expanded grounded vocabulary through the real portal path")
PACK_CARRIAGE = ("e2e/pack-carriage-photo-reading.spec.ts",
                 "the transit journey reads the battery mounting hole and carriage equipment hatch and keeps the lid hinge index-only")
HATCH = ("e2e/pack-carriage-photo-reading.spec.ts",
         "on a narrow phone the photographed equipment hatch opens again after promptly closing its index card")
RADIOLOGY = ("e2e/hospital-radiology.spec.ts",
             "hospital radiology keeps ultrasound words on the photograph through Fit, continuous zoom and hospital return")
ULTRASOUND = ("e2e/ultrasound-exam-room.spec.ts",
              "the photographed ultrasound machine opens its exam room and remains readable after returning to radiology")
RECEPTION = ("e2e/hospital-reception-dialysis.spec.ts",
             "the hospital reception desk leads through its dialysis doorway and both photographs remain readable on return")
APRON = ("e2e/airport-apron.spec.ts",
         "the airport ground vehicle leads through the apron to the baggage cart and both photographs remain readable on return")
GATE_BRIDGE = ("e2e/boarding-gate-bridge.spec.ts",
               "the boarding gate clock and bridge handset stay readable on the route to the aircraft cabin and back")
ELEVATOR = ("e2e/bilingual-photo-labels.spec.ts",
            "the elevator photograph keeps the full bilingual button labels readable when meanings change")
STREET_PHOTO = "/scenes/city-street-bright-v4.jpg"
TRANSIT_PHOTO = "/scenes/transit-hub-premium-v2.jpg"
BUS_PHOTO = "/scenes/electric-bus-premium-v2.jpg"
PLATFORM_PHOTO = "/scenes/railway-platform-premium-v2.jpg"
BATTERY_PHOTO = "/scenes/battery-premium-v2.jpg"
CARRIAGE_PHOTO = "/scenes/train-carriage-premium-v2.jpg"
TERMINAL_SHA = "428e5f9dbcca0f19e8fcedc540a9715362bc55b9b2e51e31d39a4659133f31e1"
OVERVIEW_SHA = "0cc4d2fc02d402b2f5b215711e72d7d93635e889064891bf42477d42e063a19d"
PROJECTS = ("chromium", "mobile-chromium")
phase = sys.argv[1]
assert phase in ("baseline", "candidate")
out = Path(os.environ["RUNNER_TEMP"]) / "frozen-display-evidence" / phase
out.mkdir(parents=True)
temp = Path(os.environ["RUNNER_TEMP"]) / f"browser-{phase}"
temp.mkdir()
cases = [(project, *ARRIVALS) for project in PROJECTS]
if phase == "candidate":
    cases.extend((project, *SECURITY_RECHECK) for project in PROJECTS)
    cases.extend((project, *ELEVATOR) for project in PROJECTS)
    cases.extend((project, *GATE_BRIDGE) for project in PROJECTS)
    cases.extend((project, *APRON) for project in PROJECTS)
    cases.extend((project, *RECEPTION) for project in PROJECTS)
    cases.extend((project, *ULTRASOUND) for project in PROJECTS)
    cases.extend((project, *RADIOLOGY) for project in PROJECTS)
    cases.append(("mobile-chromium", *HATCH))
    cases.append(("chromium", *PACK_CARRIAGE))
    cases.append(("chromium", *BUS_PLATFORM))
    cases.append(("chromium", *STREET_TRANSIT))
    cases.append(("mobile-chromium", *NARROW))
    cases.extend((project, *journey) for project in PROJECTS
                 for journey in (OVERVIEW, DISTRICT_ZONES, TERMINAL, OFFICE, BAGGAGE, CHECKIN, SECURITY, MINIMAP, BATTERY_PORTALS))
    placement = "e2e/label-zoom-retention.spec.ts"
    cases.extend((project, placement, title) for project in PROJECTS for title in (
        "oak-tree fit fills safe slots and round-trips the exact label layout",
        "ordinary scenes hide the progress hint while the canvas counts only the current crop"))
    cases.extend(("chromium", placement, title) for title in (
        "zooming back out in the apartment keeps readable words in their clear slots",
        "continuous zoom retains grounded labels and their object-relative slots"))
    cases.extend((project, "e2e/world.spec.ts", title) for project, title in (
        ("chromium", "five authored LOD bands use spare space and remain readable while zooming"),
        ("mobile-chromium", "mobile viewport exposes touch-safe labels and hotspots"),
        ("mobile-chromium", "portrait bilingual apartment returns keyboard focus from living room to the apartment word")))
    cases.extend((project, "e2e/semantic-density.spec.ts",
                  "zooming the city artwork keeps its word labels at their original reading size") for project in PROJECTS)
project_filter = os.environ["TEST_PROJECT"]
if project_filter not in PROJECTS:
    raise ValueError("Unknown project")
cases = [case for case in cases if case[0] == project_filter]


def visit(suite):
    yield from suite.get("specs", [])
    for child in suite.get("suites", []):
        yield from visit(child)


def inventory(scene_id, asset, photo_sha, source_sha, count, *, revised_density=None):
    root = Path("dist/client")
    photo = root / asset.lstrip("/")
    relative = Path("data/scenes") / f"{scene_id}.json"
    scene_file = root / relative
    baseline_file = (scene_file if phase == "baseline"
                     else Path(os.environ["RUNNER_TEMP"]) / "frozen/dist/client" / relative)
    original = baseline_file.read_bytes()
    if hashlib.sha256(photo.read_bytes()).hexdigest() != photo_sha or hashlib.sha256(original).hexdigest() != source_sha:
        raise ValueError(f"The {scene_id} photograph or original vocabulary differs from the frozen input")
    scene = json.loads(scene_file.read_bytes())
    labels = scene["labels"]
    index = scene.get("relatedWords", [])
    previous = json.loads(original)
    originals = {entry["id"]: (entry["word"], entry["translation"], entry.get("lexemeId"))
                 for entry in previous["labels"] + previous.get("relatedWords", [])}
    current = {entry["id"]: (entry["word"], entry["translation"], entry.get("lexemeId")) for entry in labels + index}
    if len(labels) + len(index) != count or len(originals) != count or originals.keys() != current.keys():
        raise ValueError(f"The {count} original vocabulary IDs must each appear once in {scene_id}")
    if any(not word.strip() or not translation.strip() for word, translation, _ in current.values()):
        raise ValueError(f"A bilingual entry lost its wording in {scene_id}")
    if revised_density is None and originals != current:
        raise ValueError(f"The bilingual entries or dictionary links changed in {scene_id}")
    if phase == "candidate" and revised_density is not None and (len(labels), len(index)) != revised_density:
        raise ValueError(f"The calibrated photograph and index counts differ in {scene_id}")
    renamed = {key: {"original": originals[key][:2], "current": value[:2]}
               for key, value in current.items() if originals[key][:2] != value[:2]}
    if renamed or any(current[key][2] != value[2] for key, value in originals.items()):
        raise ValueError(f"Unexpected change to bilingual vocabulary or lexeme links in {scene_id}")
    coordinates = Counter((entry["x"], entry["y"]) for entry in labels)
    shared = sum(count > 1 for count in coordinates.values())
    if phase == "candidate" and (shared or any({"x", "y", "priority"} & entry.keys() for entry in index)):
        raise ValueError(f"{scene_id} has shared coordinates or a spatial field on a related word")
    return {"photoSha256": photo_sha, "sceneSha256": hashlib.sha256(scene_file.read_bytes()).hexdigest(),
            "photoWords": len(labels), "indexWords": len(index), "renamedEntries": renamed,
            "sharedCoordinates": shared, "linkedPhotoWords": sum(bool(entry.get("lexemeId")) for entry in labels)}


def keep_attachments(items, prefix):
    names, observations, images = [], {}, {}
    for item in items:
        name, mime = item["name"], item["contentType"]
        if not re.fullmatch(r"[a-zA-Z0-9_ -]+", name) or mime not in ("application/json", "image/png"):
            continue
        if "body" in item:
            data = base64.b64decode(item["body"], validate=True)
        else:
            source = Path(item["path"]).resolve()
            if not source.is_relative_to(temp / "test-results"):
                raise ValueError("Unexpected attachment location")
            data = source.read_bytes()
        if mime == "application/json":
            observations.setdefault(name, []).append(json.loads(data))
            extension = "json"
        else:
            if not data.startswith(b"\x89PNG\r\n\x1a\n"):
                raise ValueError("Invalid PNG attachment")
            images[name] = struct.unpack(">II", data[16:24])
            extension = "png"
        names.append(name)
        filename = name.replace(" ", "_")
        (out / f"{prefix}-{filename}-{names.count(name)}.{extension}").write_bytes(data)
    return names, observations, images


def narrow_reading(observed, images, result):
    entries = observed.get("bilingual-roof-reading", [])
    if len(entries) != 1 or not all(name in images for name in ("bilingual-roof-before-tap", "bilingual-roof-card")):
        return False
    reading = entries[0]
    point = reading.get("point", {})
    if (reading.get("scene") != "urban-services" or point.get("visible") is not True
            or not all(isinstance(point.get(axis), (int, float)) and 0 <= point[axis] < limit
                       for axis, limit in (("x", 385), ("y", 705)))):
        return False
    return (result["status"] == "passed" and not result["errors"]
            and reading.get("word") == "terminal roof" and reading.get("meaning") == "航站楼屋顶")


def overview_reading(observed, images, result):
    entries = observed.get("terminal-roof-geometry", [])
    if len(entries) != 1 or "terminal-roof-view" not in images:
        return False
    reading = entries[0]
    if reading.get("word") != "terminal roof" or reading.get("sha256") != OVERVIEW_SHA or reading.get("visible") is not True:
        return False
    dots = observed.get("terminal-roof-dot-geometry", [])
    return (result["status"] == "passed" and not result["errors"] and reading.get("inside") is True
            and len(dots) == 1 and dots[0].get("dotExposed") is True
            and all(name in images for name in ("terminal-roof-painted-card", "terminal-roof-dot-card",
                                                "silver-roof-reading", "silver-roof-after-airport",
                                                "urban-services-related-seal")))


def terminal_readings(observed, images, result):
    for word in ("luggage shell", "carousel island"):
        name = word.replace(" ", "-")
        readings = observed.get(name + "-geometry", [])
        if len(readings) != 1 or name + "-view" not in images:
            return False
        reading = readings[0]
        if reading.get("word") != word or reading.get("sha256") != TERMINAL_SHA or reading.get("visible") is not True:
            return False
        dots = observed.get(name + "-dot-geometry", [])
        if (reading.get("inside") is not True or len(dots) != 1 or dots[0].get("dotExposed") is not True
                or not all(name + suffix in images for suffix in ("-dot-card", "-painted-card", "-photo-reading"))):
            return False
    return (result["status"] == "passed" and not result["errors"]
            and all(name in images for name in ("returned-terminal-shell-reading", "returned-terminal-suitcase-lining")))


def photographed_word(observed, images, name, scene, photo, coordinates, card):
    entries = observed.get(name + "-result", [])
    if len(entries) != 1 or images.get(name) != (1440, 900):
        return False
    reading = entries[0]
    if not {"point", "word", "meaning"} <= reading.keys():
        return False
    point = reading["point"]
    return (reading.get("scene") == scene and reading.get("photo") == photo
            and (reading.get("x"), reading.get("y")) == coordinates
            and (reading["word"], reading["meaning"]) == card
            and point.get("visible") is True
            and all(isinstance(point.get(axis), (int, float)) and 0 <= point[axis] < limit
                    for axis, limit in (("x", 1440), ("y", 900))))


def street_transit_readings(observed, images, result):
    for visits, scene, photo, coordinates, card in (
        (("street-arrival", "street-return"), "city-street", STREET_PHOTO, (361, 422), ("column shaft", "柱身")),
        (("transit-arrival", "transit-reentry"), "transit-hub", TRANSIT_PHOTO, (1051, 510), ("escalator side panel", "扶梯侧板")),
    ):
        for visit in visits:
            if not photographed_word(observed, images, visit, scene, photo, coordinates, card):
                return False
    return images.get("pediment-search-card") == (1440, 900) and result["status"] == "passed" and not result["errors"]


def photo_and_index_readings(observed, images, result, cards, indexed_word, indexed_meaning, index_scene):
    for word, meaning, scene, photo, point in cards:
        if not photographed_word(observed, images, word.replace(" ", "-"), scene, photo, point, (word, meaning)):
            return False
    name = indexed_word.replace(" ", "-") + "-index"
    entries = observed.get(name + "-result", [])
    if len(entries) != 1 or images.get(name) != (1440, 900):
        return False
    reading = entries[0]
    before, after = reading.get("before"), reading.get("after")
    if (reading.get("scene") != index_scene or not all(isinstance(v, str) and v for v in (before, after))
            or type(reading.get("paintedMarkers")) is not int):
        return False
    if index_scene == "battery" and (reading.get("word"), reading.get("meaning")) != (indexed_word, indexed_meaning):
        return False
    bilingual = indexed_word + "，" + indexed_meaning
    return (result["status"] == "passed" and not result["errors"]
            and reading.get("indexName") == bilingual + "，图中未标注" and reading.get("related") is True
            and reading["paintedMarkers"] == 0 and before == after)


def indexed_hatch(observed, images, result):
    readings = observed.get("hatch-touch-result", [])
    if (len(readings) != 1 or any(images.get(name) != (1011, 1851) for name in ("hatch-before-touch", "hatch-after-touch"))):
        return False
    reading = readings[0]
    point = reading.get("point", {})
    if (reading.get("photo") != {"x": 1353, "y": 582} or point.get("visible") is not True
            or not all(isinstance(point.get(axis), (int, float)) and 0 <= point[axis] < bound
                       for axis, bound in (("x", 385), ("y", 705))) or "markerBeforeTouch" not in reading):
        return False
    marker = reading["markerBeforeTouch"]
    cards = reading.get("cardsAfterTouch")
    return (result["status"] == "passed" and not result["errors"] and isinstance(marker, dict)
            and marker.get("interactive") is True and cards == [{"word": "equipment hatch", "meaning": "设备舱盖"}])


def radiology_readings(observed, images, result):
    if result["status"] != "passed" or result["errors"]:
        return False
    for word in ("ultrasound cart wheel", "ultrasound monitor", "exam couch cushion"):
        name = word.replace(" ", "-")
        observations = observed.get(name + "-geometry", [])
        if (len(observations) != 1 or observations[0].get("word") != word or observations[0].get("inside") is not True
                or observations[0].get("visible") is not True
                or observations[0].get("sha256") != "b61a9331f765812aabc429d86ea935ba00e947fb86b45e487743a410c01cecc5"
                or name + "-view" not in images or name + "-painted-card" not in images):
            return False
    return all(name in images for name in ("radiology-fit", "radiology-couch-magnified", "hospital-return"))


def ultrasound_journey(observed, images, result, project):
    parent_id = "radiology-suite"
    parent_photo = "/scenes/radiology-suite-premium-v1.jpg"
    child_id = "ultrasound-exam-room"
    child_photo = "/scenes/ultrasound-exam-room-v1.jpg"
    machine = [{"word": "ultrasound machine", "meaning": "超声机"}]
    mobile = project == "mobile-chromium"
    viewport = (385, 705) if mobile else (1440, 900)
    pixels = (1011, 1851) if mobile else (1440, 900)

    def read(stage, photo_point=None):
        rows = observed.get(stage + "-result", [])
        if len(rows) != 1 or images.get(stage) != pixels:
            return {}
        row = rows[0]
        if photo_point is not None:
            point = row.get("point", {})
            if ((row.get("x"), row.get("y")) != photo_point or point.get("visible") is not True
                    or not all(isinstance(value := point.get(axis), (int, float)) and 0 <= value < bound
                               for axis, bound in zip(("x", "y"), viewport))):
                return {}
        return row

    def card_matches(row, scene, photo, cards):
        return row.get("scene") == scene and row.get("photo") == photo and row.get("cards") == cards

    before = read("radiology-machine-before-entering", (652, 612))
    entrance = read("radiology-machine-entrance", (676, 736))
    if (not card_matches(before, parent_id, parent_photo, machine) or entrance.get("sourceScene") != parent_id
            or entrance.get("sourcePhoto") != parent_photo):
        return False
    trackball = read("exam-room-trackball", (617, 393))
    terminal = read("exam-room-at-maximum-zoom")
    maximum, scale = terminal.get("maximumScale"), terminal.get("scale")
    returned = read("radiology-machine-after-return", (652, 612))
    return (result["status"] == "passed" and not result["errors"]
            and entrance.get("entranceCount") == 1 and entrance.get("hitTarget") == child_id
            and card_matches(entrance, child_id, child_photo, [])
            and card_matches(trackball, child_id, child_photo, [{"word": "trackball", "meaning": "轨迹球"}])
            and terminal.get("scene") == child_id and terminal.get("photo") == child_photo
            and terminal.get("semanticState") == "idle" and terminal.get("nextPlane") == "spatial-terminal"
            and isinstance(maximum, (int, float)) and isinstance(scale, (int, float))
            and maximum > 1 and abs(scale - maximum) <= 0.021 and card_matches(returned, parent_id, parent_photo, machine))


def reception_journey(observed, images, result, project):
    mobile = project == "mobile-chromium"
    viewport = (385, 705) if mobile else (1440, 900)
    pixels = (1011, 1851) if mobile else (1440, 900)
    hospital = ("hospital", "/scenes/hospital-atrium-premium-v1.jpg")
    reception = ("hospital-reception", "/scenes/hospital-reception-v1.jpg")
    dialysis = ("hemodialysis-unit", "/scenes/hemodialysis-unit-premium-v1.jpg")

    def reading(stage, coordinates=None):
        rows = observed.get(stage + "-result", [])
        if len(rows) != 1 or images.get(stage) != pixels:
            return {}
        row = rows[0]
        if coordinates is not None:
            point = row.get("point", {})
            if ((row.get("x"), row.get("y")) != coordinates or point.get("visible") is not True
                    or not all(isinstance(value := point.get(axis), (int, float)) and 0 <= value < bound
                               for axis, bound in zip(("x", "y"), viewport))):
                return {}
        return row

    def location(row):
        return row.get("scene"), row.get("photo")

    def entered(row, origin, destination):
        return ((row.get("sourceScene"), row.get("sourcePhoto")) == origin and location(row) == destination
                and row.get("hitTarget") == destination[0] and row.get("entranceCount") == 1 and row.get("cards") == [])

    def card(row, scene, word, meaning):
        return location(row) == scene and row.get("cards") == [{"word": word, "meaning": meaning}]

    first = reading("enter-hospital-reception", (123, 651))
    if (first.get("sourceScene"), first.get("sourcePhoto")) != hospital:
        return False
    bell = reading("reception-service-bell", (134, 664))
    second = reading("enter-hemodialysis-unit", (1391, 526))
    chair = reading("dialysis-reclining-chair", (344, 430))
    terminal = reading("dialysis-maximum-zoom")
    maximum, scale = terminal.get("maximumScale"), terminal.get("scale")
    disease = reading("dialysis-chronic-kidney-disease-index")
    camera = disease.get("cameraBefore")
    back_reception = reading("reception-service-bell-after-return", (134, 664))
    back_hospital = reading("hospital-reception-desk-after-return", (81, 614))
    return (result["status"] == "passed" and not result["errors"] and entered(first, hospital, reception)
            and card(bell, reception, "service bell", "服务铃") and entered(second, reception, dialysis)
            and card(chair, dialysis, "reclining dialysis chair", "透析躺椅")
            and location(terminal) == dialysis and terminal.get("nextPlane") == "spatial-terminal"
            and isinstance(maximum, (int, float)) and isinstance(scale, (int, float))
            and maximum > 1 and abs(maximum - scale) <= 0.05
            and card(disease, dialysis, "chronic kidney disease", "慢性肾脏病")
            and disease.get("markerCount") == 0 and isinstance(camera, str) and bool(camera) and camera == disease.get("cameraAfter")
            and card(back_reception, reception, "service bell", "服务铃") and card(back_hospital, hospital, "reception desk", "接待台"))


def photographed_stage(observed, images, project, stage, point=None):
    viewport = (385, 705) if project == "mobile-chromium" else (1440, 900)
    pixels = (1011, 1851) if project == "mobile-chromium" else (1440, 900)
    rows = observed.get(stage + "-result", [])
    if len(rows) != 1 or images.get(stage) != pixels:
        return {}
    row = rows[0]
    if point is not None:
        touch = row.get("point", {})
        if ((row.get("x"), row.get("y")) != point or touch.get("visible") is not True
                or not all(isinstance(value := touch.get(axis), (int, float)) and 0 <= value < bound
                           for axis, bound in zip(("x", "y"), viewport))):
            return {}
    return row


def apron_journey(observed, images, result, project):
    terminal = ("airport", "/scenes/airport-terminal-premium-v1.jpg")
    apron = ("airport-apron", "/scenes/airport-apron-v1.jpg")
    cart = ("airport-baggage-cart", "/scenes/airport-baggage-cart-v1.jpg")

    def reading(stage, point=None):
        return photographed_stage(observed, images, project, stage, point)

    def location(row):
        return row.get("scene"), row.get("photo")

    def entered(row, origin, destination):
        return ((row.get("sourceScene"), row.get("sourcePhoto")) == origin and location(row) == destination
                and row.get("hitTarget") == destination[0] and row.get("entranceCount") == 1 and row.get("cards") == [])

    def card(row, target, word, translation):
        return location(row) == target and row.get("cards") == [{"word": word, "meaning": translation}]

    first = reading("enter-airport-apron", (885, 457))
    if (first.get("sourceScene"), first.get("sourcePhoto")) != terminal:
        return False
    chock = reading("apron-wheel-chock", (1213, 492))
    second = reading("enter-airport-baggage-cart", (808, 715))
    bag = reading("baggage-cart-first-object", (1155, 475))
    zoom = reading("baggage-cart-maximum-zoom")
    maximum, scale, steps = zoom.get("maximumScale"), zoom.get("scale"), zoom.get("zoomSteps")
    allowance = reading("baggage-cart-related-index")
    camera = allowance.get("cameraBefore")
    back_apron = reading("apron-wheel-chock-after-return", (1213, 492))
    back_terminal = reading("terminal-ground-vehicle-after-return", (1029, 479))
    return (result["status"] == "passed" and not result["errors"] and entered(first, terminal, apron)
            and card(chock, apron, "wheel chock", "轮挡") and entered(second, apron, cart)
            and card(bag, cart, "duffel bag", "旅行袋") and location(zoom) == cart
            and zoom.get("nextPlane") == "spatial-terminal" and zoom.get("dialogs") == 0
            and isinstance(maximum, (int, float)) and isinstance(scale, (int, float)) and maximum > 1
            and abs(maximum - scale) < 0.021 and isinstance(steps, list) and bool(steps)
            and all(isinstance(step, (int, float)) and math.isfinite(step) for step in steps)
            and abs(maximum - steps[-1]) < 0.021
            and card(allowance, cart, "baggage allowance", "行李限额") and allowance.get("markerCount") == 0
            and allowance.get("indexName") == "baggage allowance，行李限额，图中未标注"
            and isinstance(camera, str) and bool(camera) and camera == allowance.get("cameraAfter")
            and card(back_apron, apron, "wheel chock", "轮挡") and card(back_terminal, terminal, "ground vehicle", "地面车辆"))


def gate_bridge_journey(observed, images, result, project):
    airport = ("airport", "/scenes/airport-terminal-premium-v1.jpg")
    security = ("security-checkpoint", "/scenes/airport-security-checkpoint-premium-v1.jpg")
    gate = ("boarding-gate", "/scenes/airport-boarding-gate-premium-v1.jpg")
    bridge = ("passenger-boarding-bridge", "/scenes/airport-boarding-bridge-premium-v1.jpg")
    cabin = ("aircraft-cabin", "/scenes/aircraft-cabin-premium-v1.jpg")
    clock = {"word": "gate wall clock", "meaning": "登机区挂钟"}
    handset = {"word": "emergency phone handset", "meaning": "应急电话听筒"}
    aisle = {"word": "cabin center aisle", "meaning": "客舱中央过道"}

    def visible_scene(stage, point, scene):
        row = photographed_stage(observed, images, project, stage, point)
        if ((row.get("scene"), row.get("photo")) != scene or type(row.get("readable")) is not int
                or row["readable"] <= 0):
            return {}
        return row

    def entered(origin, destination, point):
        row = visible_scene("enter-" + destination[0], point, destination)
        return ((row.get("sourceScene"), row.get("sourcePhoto")) == origin
                and row.get("hitTarget") == destination[0] and row.get("cards") == [])

    def reading(stage, scene, point, card):
        row = visible_scene(stage, point, scene)
        if (row.get("expectedWord"), row.get("expectedMeaning")) != (card["word"], card["meaning"]):
            return None
        return row.get("cards")

    def bilingual_ink(stage, scene, card):
        row = visible_scene(stage + "-bilingual-ink", None, scene)
        return (row.get("painted") is True and row.get("fits") is True
                and (row.get("word"), row.get("translated")) == (card["word"], card["meaning"])
                and all(isinstance(row.get(key), (int, float)) and math.isfinite(row[key])
                        for key in ("inkLeft", "inkRight", "pillWidth", "pillLeft", "canvasWidth"))
                and 0 <= row["inkLeft"] < row["inkRight"] <= row["pillWidth"]
                and 0 <= row["pillLeft"] + row["inkLeft"] < row["pillLeft"] + row["inkRight"] <= row["canvasWidth"])

    gate_entrance = (1425, 221) if phase == "baseline" else (1394, 353)
    if not entered(airport, security, (530, 465)) or not entered(security, gate, gate_entrance):
        return False
    first = reading("gate-clock", gate, (315, 213), clock)
    return (result["status"] == "passed" and not result["errors"] and first == [clock]
            and entered(gate, bridge, (915, 536)) and reading("bridge-handset", bridge, (347, 291), handset) == [handset]
            and entered(bridge, cabin, (756, 325)) and reading("cabin-aisle", cabin, (883, 760), aisle) == [aisle]
            and reading("returned-bridge-handset", bridge, (347, 291), handset) == [handset]
            and reading("returned-gate-clock", gate, (315, 213), clock) == [clock]
            and (project != "mobile-chromium" or all(bilingual_ink(stage, scene, card) for stage, scene, card in (
                ("gate-clock", gate, clock), ("bridge-handset", bridge, handset),
                ("returned-bridge-handset", bridge, handset), ("returned-gate-clock", gate, clock))))
            and visible_scene("returned-airport", None, airport).get("cards") == [])


def elevator_readings(observed, images, result, project):
    size = (1011, 1851) if project == "mobile-chromium" else (1440, 900)
    long_word = "Elevator-car upper-middle raised center"
    long_meaning = "电梯轿厢上中排按钮凸面"
    short_word = "Elevator-car center button"
    short_meaning = "电梯轿厢中排按钮"

    def stage(name):
        values = observed.get(name + "-result", [])
        return values[0] if len(values) == 1 and isinstance(values[0], dict) and images.get(name) == size else {}

    def words(reading):
        runs = reading.get("runs", [])
        english = " ".join(row["text"] for row in runs if not re.search("[\u3400-\u9fff]", row["text"]))
        chinese = "".join(row["text"] for row in runs if re.search("[\u3400-\u9fff]", row["text"]))
        return english, chinese

    for name, text, meaning, count in (
            ("long-button", long_word, long_meaning, 2), ("long-button-english", long_word, "", 1),
            ("long-button-restored", long_word, long_meaning, 2), ("short-button", short_word, short_meaning, 1)):
        reading = stage(name)
        if (words(reading) != (text, meaning) or reading.get("rows") != count or reading.get("readable") is not True
                or (count == 2 and reading.get("cornerRadius") != 5)
                or any(not re.search(r"(?:^| )10\.5px ", run["font"]) for run in reading["runs"])
                or any(run.get("clipped") is not False or run.get("overlaid") != [] or run.get("coveredBy") != []
                       for run in reading["runs"])):
            return False
    for name, word, meaning in (("long-button", long_word, long_meaning), ("short-button", short_word, short_meaning)):
        tapped = stage(name + "-photo")
        if tapped.get("point", {}).get("visible") is not True or tapped.get("actual") != [{"word": word, "meaning": meaning}]:
            return False
    return result["status"] == "passed" and not result["errors"]


def checkpoint_readings(observed, images, result, project):
    screenshot = (1011, 1851) if project == "mobile-chromium" else (1440, 900)
    viewport = (385, 705) if project == "mobile-chromium" else screenshot
    baseline = phase == "baseline"

    def stage(name):
        records = observed.get(name + "-result", [])
        return records[0] if len(records) == 1 and images.get(name) == screenshot else {}

    wrong_taps = 0
    for prefix, scene, word, meaning, previous, corrected in (
            ("scanner-operator-monitor", "carry-on-baggage-scanner", "operator monitor", "操作员显示器", (230, 370), (232, 438)),
            ("checkpoint-scanner-vent", "security-checkpoint", "scanner vent", "扫描器通风口", (690, 239), (626, 228))):
        anchor = stage(prefix + "-anchor")
        dot = anchor.get("dot", {})
        position = previous if baseline else corrected
        if (anchor.get("word") != word or anchor.get("meaning") != meaning or anchor.get("inside") is not (not baseline)
                or dot.get("anchorVisible") is not True
                or not all(isinstance(value := dot.get(axis), (float, int)) and abs(value - expected) < 1
                           for axis, expected in zip(("photoX", "photoY"), position))):
            return False
        photo = stage(prefix + "-photo")
        pixel = photo.get("pixel", {})
        expected_card = {"word": word, "meaning": meaning}
        if (photo.get("scene") != scene or photo.get("expected") != expected_card or photo.get("point") != list(corrected)
                or pixel.get("visible") is not True or not isinstance(photo.get("actual"), list)
                or not all(isinstance(value := pixel.get(axis), (int, float)) and 0 <= value < bound
                           for axis, bound in zip(("x", "y"), viewport))):
            return False
        if photo["actual"] != [expected_card]:
            wrong_taps += 1
    handle = stage("scanner-drawer-handle-index")
    if baseline:
        return (result["status"] == "failed" and bool(result["errors"]) and wrong_taps > 0 and handle.get("note") is False
                and isinstance(handle.get("painted"), int) and handle["painted"] > 0)
    return (result["status"] == "passed" and not result["errors"] and wrong_taps == 0
            and handle == {"note": True, "painted": 0, "sameCamera": True})


def arrivals_readings(observed, images, result, project):
    mobile = project == "mobile-chromium"
    viewport = (412, 839) if mobile else (1440, 900)
    ratio = 2.625 if mobile else 1
    claim = "/scenes/baggage-claim-premium-v1.jpg"
    hall = "/scenes/airport-customs-hall-premium-v1.jpg"
    examination = "/scenes/customs-baggage-examination-premium-v1.jpg"

    def screenshot(name):
        size = images.get(name, ())
        return len(size) == 2 and all(math.floor(css * ratio) <= px <= math.ceil(css * ratio)
                                      for css, px in zip(viewport, size))

    def observed_point(name, source, asset, coords):
        rows = observed.get(name, [])
        if len(rows) != 1:
            return {}
        row = rows[0]
        point = row.get("screen", {})
        if (row.get(source) != asset or (row.get("x"), row.get("y")) != coords or point.get("visible") is not True
                or not all(isinstance(v := point.get(axis), (int, float)) and 0 <= v < bound
                           for axis, bound in zip(("x", "y"), viewport))):
            return {}
        return row

    def read(stage, asset, coords):
        if not screenshot(stage + "-before") or not screenshot(stage + "-result"):
            return {}
        row = observed_point(stage + "-reading", "photo", asset, coords)
        try:
            scale = float(row.get("scale"))
        except (TypeError, ValueError):
            return {}
        if not math.isfinite(scale) or scale <= 0 or not all(isinstance(row.get(key), list) for key in ("card", "meaning")):
            return {}
        return row

    first = read("silver-suitcase-arrival", claim, (420, 377))
    if phase == "baseline":
        errors = result["errors"]
        return (bool(first) and first["card"] != ["silver suitcase"] and result["status"] == "failed"
                and len(errors) == 1 and "clicking the photographed silver suitcase at (420, 377) opens its word card"
                in errors[0].get("message", "") and not any(name.endswith("-gesture") for name in observed))

    def matches(row, word, meaning):
        return row.get("card") == [word] and row.get("meaning") == [meaning]

    if result["status"] != "passed" or result["errors"] or not matches(first, "silver suitcase", "银色行李箱"):
        return False
    for stage, photo, coords, word, meaning in (
            ("empty-suitcase-arrival", examination, (680, 407), "empty suitcase", "空行李箱"),
            ("empty-suitcase-magnified", examination, (680, 407), "empty suitcase", "空行李箱"),
            ("customs-scale-return", hall, (1450, 658), "luggage scale platform", "行李秤台面"),
            ("silver-suitcase-return", claim, (420, 377), "silver suitcase", "银色行李箱")):
        row = read(stage, photo, coords)
        if not matches(row, word, meaning) or (stage == "empty-suitcase-magnified" and float(row["scale"]) < 3.15):
            return False
    for name, asset, coords, destination, same_scene in (
            ("claim-arrivals-doors", claim, (1311, 222), "airport-customs-hall", False),
            ("customs-scanner-panel", hall, (616, 373), "customs-baggage-examination", False),
            ("empty-suitcase-lining", examination, (680, 407), "customs-baggage-examination", True),
            ("customs-green-floor-stripe", hall, (707, 648), "airport-customs-hall", True)):
        gesture = observed_point(name + "-gesture", "asset", asset, coords)
        scale = gesture.get("scale")
        if (gesture.get("scene") != destination or not screenshot(name + "-end") or
                not isinstance(scale, (int, float)) or not math.isfinite(scale) or scale <= 0 or (same_scene and scale < 3.15)):
            return False
    return screenshot("examination-zipper-slider-index") and screenshot("airport-return")


scenes = {
    "city-street": inventory("city-street", STREET_PHOTO, "e280b0047e7bf0dbcf7f1ff392c38d5b88f06e11bb6304f3d998f47f37438fdf",
                             "c7a161b33a84d256719168a40eff7c84b096be98ab8d610e485686182fe7965b", 179),
    "transit-hub": inventory("transit-hub", TRANSIT_PHOTO, "0404f4a4fcfef1cba37b54231530085b708e498b1e21dd94e5585477f68652f9",
                             "c737033542f712314d9fc0f3b0dc474370fe540a930c46fed24e694cb39bd199", 175),
    "electric-bus": inventory("electric-bus", BUS_PHOTO, "71fd16eaad65c46a9aa9ea0c85cb87b788337e44c57b76f0365449dda38a9a63",
                              "bb299fdb00a2d539d7d7cbf252ba89cc19afeb58a0d7fc16dd4ecc78eba33f03", 85),
    "railway-platform": inventory("railway-platform", PLATFORM_PHOTO, "85250ba12bfa202f5f9d43b690d44d32118647620f0fe1c39ce3830baa682fb0",
                                  "ec946bbe2aeb59278e0f8decb7b78f6b3a8d20ce20f33e2fcf0002bd1a798727", 126),
    "battery": inventory("battery", BATTERY_PHOTO, "497ca59f0582e79f6a3cc1c143e23bd3d3c925dc306e0ed631edf3f23cf7e2b1",
                         "a3dbef0265f45da5cf1b2e35edbc4dedfef78d0055524644b054ec8da81a3dfa", 90),
    "train-carriage": inventory("train-carriage", CARRIAGE_PHOTO, "d1498a2fdee076830e331bd915c841763f122332116f2bc52fa173a28afd6148",
                               "c3eeb913e647bcabce72d92bec8aad6dd06f53f2b9b856e75658f745b2dedefc", 100),
    "boarding-gate": inventory("boarding-gate", "/scenes/airport-boarding-gate-premium-v1.jpg",
                               "12c9298681df0b7fa1f282fab91ba9af5f05f5a9ddcc16a3b51a5b9e9765436b",
                               "4e877e4aff08185eb75a2d26d37d903679068c0574efa30f0e9fe4d4cd5a00c8", 120, revised_density=(79, 41)),
    "passenger-boarding-bridge": inventory("passenger-boarding-bridge", "/scenes/airport-boarding-bridge-premium-v1.jpg",
                                          "f2d8b7c4fde68f8c8abf1b05d708536bd956a64e892ffa620dd9732b80d52835",
                                          "699890eb7e8dd367811346d5b4bbf08c5b16ba10c88d3acc18c3abf400cc9d91", 150, revised_density=(110, 40)),
}
selection = temp / "cases.txt"
selection.write_text("".join(f"[{p}] > {f} > {title}\n" for p, f, title in cases))
reporter = temp / "results.json"
with (temp / "command.log").open("wb") as log:
    code = subprocess.run([
        "./node_modules/.bin/playwright", "test", "--test-list", str(selection),
        "--workers=1", "--retries=0", "--reporter=json", "--output", str(temp / "test-results"),
    ], env={**os.environ, "PLAYWRIGHT_JSON_OUTPUT_FILE": str(reporter)}, stdout=log, stderr=subprocess.STDOUT).returncode

subprocess.run(["openssl", "cms", "-encrypt", "-binary", "-aes-256-cbc", "-outform", "DER",
                "-in", str(reporter), "-out", str(out / f"playwright-{project_filter}.json.cms"),
                str(Path(__file__).with_name("evidence-recipient.crt"))], check=True)
rows, seen = [], []
report = json.loads(reporter.read_bytes())
for spec in visit(report):
    for test in spec["tests"]:
        project, title = test["projectName"], spec["title"]
        case = project, spec["file"], title
        seen.append(case)
        attempts = test["results"]
        row = {"project": project, "title": title, "attempts": len(attempts), "accepted": False}
        rows.append(row)
        if case not in cases or len(attempts) != 1 or attempts[0]["retry"] != 0:
            continue
        result = attempts[0]
        names, observed, images = keep_attachments(result["attachments"], f"{project}-{len(rows)}")
        errors = result["errors"]
        source_lines = [{"file": Path(location["file"]).name, "line": location.get("line")}
                        for error in errors if (location := error.get("location"))
                        and Path(location.get("file", "")).name == Path(case[1]).name]
        row.update(status=result["status"], errorCount=len(errors),
                   assertionLocations=source_lines, attachments=names, imageSizes=images)
        passed = result["status"] == "passed" and not errors
        if title == ARRIVALS[1]:
            row["accepted"] = arrivals_readings(observed, images, result, project)
            continue
        if title == SECURITY_RECHECK[1]:
            row["accepted"] = checkpoint_readings(observed, images, result, project)
            continue
        if title == ELEVATOR[1]:
            row["accepted"] = elevator_readings(observed, images, result, project)
            continue
        if title == GATE_BRIDGE[1]:
            row["accepted"] = gate_bridge_journey(observed, images, result, project)
            continue
        if title == APRON[1]:
            row["accepted"] = apron_journey(observed, images, result, project)
            continue
        if title == RECEPTION[1]:
            row["accepted"] = reception_journey(observed, images, result, project)
            continue
        if title == ULTRASOUND[1]:
            row["accepted"] = ultrasound_journey(observed, images, result, project)
            continue
        if title == RADIOLOGY[1]:
            row["accepted"] = phase == "candidate" and radiology_readings(observed, images, result)
            continue
        if title == HATCH[1]:
            row["accepted"] = indexed_hatch(observed, images, result)
            continue
        if title == BUS_PLATFORM[1]:
            cards = (("seat upholstery", "座椅面料", "electric-bus", BUS_PHOTO, (777, 465)),
                     ("tactile tile", "盲道砖", "railway-platform", PLATFORM_PHOTO, (743, 839)))
            row["accepted"] = photo_and_index_readings(observed, images, result, cards, "emergency hammer", "安全锤", "electric-bus")
            continue
        if title == PACK_CARRIAGE[1]:
            cards = (("mounting hole", "安装孔", "battery", BATTERY_PHOTO, (816, 797)),
                     ("equipment hatch", "设备舱盖", "train-carriage", CARRIAGE_PHOTO, (1353, 582)))
            row["accepted"] = photo_and_index_readings(observed, images, result, cards, "lid hinge", "上盖铰链", "battery")
            continue
        if title == STREET_TRANSIT[1]:
            row["accepted"] = street_transit_readings(observed, images, result)
            continue
        if title == NARROW[1]:
            row["accepted"] = narrow_reading(observed, images, result)
            continue
        if title == OVERVIEW[1]:
            row["accepted"] = overview_reading(observed, images, result)
            continue
        if title == TERMINAL[1]:
            row["accepted"] = terminal_readings(observed, images, result)
            continue
        if title == OFFICE[1] and phase == "candidate" and passed:
            office = observed.get("office-return-words", [])
            row["accepted"] = (len(office) == 1 and bool(office[0]["returnedIds"]) and office[0]["foreignIds"] == []
                               and office[0]["cameraLensPinned"] is False and "office-atrium-return" in images)
            continue
        if title != MINIMAP[1]:
            row["accepted"] = phase == "candidate" and passed
            continue
        entries = observed.get("minimap-destination", [])
        if len(entries) != 1 or not isinstance(entries[0], dict):
            continue
        reading = entries[0]
        if not all(isinstance(reading.get(k), (int, float)) and math.isfinite(reading[k]) for k in ("x", "y")):
            continue
        row["click"] = {k: reading.get(k) for k in ("x", "y", "destination")}
        row["accepted"] = phase == "candidate" and passed and row["click"]["destination"] == "apartment"

accepted = (code == (1 if phase == "baseline" else 0) and not report.get("errors")
            and Counter(seen) == Counter(cases) and all(row["accepted"] for row in rows))
(out / f"result-{project_filter}.json").write_text(json.dumps({"phase": phase, "project": project_filter, "exit": code, "accepted": accepted,
                                           "scenes": scenes,
                                           "reportSha256": hashlib.sha256(reporter.read_bytes()).hexdigest(),
                                           "cases": rows}, indent=2) + "\n")
sys.exit(0 if accepted else 1)
