import { readFile } from "node:fs/promises";

/** The authoring file stores each word beside its zone and its region on the final photograph. */
export async function loadReviewedPhotoScene(sceneId) {
  const source = new URL(`./reviewed-scenes/${sceneId}.json`, import.meta.url);
  const { scene, zones, anchors, anchorAudit, portals, index } = JSON.parse(await readFile(source, "utf8"));
  const detailZones = zones.map(({ key, ...zone }) => ({
    id: `${sceneId}-zone-${key}`,
    ...zone,
    labelIds: [],
  }));
  const zonesByKey = new Map(zones.map(({ key }, i) => [key, detailZones[i]]));
  const labels = [];
  const visualRegions = [];

  for (const { key, zone, region, semanticRealmId, ...label } of anchors) {
    const id = `${sceneId}-${key}`;
    const sourceVisualRegion = `${sceneId}-region-${key}`;
    const detailZone = zonesByKey.get(zone);
    if (!detailZone) throw new Error(`${id} references unknown detail zone ${zone}`);
    detailZone.labelIds.push(id);
    visualRegions.push({ id: sourceVisualRegion, ...region });
    labels.push({ id, ...label, sourceVisualRegion, ...(semanticRealmId && { semanticRealmId }) });
  }
  const relatedWords = index.map(({ key, ...word }) => ({ id: `${sceneId}-${key}`, ...word }));
  const entrances = portals.map(({ regionDescription, ...portal }) => {
    if (regionDescription) {
      const { sourceVisualRegion: id, x, y, width, height } = portal;
      visualRegions.push({ id, description: regionDescription, kind: "object", x, y, width, height });
    }
    return portal;
  });
  return { ...scene, visualRegions, detailZones, anchorAudit, labels, portals: entrances, relatedWords };
}
