/**
 * geo.js — Exact 1:1 Meter <-> WGS84 GPS & 2D Geometry Utilities
 * Driven purely by calibration parameters in data/site-master.json.
 */

export function createGeo(cal) {
  function metersToGps(xm, ym) {
    const px = xm / cal.mPerPxX;
    const py = ym / cal.mPerPxY;
    const lonSec = 6.0 + (px - cal.x0Lon6Px) / cal.pxPerArcsecLon;
    const latSec = 39.0 - (py - cal.y0Lat39Px) / cal.pxPerArcsecLat;
    const lat = 17 + 34 / 60 + latSec / 3600;
    const lon = 103 + 25 / 60 + lonSec / 3600;
    const dms = `17°34'${latSec.toFixed(2).padStart(5, '0')}"N, 103°25'${lonSec.toFixed(2).padStart(5, '0')}"E`;
    return { lat, lon, latSec, lonSec, dms };
  }

  function gpsToMeters(latSec, lonSec) {
    const px = cal.x0Lon6Px + (lonSec - 6.0) * cal.pxPerArcsecLon;
    const py = cal.y0Lat39Px - (latSec - 39.0) * cal.pxPerArcsecLat;
    return [px * cal.mPerPxX, py * cal.mPerPxY];
  }

  function polygonArea(coords) {
    let sum = 0;
    for (let i = 0; i < coords.length; i++) {
      const [x1, y1] = coords[i];
      const [x2, y2] = coords[(i + 1) % coords.length];
      sum += x1 * y2 - x2 * y1;
    }
    return Math.abs(sum) / 2;
  }

  function polylineLength(coords) {
    let len = 0;
    for (let i = 0; i < coords.length - 1; i++) {
      len += Math.hypot(coords[i + 1][0] - coords[i][0], coords[i + 1][1] - coords[i][1]);
    }
    return len;
  }

  function polygonPerimeter(coords) {
    let len = 0;
    for (let i = 0; i < coords.length; i++) {
      const nxt = coords[(i + 1) % coords.length];
      len += Math.hypot(nxt[0] - coords[i][0], nxt[1] - coords[i][1]);
    }
    return len;
  }

  function centroid(coords) {
    const n = coords.length || 1;
    const sx = coords.reduce((a, p) => a + p[0], 0);
    const sy = coords.reduce((a, p) => a + p[1], 0);
    return [sx / n, sy / n];
  }

  function bbox(coords) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [x, y] of coords) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    return { minX, minY, maxX, maxY, w: maxX - minX, h: maxY - minY };
  }

  function pointInPoly(x, y, poly) {
    let inside = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      const hit = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
      if (hit) inside = !inside;
    }
    return inside;
  }

  function sqmToThaiRai(sqm) {
    const totalWah = sqm / 4;
    const rai = Math.floor(totalWah / 400);
    const rem1 = totalWah - rai * 400;
    const ngan = Math.floor(rem1 / 100);
    const wah = Math.round(rem1 - ngan * 100);
    return `${rai} ไร่ ${ngan} งาน ${wah} ตร.ว.`;
  }

  return {
    metersToGps,
    gpsToMeters,
    polygonArea,
    polylineLength,
    polygonPerimeter,
    centroid,
    bbox,
    pointInPoly,
    sqmToThaiRai
  };
}
