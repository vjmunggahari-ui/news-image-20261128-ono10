// news-image-20261128 — Saturday 28 November 2026, the world in one image.
// A broadsheet front page drawn from scratch in pure Node 22 stdlib.
// Writes exactly one file: $MAKEFUN_OUTPUT_DIR/entry.png (1024x1024 PNG).
// No network, no file reads, no randomness, no clock: two runs are byte-identical.
// Read-back self-check: PNG signature + IHDR dims + sha256 pin + byte-length pin.
import { createHash } from "node:crypto";
import { deflateSync } from "node:zlib";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const W = 1024;
const H = 1024;

// ---- pinned self-check values (filled after the first run, see run log) ----
const EXPECTED_SHA256 = "0cf0f1d07347ee226844454d03f07012cebcff5ecfd2644ef77fe81cae4a584c";
const EXPECTED_BYTES = 44006;

// ---- palette ----
const PAPER = [247, 243, 232];
const INK = [20, 20, 20];
const NAVY = [20, 33, 61];
const NAVY2 = [27, 45, 82];
const RED = [180, 35, 24];
const GOLD = [201, 162, 39];
const CARD = [255, 253, 245];
const LINE = [200, 192, 170];
const GREY = [90, 90, 86];
const WHITE = [255, 255, 255];

// ---- canvas: raw RGB buffer ----
const px = new Uint8Array(W * H * 3);
function fill(c: number[]) {
  for (let i = 0; i < W * H; i++) {
    px[i * 3] = c[0]; px[i * 3 + 1] = c[1]; px[i * 3 + 2] = c[2];
  }
}
function setPix(x: number, y: number, c: number[]) {
  if (x < 0 || y < 0 || x >= W || y >= H) return;
  const i = (y * W + x) * 3;
  px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
}
function rect(x: number, y: number, w: number, h: number, c: number[]) {
  const x0 = Math.max(0, Math.floor(x)), y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w)), y1 = Math.min(H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) {
      const i = (yy * W + xx) * 3;
      px[i] = c[0]; px[i + 1] = c[1]; px[i + 2] = c[2];
    }
  }
}
function hline(x: number, y: number, w: number, c: number[]) { rect(x, y, w, 1, c); }
function vline(x: number, y: number, h: number, c: number[]) { rect(x, y, 1, h, c); }
function circle(cx: number, cy: number, r: number, c: number[]) {
  const r2 = r * r;
  for (let yy = Math.floor(cy - r); yy <= Math.ceil(cy + r); yy++) {
    for (let xx = Math.floor(cx - r); xx <= Math.ceil(cx + r); xx++) {
      const dx = xx - cx, dy = yy - cy;
      if (dx * dx + dy * dy <= r2) setPix(xx, yy, c);
    }
  }
}
function ring(cx: number, cy: number, r: number, t: number, c: number[]) {
  for (let a = 0; a < 360; a += 2) {
    const rad = (a * Math.PI) / 180;
    for (let k = 0; k < t; k++) {
      setPix(Math.round(cx + (r + k) * Math.cos(rad)), Math.round(cy + (r + k) * Math.sin(rad)), c);
    }
  }
}
// filled triangle via scanline fill
function tri(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: number[]) {
  const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
  const maxY = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)));
  for (let y = minY; y <= maxY; y++) {
    const xs: number[] = [];
    const edges = [[x0, y0, x1, y1], [x1, y1, x2, y2], [x2, y2, x0, y0]];
    for (const [ax, ay, bx, by] of edges) {
      if ((ay <= y && by > y) || (by <= y && ay > y)) {
        xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
      }
    }
    if (xs.length >= 2) {
      const lo = Math.max(0, Math.floor(Math.min(...xs)));
      const hi = Math.min(W - 1, Math.ceil(Math.max(...xs)));
      for (let x = lo; x <= hi; x++) setPix(x, y, c);
    }
  }
}
// Bresenham line with thickness
function line(x0: number, y0: number, x1: number, y1: number, c: number[], t = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx - dy, x = x0, y = y0;
  const half = Math.floor(t / 2);
  for (let guard = 0; guard < 4000; guard++) {
    for (let a = -half; a <= half; a++) for (let b = -half; b <= half; b++) setPix(x + a, y + b, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
}
// filled polygon (flat-shaded, scanline)
function poly(points: number[][], c: number[]) {
  if (points.length < 3) return;
  let minY = H, maxY = 0;
  for (const [, y] of points) { minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(H - 1, Math.ceil(maxY)); y++) {
    const xs: number[] = [];
    for (let i = 0; i < points.length; i++) {
      const [ax, ay] = points[i], [bx, by] = points[(i + 1) % points.length];
      if ((ay <= y && by > y) || (by <= y && ay > y)) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const lo = Math.max(0, Math.floor(xs[k])), hi = Math.min(W - 1, Math.ceil(xs[k + 1]));
      for (let x = lo; x <= hi; x++) setPix(x, y, c);
    }
  }
}

// ---- 5x7 bitmap font: each glyph = 7 rows of 5 bits (bit 4 = leftmost pixel) ----
const FONT: Record<string, number[]> = {
  A: [0x0e, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  B: [0x1e, 0x11, 0x11, 0x1e, 0x11, 0x11, 0x1e],
  C: [0x0e, 0x11, 0x10, 0x10, 0x10, 0x11, 0x0e],
  D: [0x1e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x1e],
  E: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x1f],
  F: [0x1f, 0x10, 0x10, 0x1e, 0x10, 0x10, 0x10],
  G: [0x0e, 0x11, 0x10, 0x17, 0x11, 0x11, 0x0f],
  H: [0x11, 0x11, 0x11, 0x1f, 0x11, 0x11, 0x11],
  I: [0x0e, 0x04, 0x04, 0x04, 0x04, 0x04, 0x0e],
  J: [0x07, 0x02, 0x02, 0x02, 0x02, 0x12, 0x0c],
  K: [0x11, 0x12, 0x14, 0x18, 0x14, 0x12, 0x11],
  L: [0x10, 0x10, 0x10, 0x10, 0x10, 0x10, 0x1f],
  M: [0x11, 0x1b, 0x15, 0x15, 0x11, 0x11, 0x11],
  N: [0x11, 0x19, 0x15, 0x13, 0x11, 0x11, 0x11],
  O: [0x0e, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  P: [0x1e, 0x11, 0x11, 0x1e, 0x10, 0x10, 0x10],
  Q: [0x0e, 0x11, 0x11, 0x11, 0x15, 0x12, 0x0d],
  R: [0x1e, 0x11, 0x11, 0x1e, 0x14, 0x12, 0x11],
  S: [0x0f, 0x10, 0x10, 0x0e, 0x01, 0x01, 0x1e],
  T: [0x1f, 0x04, 0x04, 0x04, 0x04, 0x04, 0x04],
  U: [0x11, 0x11, 0x11, 0x11, 0x11, 0x11, 0x0e],
  V: [0x11, 0x11, 0x11, 0x11, 0x11, 0x0a, 0x04],
  W: [0x11, 0x11, 0x11, 0x15, 0x15, 0x15, 0x0a],
  X: [0x11, 0x11, 0x0a, 0x04, 0x0a, 0x11, 0x11],
  Y: [0x11, 0x11, 0x0a, 0x04, 0x04, 0x04, 0x04],
  Z: [0x1f, 0x01, 0x02, 0x04, 0x08, 0x10, 0x1f],
  "0": [0x0e, 0x11, 0x13, 0x15, 0x19, 0x11, 0x0e],
  "1": [0x04, 0x0c, 0x04, 0x04, 0x04, 0x04, 0x0e],
  "2": [0x0e, 0x11, 0x01, 0x06, 0x08, 0x10, 0x1f],
  "3": [0x1f, 0x02, 0x04, 0x02, 0x01, 0x11, 0x0e],
  "4": [0x02, 0x06, 0x0a, 0x12, 0x1f, 0x02, 0x02],
  "5": [0x1f, 0x10, 0x1e, 0x01, 0x01, 0x11, 0x0e],
  "6": [0x06, 0x08, 0x10, 0x1e, 0x11, 0x11, 0x0e],
  "7": [0x1f, 0x01, 0x02, 0x04, 0x08, 0x08, 0x08],
  "8": [0x0e, 0x11, 0x11, 0x0e, 0x11, 0x11, 0x0e],
  "9": [0x0e, 0x11, 0x11, 0x0f, 0x01, 0x02, 0x0c],
  " ": [0, 0, 0, 0, 0, 0, 0],
  ".": [0, 0, 0, 0, 0, 0x0c, 0x0c],
  ",": [0, 0, 0, 0, 0x0c, 0x04, 0x08],
  ":": [0, 0x0c, 0x0c, 0, 0x0c, 0x0c, 0],
  ";": [0, 0x0c, 0x0c, 0, 0x0c, 0x04, 0x08],
  "!": [0x04, 0x04, 0x04, 0x04, 0x04, 0, 0x04],
  "?": [0x0e, 0x11, 0x01, 0x02, 0x04, 0, 0x04],
  "'": [0x04, 0x04, 0x08, 0, 0, 0, 0],
  '"': [0x0a, 0x0a, 0x0a, 0, 0, 0, 0],
  "-": [0, 0, 0, 0x0e, 0, 0, 0],
  "/": [0x01, 0x02, 0x02, 0x04, 0x08, 0x08, 0x10],
  "(": [0x02, 0x04, 0x08, 0x08, 0x08, 0x04, 0x02],
  ")": [0x08, 0x04, 0x02, 0x02, 0x02, 0x04, 0x08],
  "%": [0x19, 0x1a, 0x02, 0x04, 0x08, 0x0b, 0x13],
  "+": [0, 0x04, 0x04, 0x0e, 0x04, 0x04, 0],
  "=": [0, 0, 0x1f, 0, 0x1f, 0, 0],
  "&": [0x0c, 0x12, 0x14, 0x08, 0x15, 0x12, 0x0d],
  $: [0x04, 0x0f, 0x14, 0x0e, 0x05, 0x1e, 0x04],
  "#": [0x0a, 0x0a, 0x1f, 0x0a, 0x1f, 0x0a, 0x0a],
  "*": [0, 0x15, 0x0e, 0x15, 0, 0, 0],
  "[": [0x0e, 0x08, 0x08, 0x08, 0x08, 0x08, 0x0e],
  "]": [0x0e, 0x02, 0x02, 0x02, 0x02, 0x02, 0x0e],
  _: [0, 0, 0, 0, 0, 0, 0x1f],
  "~": [0, 0, 0x09, 0x16, 0, 0, 0],
  "<": [0x02, 0x04, 0x08, 0x10, 0x08, 0x04, 0x02],
  ">": [0x08, 0x04, 0x02, 0x01, 0x02, 0x04, 0x08],
};

// advance per character at scale s with gap g
function charW(s: number, g: number) { return 5 * s + g; }
function textW(str: string, s: number, g: number) {
  return str.length === 0 ? 0 : str.length * charW(s, g) - g;
}
function drawChar(ch: string, x: number, y: number, s: number, c: number[]) {
  const g = FONT[ch.toUpperCase()] ?? FONT["?"];
  for (let r = 0; r < 7; r++) {
    const row = g[r];
    for (let col = 0; col < 5; col++) {
      if (row & (1 << (4 - col))) rect(x + col * s, y + r * s, s, s, c);
    }
  }
}
// draw one line; returns width drawn. align: "l" | "c" | "r" within [x, x+w)
function drawText(str: string, x: number, y: number, s: number, c: number[], g = 1, align: "l" | "c" | "r" = "l", w = 0) {
  const up = str.toUpperCase();
  let dx = x;
  if (align === "c") dx = x + Math.floor((w - textW(up, s, g)) / 2);
  if (align === "r") dx = x + w - textW(up, s, g);
  for (const ch of up) { drawChar(ch, dx, y, s, c); dx += charW(s, g); }
  return dx - x;
}
// word-wrap to maxChars per line; returns lines (max maxLines, last line gets "..." if cut)
function wrap(str: string, maxChars: number, maxLines = 99): string[] {
  const words = str.toUpperCase().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let cur = "";
  for (const wd of words) {
    if (cur === "") { cur = wd; continue; }
    if (cur.length + 1 + wd.length <= maxChars) { cur += " " + wd; continue; }
    lines.push(cur);
    cur = wd;
    if (lines.length === maxLines) return lines;
  }
  if (cur !== "") lines.push(cur);
  return lines.slice(0, maxLines);
}
// draw wrapped paragraph; returns lines used
function drawPara(str: string, x: number, y: number, s: number, c: number[], maxChars: number, lineH: number, maxLines = 99, g = 1): number {
  const lines = wrap(str, maxChars, maxLines);
  lines.forEach((ln, i) => drawText(ln, x, y + i * lineH, s, c, g));
  return lines.length;
}
function chipLabel(txt: string, x: number, y: number, s: number, fg: number[], bg: number[], pad = 4) {
  const w = textW(txt, s, 1) + pad * 2;
  rect(x, y, w, 7 * s + 4, bg);
  drawText(txt, x + pad, y + 2, s, fg, 1);
  return w;
}

// ---- the day's news: 40 stories, all happened or first reported Sat 28 Nov 2026 (UTC) ----
// Sources: 2+ live outlets per fact (BBC, Reuters, AP, Guardian, France 24, Al Jazeera,
// SCMP, Straits Times, CEC Taiwan, Adobe, UPI, CNBC, AFP, Yonhap, NPR, CBC).
type Label = "OFFICIAL" | "REPORTED" | "ON RECORD" | "CLAIM";
type Story = {
  n: number; place: string; beat: string; headline: string; body: string;
  why?: string; source: string; label: Label; scene: string; region: string;
  lon: number; lat: number;
};
const HEROES: Story[] = [
  { n: 1, place: "KUNAR, AFGHANISTAN", beat: "DISASTER", scene: "school", region: "SOUTH ASIA", lon: 70.9, lat: 34.9,
    headline: "KUNAR SCHOOL BLAST KILLS 10",
    body: "Explosives depot blew up beside a school; 110 hurt, most children.",
    why: "CHILDREN DEAD; STORAGE UNDER SCRUTINY.",
    source: "BBC - NPR - CBC", label: "OFFICIAL" },
  { n: 2, place: "TAIPEI, TAIWAN", beat: "ELECTION", scene: "nuke", region: "EAST ASIA", lon: 121.5, lat: 25.0,
    headline: "TAIPEI VOTES NUCLEAR BACK",
    body: "KMT 11 mayors, DPP 10. Nuclear 7.43m-4.56m. China sent 33 jets.",
    why: "A SPLIT VERDICT THAT SHAPES THE 2028 RACE.",
    source: "CEC - GUARDIAN - FRANCE 24", label: "OFFICIAL" },
  { n: 3, place: "KYIV, UKRAINE", beat: "WAR", scene: "drones", region: "RUS/UKR", lon: 30.5, lat: 50.4,
    headline: "1,246 DRONES CLAIMED DOWNED",
    body: "Moscow claims 1,246 drones downed; Kyiv offers truce.",
    why: "DRONE WAR ESCALATES; A TRUCE OFFER WAITS.",
    source: "REUTERS - STRAITS TIMES - SCMP", label: "REPORTED" },
];
const GRID: Story[] = [
  { n: 4, place: "MYANMAR", beat: "WAR", scene: "village", region: "SE ASIA", lon: 95.5, lat: 22.0,
    headline: "AIRSTRIKE ON WEDDING KILLS ABOUT 20",
    body: "A strike hits a wedding; children among the dead.",
    source: "AL JAZEERA - SCMP - THE HINDU", label: "REPORTED" },
  { n: 5, place: "MADRID, SPAIN", beat: "ELECTION", scene: "ballot", region: "EUROPE", lon: -3.7, lat: 40.4,
    headline: "SPAIN VOTES TOMORROW; RIGHT LEADS FINAL POLLS",
    body: "Snap vote Sunday. PP leads polls; Vox third.",
    source: "GUARDIAN - BBC - AL JAZEERA", label: "REPORTED" },
  { n: 6, place: "MELBOURNE", beat: "ELECTION", scene: "parliament", region: "OCEANIA", lon: 145.0, lat: -37.8,
    headline: "LABOR LOSES VICTORIA AFTER 12 YEARS",
    body: "Liberals win; Wilson first woman to win the job.",
    source: "GUARDIAN", label: "OFFICIAL" },
  { n: 7, place: "RIYADH", beat: "WAR", scene: "missile", region: "MIDDLE EAST", lon: 46.7, lat: 24.6,
    headline: "HOUTHIS AND SAUDIS TRADE MISSILE STRIKES",
    body: "Two Riyadh missiles downed; 15 hurt in Sanaa.",
    source: "AFRICANEWS - MIDDLE EAST EYE", label: "REPORTED" },
  { n: 8, place: "NEW YORK", beat: "MARKETS", scene: "cart", region: "N. AMERICA", lon: -74.0, lat: 40.7,
    headline: "BLACK FRIDAY ONLINE SALES HIT $13.1BN",
    body: "Online spending up 11% to $13.1bn; S&P 500 up 1.6%.",
    source: "ADOBE - UPI - CNBC", label: "REPORTED" },
  { n: 9, place: "BRUSSELS", beat: "POLITICS", scene: "eu", region: "EUROPE", lon: 4.35, lat: 50.85,
    headline: "EU LEADERS FAIL TO AGREE 2028-34 BUDGET",
    body: "December talks resume over $64bn loans.",
    source: "CNBC - EURONEWS", label: "REPORTED" },
  { n: 10, place: "LUSAIL, QATAR", beat: "SPORT", scene: "f1", region: "MIDDLE EAST", lon: 51.5, lat: 25.4,
    headline: "RUSSELL TAKES QATAR GP POLE",
    body: "Russell 1:21.695; Antonelli 0.128s back. Norris 3rd.",
    source: "THE RACE - F1OVERSTEER", label: "OFFICIAL" },
  { n: 11, place: "LONDON", beat: "CYBER", scene: "laptop", region: "EUROPE", lon: -0.1, lat: 51.5,
    headline: "UK CONFIRMS CYBER-ATTACK ON BENEFITS SYSTEM",
    body: "Services stay offline; millions may face delays.",
    source: "GUARDIAN - BBC", label: "OFFICIAL" },
  { n: 12, place: "MALINDI, KENYA", beat: "JUSTICE", scene: "court", region: "AFRICA", lon: 40.1, lat: -3.2,
    headline: "CULT LEADER GUILTY OVER 123 MORE DEATHS",
    body: "Guilty of 123 more deaths; serves 200 years already.",
    source: "AL JAZEERA - RFI - BBC", label: "OFFICIAL" },
];
// overflow: terse one-liners [n, place, headline, source, label]
const OVERFLOW: [number, string, string, string, Label][] = [
  [13, "PIURA", "EL NINO FLOODS HIT PERU", "AL JAZEERA - SCMP", "REPORTED"],
  [14, "GAZA CITY", "ISRAEL ADMITS MSF STRIKE", "FRANCE 24", "ON RECORD"],
  [15, "KUWAIT", "IRANIAN DRONE KILLED 2 ITALIANS", "AL JAZEERA", "REPORTED"],
  [16, "KYIV", "ZELENSKY: TRUMP-PUTIN TIES 'STRANGE'", "BBC", "ON RECORD"],
  [17, "JERUSALEM", "NETANYAHU OFFERS ROTATING PM JOB", "FRANCE 24", "REPORTED"],
  [18, "FALKLANDS", "ARGENTINA OIL BID REJECTED 18-3", "BBC", "OFFICIAL"],
  [19, "BAGHDAD", "IRAQ TAKES OVER KURDISH OIL", "FRANCE 24", "REPORTED"],
  [20, "ENTEBBE", "AFRICA'S FIRST MRNA EBOLA TRIAL", "AFRICANEWS", "OFFICIAL"],
  [21, "GENEVA", "MEASLES DEATHS AT HISTORIC LOW", "UN NEWS", "OFFICIAL"],
  [22, "TIRANA", "STUDENT PROTESTS TURN VIOLENT", "CBC", "REPORTED"],
  [23, "ROME", "UN: HUNGER TO DEEPEN IN 16 COUNTRIES", "CBC", "OFFICIAL"],
  [24, "JUBA", "S. SUDAN VOTE SET FOR 11 FEB 2027", "AFP", "OFFICIAL"],
  [25, "SHANDONG", "CHINA REFINERS QUIT IRANIAN OIL", "BBC", "REPORTED"],
  [26, "GLOBAL", "BLACK HOLE JET IMAGED IN DETAIL", "PHYS.ORG", "REPORTED"],
  [27, "LONDON", "UK ENERGY BILLS UP 26% IN JANUARY", "BBC", "OFFICIAL"],
  [28, "PARIS", "S&P CUTS FRANCE OUTLOOK TO NEGATIVE", "FRANCE 24", "OFFICIAL"],
  [29, "BRASILIA", "LULA NAMES TRABUCO FINANCE CHIEF", "LA NACION", "REPORTED"],
  [30, "NEW DELHI", "INDIA REVIVES SEATS, QUOTA BILL", "BBC", "REPORTED"],
  [31, "CARACAS", "VENEZUELA TO LET OPPOSITION STAND", "AL JAZEERA", "REPORTED"],
  [32, "WASHINGTON", "PENTAGON DENIES CLOUD ONE HACK", "SCMP", "ON RECORD"],
  [33, "SAN FRANCISCO", "OPENAI COUNTERSUES APPLE", "BBC", "REPORTED"],
  [34, "GANGWON", "S. KOREA STARTS BIG AI DATA CENTRE", "YONHAP", "OFFICIAL"],
  [35, "MEXICO CITY", "MEXICO PROTESTS DEA TIP LINES", "EURONEWS", "ON RECORD"],
  [36, "BELGRADE", "STUDENTS PICK CHEMIST FOR PRESIDENT", "PBS", "REPORTED"],
  [37, "NEW YORK", "MACY'S PARADE HELD AFTER DELAY", "BBC - UPI", "REPORTED"],
  [38, "LONDON", "UK NET MIGRATION 77,000, 30-YR LOW", "LE FIGARO", "OFFICIAL"],
  [39, "VALENCIA", "BEZZECCHI WINS MOTOGP SPRINT", "ASHARQ", "OFFICIAL"],
  [40, "WASHINGTON", "US WOMEN QUALIFY FOR WORLD CUP 8-0", "CBC", "OFFICIAL"],
];
const REGIONS: [string, number, number[]][] = [
  ["EUROPE 9", 9, [37, 99, 235]], ["MIDDLE EAST 6", 6, [234, 88, 12]],
  ["AFRICA 3", 3, [21, 128, 61]], ["N. AMERICA 5", 5, [30, 64, 175]],
  ["LATIN AMERICA 4", 4, [180, 83, 9]], ["EAST ASIA 3", 3, [13, 148, 136]],
  ["SOUTH ASIA 2", 2, [124, 58, 237]], ["RUS/UKR 2", 2, [51, 65, 85]],
  ["WORLD 4", 4, [71, 85, 105]], ["SE ASIA 1", 1, [219, 39, 119]],
  ["OCEANIA 1", 1, [8, 145, 178]],
];
const KPIS: [string, string][] = [
  ["10", "KILLED BESIDE AFGHAN SCHOOL"],
  ["1,246", "DRONES RUSSIA CLAIMS DOWNED"],
  ["7.43M", "YES VOTES, TAIWAN NUCLEAR POLL"],
  ["$13.1BN", "BLACK FRIDAY ONLINE SALES"],
  ["77,000", "UK NET MIGRATION, -60%"],
];
const UTC_LINE = "SATURDAY IN UTC  00:00 TAIWAN POLLS OPEN - 08:00 POLLS CLOSE - 13:00 QATAR GP QUALIFYING - 16:20 TAIWAN COUNT DONE - 22:00 S. SUDAN REGISTRATION CLOSES - 23:00 SPAIN CAMPAIGN ENDS";
const DATE_CHECK_LEFT: string[] = [
  "GERMANY EUR556BN BUDGET - FRI 27 NOV",
  "US DISABLES PACIFIC ARCHER - FRI 27 NOV",
  "NZ COALITION FINAL COUNT - FRI 27 NOV",
  "CANADA BILL 21 UPHELD - FRI 27 NOV",
  "PUTIN COMMISSIONS ZIRCON SUB - FRI 27 NOV",
  "MALININ WORLD RECORD 114.81 - FRI 27 NOV",
  "MACKENZIE FIRST VERDICT - FRI 27 NOV",
  "IBIZA TANKER CAPSIZES - THU 26 NOV",
  "NORSE ATLANTIC BANKRUPTCY - FRI 27 NOV",
  "SHANGHAI +3.73%, S&P +1.6% - FRI 27 NOV MARKETS",
];

// ---- drawn scenes (flat vector, no photos) ----
function sky(x: number, y: number, w: number, h: number, top: number[], bot: number[]) {
  rect(x, y, w, Math.ceil(h * 0.62), top);
  rect(x, y + Math.ceil(h * 0.62), w, h - Math.ceil(h * 0.62), bot);
}
function burst(cx: number, cy: number, r: number, c1: number[], c2: number[]) {
  // explosion star: 8 spikes + core
  for (let k = 0; k < 8; k++) {
    const a = (k * Math.PI) / 4;
    tri(cx, cy, cx + Math.cos(a - 0.22) * r, cy + Math.sin(a - 0.22) * r, cx + Math.cos(a + 0.22) * r, cy + Math.sin(a + 0.22) * r, c1);
  }
  circle(cx, cy, r * 0.45, c2);
  circle(cx, cy, r * 0.22, [255, 240, 180]);
}
function sceneSchool(x: number, y: number, w: number, h: number) {
  sky(x, y, w, h, [252, 214, 160], [233, 180, 120]);
  rect(x, y + h * 0.72, w, h * 0.28, [120, 90, 60]);
  rect(x + w * 0.08, y + h * 0.42, w * 0.42, h * 0.32, [245, 235, 210]); // school
  tri(x + w * 0.04, y + h * 0.42, x + w * 0.29, y + h * 0.26, x + w * 0.54, y + h * 0.42, [180, 60, 50]); // roof
  rect(x + w * 0.14, y + h * 0.52, w * 0.07, h * 0.1, [60, 90, 130]);
  rect(x + w * 0.34, y + h * 0.52, w * 0.07, h * 0.1, [60, 90, 130]);
  rect(x + w * 0.23, y + h * 0.58, w * 0.08, h * 0.16, [90, 60, 40]);
  burst(x + w * 0.76, y + h * 0.4, h * 0.3, [230, 120, 30], [250, 180, 60]);
  circle(x + w * 0.66, y + h * 0.2, h * 0.12, [120, 120, 120]);
  circle(x + w * 0.8, y + h * 0.14, h * 0.09, [140, 140, 140]);
}
function sceneNuke(x: number, y: number, w: number, h: number) {
  sky(x, y, w, h, [190, 220, 245], [220, 235, 245]);
  circle(x + w * 0.82, y + h * 0.2, h * 0.13, [255, 210, 90]); // sun
  rect(x, y + h * 0.74, w, h * 0.26, [110, 140, 110]);
  // cooling tower
  poly([[x + w * 0.56, y + h * 0.74], [x + w * 0.6, y + h * 0.34], [x + w * 0.74, y + h * 0.34], [x + w * 0.78, y + h * 0.74]], [225, 225, 220]);
  rect(x + w * 0.58, y + h * 0.3, w * 0.18, h * 0.05, [200, 200, 195]);
  circle(x + w * 0.67, y + h * 0.26, h * 0.06, [255, 255, 255]);
  // ballot box
  rect(x + w * 0.08, y + h * 0.5, w * 0.3, h * 0.24, [40, 70, 140]);
  rect(x + w * 0.06, y + h * 0.46, w * 0.34, h * 0.05, [30, 55, 110]);
  rect(x + w * 0.19, y + h * 0.34, w * 0.02, h * 0.13, [255, 255, 255]);
  rect(x + w * 0.16, y + h * 0.3, w * 0.08, h * 0.05, [255, 255, 255]);
}
function sceneDrones(x: number, y: number, w: number, h: number) {
  rect(x, y, w, h, [16, 24, 48]); // night
  circle(x + w * 0.85, y + h * 0.18, h * 0.09, [230, 230, 210]); // moon
  for (const [sx, sy] of [[0.15, 0.25], [0.3, 0.45], [0.55, 0.3], [0.7, 0.55], [0.45, 0.65]] as const) {
    const dx = x + w * sx, dy = y + h * sy;
    rect(dx - 7, dy - 2, 14, 4, [200, 200, 200]); // drone body
    circle(dx - 9, dy - 2, 2, [255, 80, 60]); circle(dx + 9, dy - 2, 2, [255, 80, 60]);
  }
  ring(x + w * 0.5, y + h * 0.85, h * 0.28, 2, [90, 200, 120]); // radar
  line(x + w * 0.5, y + h * 0.85, x + w * 0.68, y + h * 0.62, [90, 200, 120], 2);
  burst(x + w * 0.82, y + h * 0.68, h * 0.16, [230, 120, 30], [250, 180, 60]);
  rect(x, y + h * 0.86, w, h * 0.14, [30, 30, 40]); // ground
}
function sceneVillage(x: number, y: number, w: number, h: number) {
  sky(x, y, w, h, [250, 225, 180], [225, 200, 150]);
  rect(x, y + h * 0.7, w, h * 0.3, [110, 150, 90]);
  for (const [hx, hw] of [[0.06, 0.2], [0.3, 0.18], [0.52, 0.2]] as const) {
    rect(x + w * hx, y + h * 0.52, w * hw, h * 0.2, [240, 225, 200]);
    tri(x + w * (hx - 0.02), y + h * 0.52, x + w * (hx + hw / 2), y + h * 0.38, x + w * (hx + hw + 0.02), y + h * 0.52, [170, 70, 50]);
  }
  burst(x + w * 0.8, y + h * 0.42, h * 0.28, [230, 120, 30], [250, 180, 60]);
  circle(x + w * 0.68, y + h * 0.2, h * 0.1, [110, 110, 110]);
}
function sceneBallot(x: number, y: number, w: number, h: number) {
  sky(x, y, w, h, [200, 225, 245], [225, 235, 245]);
  rect(x, y + h * 0.74, w, h * 0.26, [150, 160, 140]);
  // parliament columns
  rect(x + w * 0.6, y + h * 0.34, w * 0.34, h * 0.4, [235, 230, 215]);
  tri(x + w * 0.58, y + h * 0.34, x + w * 0.77, y + h * 0.2, x + w * 0.96, y + h * 0.34, [200, 60, 60]);
  for (const cx of [0.64, 0.72, 0.8, 0.88] as const) rect(x + w * cx, y + h * 0.4, w * 0.03, h * 0.3, [180, 175, 160]);
  // ballot box + paper
  rect(x + w * 0.08, y + h * 0.52, w * 0.3, h * 0.22, [180, 40, 40]);
  rect(x + w * 0.06, y + h * 0.48, w * 0.34, h * 0.05, [150, 30, 30]);
  rect(x + w * 0.19, y + h * 0.36, w * 0.02, h * 0.13, [255, 255, 255]);
  rect(x + w * 0.15, y + h * 0.32, w * 0.1, h * 0.05, [255, 255, 255]);
}
function sceneParliament(x: number, y: number, w: number, h: number) {
  sky(x, y, w, h, [205, 225, 240], [230, 235, 240]);
  rect(x, y + h * 0.74, w, h * 0.26, [120, 150, 110]);
  rect(x + w * 0.14, y + h * 0.3, w * 0.72, h * 0.44, [240, 235, 220]);
  tri(x + w * 0.1, y + h * 0.3, x + w * 0.5, y + h * 0.12, x + w * 0.9, y + h * 0.3, [90, 90, 100]);
  for (const cx of [0.2, 0.32, 0.44, 0.56, 0.68, 0.8] as const) rect(x + w * cx, y + h * 0.38, w * 0.04, h * 0.32, [190, 185, 170]);
  circle(x + w * 0.82, y + h * 0.22, h * 0.16, [30, 140, 80]);
  line(x + w * 0.77, y + h * 0.22, x + w * 0.81, y + h * 0.27, [255, 255, 255], 3);
  line(x + w * 0.81, y + h * 0.27, x + w * 0.88, y + h * 0.15, [255, 255, 255], 3);
}
function sceneMissile(x: number, y: number, w: number, h: number) {
  sky(x, y, w, h, [30, 40, 70], [70, 80, 110]); // dusk
  rect(x, y + h * 0.76, w, h * 0.24, [40, 40, 50]);
  for (const [bx, bh] of [[0.05, 0.3], [0.2, 0.42], [0.38, 0.34]] as const) rect(x + w * bx, y + h * (0.76 - bh), w * 0.12, h * bh, [25, 25, 35]);
  line(x + w * 0.15, y + h * 0.15, x + w * 0.55, y + h * 0.5, [255, 200, 80], 2); // missile trail
  tri(x + w * 0.52, y + h * 0.46, x + w * 0.58, y + h * 0.52, x + w * 0.5, y + h * 0.54, [220, 220, 220]);
  burst(x + w * 0.78, y + h * 0.3, h * 0.2, [255, 170, 40], [255, 220, 120]); // intercept
  circle(x + w * 0.85, y + h * 0.14, h * 0.07, [240, 240, 220]);
}
function sceneCart(x: number, y: number, w: number, h: number) {
  sky(x, y, w, h, [245, 240, 220], [235, 225, 200]);
  // chart arrow up (4 segments)
  line(x + w * 0.08, y + h * 0.62, x + w * 0.3, y + h * 0.5, [30, 130, 70], 3);
  line(x + w * 0.3, y + h * 0.5, x + w * 0.5, y + h * 0.56, [30, 130, 70], 3);
  line(x + w * 0.5, y + h * 0.56, x + w * 0.72, y + h * 0.3, [30, 130, 70], 3);
  line(x + w * 0.72, y + h * 0.3, x + w * 0.88, y + h * 0.38, [30, 130, 70], 3);
  tri(x + w * 0.84, y + h * 0.26, x + w * 0.92, y + h * 0.34, x + w * 0.86, y + h * 0.42, [30, 130, 70]);
  // cart
  line(x + w * 0.12, y + h * 0.68, x + w * 0.42, y + h * 0.68, [40, 40, 40], 3);
  line(x + w * 0.12, y + h * 0.68, x + w * 0.2, y + h * 0.86, [40, 40, 40], 3);
  line(x + w * 0.2, y + h * 0.86, x + w * 0.44, y + h * 0.86, [40, 40, 40], 3);
  circle(x + w * 0.26, y + h * 0.9, 3, [40, 40, 40]); circle(x + w * 0.4, y + h * 0.9, 3, [40, 40, 40]);
  rect(x + w * 0.16, y + h * 0.56, w * 0.2, h * 0.1, [200, 40, 40]); // goods
  rect(x + w * 0.62, y + h * 0.6, w * 0.22, h * 0.16, [255, 210, 60]); // price tag
  tri(x + w * 0.62, y + h * 0.6, x + w * 0.58, y + h * 0.68, x + w * 0.62, y + h * 0.76, [255, 210, 60]);
}
function sceneEU(x: number, y: number, w: number, h: number) {
  sky(x, y, w, h, [210, 225, 245], [230, 235, 245]);
  rect(x, y + h * 0.74, w, h * 0.26, [140, 130, 110]);
  // EU flag
  rect(x + w * 0.08, y + h * 0.18, w * 0.42, h * 0.5, [20, 50, 140]);
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6 - Math.PI / 2;
    circle(x + w * 0.29 + Math.cos(a) * w * 0.15, y + h * 0.43 + Math.sin(a) * h * 0.17, 2, [255, 220, 60]);
  }
  // coins
  circle(x + w * 0.68, y + h * 0.6, h * 0.14, [255, 210, 60]);
  circle(x + w * 0.82, y + h * 0.56, h * 0.12, [230, 190, 50]);
  rect(x + w * 0.6, y + h * 0.72, w * 0.3, h * 0.04, [120, 100, 60]);
}
function sceneF1(x: number, y: number, w: number, h: number) {
  sky(x, y, w, h, [25, 30, 60], [60, 70, 110]); // floodlit night
  for (const fx of [0.15, 0.5, 0.85] as const) {
    line(x + w * fx, y + h * 0.1, x + w * fx, y + h * 0.4, [200, 200, 200], 2);
    circle(x + w * fx, y + h * 0.1, 4, [255, 240, 180]);
  }
  rect(x, y + h * 0.62, w, h * 0.38, [50, 50, 55]); // track
  hline(x, y + h * 0.62, w, [255, 255, 255]);
  // race car
  poly([[x + w * 0.16, y + h * 0.72], [x + w * 0.2, y + h * 0.6], [x + w * 0.42, y + h * 0.58], [x + w * 0.62, y + h * 0.66], [x + w * 0.78, y + h * 0.66], [x + w * 0.82, y + h * 0.72]], [200, 30, 30]);
  rect(x + w * 0.14, y + h * 0.58, w * 0.05, h * 0.14, [40, 40, 40]); // rear wing
  circle(x + w * 0.3, y + h * 0.74, h * 0.07, [20, 20, 20]);
  circle(x + w * 0.68, y + h * 0.74, h * 0.07, [20, 20, 20]);
  // chequered flag
  rect(x + w * 0.86, y + h * 0.3, w * 0.1, h * 0.2, [255, 255, 255]);
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) if ((r + c) % 2 === 0) rect(x + w * (0.86 + c * 0.025), y + h * (0.3 + r * 0.05), w * 0.025, h * 0.05, [20, 20, 20]);
}
function sceneLaptop(x: number, y: number, w: number, h: number) {
  sky(x, y, w, h, [235, 235, 240], [210, 210, 215]);
  rect(x + w * 0.2, y + h * 0.28, w * 0.6, h * 0.42, [40, 50, 70]); // screen
  rect(x + w * 0.24, y + h * 0.32, w * 0.52, h * 0.34, [220, 240, 250]);
  drawText("!", x + w * 0.46, y + h * 0.36, 3, [200, 40, 40], 1);
  rect(x + w * 0.14, y + h * 0.7, w * 0.72, h * 0.06, [70, 80, 95]); // base
  // padlock
  rect(x + w * 0.66, y + h * 0.52, w * 0.16, h * 0.16, [255, 200, 40]);
  ring(x + w * 0.74, y + h * 0.5, h * 0.07, 3, [255, 200, 40]);
  tri(x + w * 0.08, y + h * 0.24, x + w * 0.14, y + h * 0.12, x + w * 0.2, y + h * 0.24, [255, 200, 40]); // warning
}
function sceneCourt(x: number, y: number, w: number, h: number) {
  sky(x, y, w, h, [210, 225, 235], [230, 235, 240]);
  rect(x, y + h * 0.74, w, h * 0.26, [130, 140, 120]);
  rect(x + w * 0.12, y + h * 0.34, w * 0.5, h * 0.4, [240, 235, 220]);
  tri(x + w * 0.08, y + h * 0.34, x + w * 0.37, y + h * 0.16, x + w * 0.66, y + h * 0.34, [90, 90, 100]);
  for (const cx of [0.18, 0.3, 0.42, 0.54] as const) rect(x + w * cx, y + h * 0.42, w * 0.04, h * 0.28, [190, 185, 170]);
  // gavel
  line(x + w * 0.7, y + h * 0.3, x + w * 0.86, y + h * 0.55, [120, 80, 40], 4);
  rect(x + w * 0.68, y + h * 0.24, w * 0.18, h * 0.08, [120, 80, 40]);
  rect(x + w * 0.68, y + h * 0.62, w * 0.2, h * 0.04, [120, 80, 40]);
}
function sceneFlood(x: number, y: number, w: number, h: number) {
  sky(x, y, w, h, [120, 140, 160], [170, 180, 190]); // storm grey
  for (const [rx, ry] of [[0.1, 0.1], [0.3, 0.05], [0.55, 0.14], [0.75, 0.06], [0.9, 0.16]] as const) line(x + w * rx, y + h * ry, x + w * (rx - 0.02), y + h * (ry + 0.08), [200, 210, 220], 1);
  rect(x, y + h * 0.55, w, h * 0.45, [60, 120, 160]); // water
  for (const wy of [0.62, 0.74, 0.86] as const) {
    for (let k = 0; k < 5; k++) line(x + w * (0.04 + k * 0.2), y + h * wy, x + w * (0.12 + k * 0.2), y + h * wy, [200, 230, 245], 2);
  }
  rect(x + w * 0.1, y + h * 0.38, w * 0.24, h * 0.2, [240, 225, 200]); // house
  tri(x + w * 0.07, y + h * 0.38, x + w * 0.22, y + h * 0.26, x + w * 0.37, y + h * 0.38, [170, 70, 50]);
  rect(x + w * 0.6, y + h * 0.44, w * 0.22, h * 0.14, [240, 225, 200]);
  tri(x + w * 0.58, y + h * 0.44, x + w * 0.71, y + h * 0.34, x + w * 0.84, y + h * 0.44, [170, 70, 50]);
}
const SCENES: Record<string, (x: number, y: number, w: number, h: number) => void> = {
  school: sceneSchool, nuke: sceneNuke, drones: sceneDrones, village: sceneVillage,
  ballot: sceneBallot, parliament: sceneParliament, missile: sceneMissile, cart: sceneCart,
  eu: sceneEU, f1: sceneF1, laptop: sceneLaptop, court: sceneCourt, flood: sceneFlood,
};

// ---- world map (coarse continents, equirectangular, lat -60..85) ----
const CONTINENTS: number[][][] = [
  [[-168, 66], [-140, 70], [-120, 72], [-95, 80], [-80, 73], [-55, 60], [-60, 45], [-75, 35], [-80, 25], [-90, 20], [-97, 16], [-105, 20], [-115, 30], [-125, 40], [-125, 49], [-140, 60]],
  [[-80, 10], [-60, 10], [-50, 0], [-35, -8], [-40, -20], [-50, -30], [-65, -40], [-70, -50], [-75, -35], [-70, -20], [-80, -5]],
  [[-10, 36], [-10, 43], [0, 46], [-5, 50], [5, 58], [10, 57], [18, 56], [21, 55], [28, 60], [30, 70], [40, 68], [45, 60], [40, 50], [30, 45], [28, 40], [23, 36], [19, 40], [12, 44], [3, 43], [-2, 37]],
  [[-17, 15], [-10, 30], [0, 36], [10, 37], [20, 32], [32, 31], [35, 28], [43, 12], [51, 10], [48, 0], [40, -10], [35, -20], [32, -29], [26, -34], [19, -35], [15, -27], [12, -18], [9, 4], [-8, 5]],
  [[40, 68], [60, 70], [80, 73], [100, 77], [120, 73], [140, 72], [160, 70], [178, 66], [170, 60], [162, 58], [158, 52], [142, 50], [140, 40], [130, 33], [122, 30], [120, 22], [110, 20], [105, 9], [100, 8], [97, 16], [92, 21], [88, 22], [80, 15], [76, 8], [72, 20], [66, 25], [60, 25], [56, 27], [52, 28], [48, 30], [44, 29], [40, 36], [36, 36], [40, 45], [40, 55]],
  [[113, -22], [114, -30], [115, -35], [120, -34], [129, -32], [132, -32], [137, -35], [140, -38], [145, -38], [150, -37], [153, -32], [153, -27], [150, -22], [146, -19], [142, -15], [142, -11], [137, -12], [135, -15], [132, -12], [130, -13], [126, -14], [122, -17], [118, -20]],
];
function drawMap(x: number, y: number, w: number, h: number, stories: Story[]) {
  rect(x, y, w, h, [220, 230, 235]);
  for (const cont of CONTINENTS) {
    const pts = cont.map(([lon, lat]) => [x + ((lon + 180) / 360) * w, y + ((85 - lat) / 145) * h]);
    poly(pts, [170, 185, 160]);
  }
  for (const s of stories) {
    const mx = x + ((s.lon + 180) / 360) * w;
    const my = y + ((85 - s.lat) / 145) * h;
    circle(mx, my, 8, RED);
    ring(mx, my, 8, 1, WHITE);
    drawText(String(s.n), mx - 8, my - 3, 1, WHITE, 0, "c", 16);
  }
}

// ---- page layout ----
const CHIP_ABBR = ["EUROPE 9", "MID EAST 6", "AFRICA 3", "N AMER 5", "LATAM 4", "E ASIA 3", "S ASIA 2", "RUS/UKR 2", "WORLD 4", "SE ASIA 1", "OCEANIA 1"];
const UTC_L1 = "SATURDAY IN UTC - 00:00 TAIWAN POLLS OPEN - 08:00 POLLS CLOSE - 13:00 QATAR GP QUALIFYING";
const UTC_L2 = "16:20 TAIWAN COUNT DONE - 22:00 S. SUDAN REGISTRATION CLOSES - 23:00 SPAIN CAMPAIGN ENDS";
const SUB_L1 = "BLAST KILLS 10 BESIDE AFGHAN SCHOOL - TAIWAN VOTES NUCLEAR POWER BACK";
const SUB_L2 = "RUSSIA CLAIMS A RECORD 1,246 DRONES DOWNED";
const DATE_L1 = "DATE CHECK - NOT 28 NOV: GERMANY EUR556BN BUDGET (FRI 27) - US DISABLES PACIFIC ARCHER (FRI 27)";
const DATE_L2 = "NZ COALITION FINAL COUNT (FRI 27) - CANADA BILL 21 UPHELD (FRI 27) - PUTIN ZIRCON SUB (FRI 27)";
const DATE_L3 = "MALININ 114.81 WORLD RECORD (FRI 27) - MACKENZIE FIRST VERDICT (FRI 27) - IBIZA TANKER (THU 26)";

function card(x: number, y: number, w: number, h: number) {
  rect(x, y, w, h, LINE);
  rect(x + 1, y + 1, w - 2, h - 2, CARD);
}
function labelPill(x: number, y: number, text: string, bg: number[]): number {
  const w = text.length * 10 + 6;
  rect(x, y, w, 16, bg);
  drawText(text, x + 3, y + 1, 2, WHITE, 0);
  return w;
}
function renderTopBar() {
  rect(0, 0, W, 22, NAVY);
  drawText("THE WORLD IN ONE DAY - ALL FROM THIS ONE DAY", 14, 4, 2, WHITE, 1);
  const r = "40 STORIES - 11 REGIONS - 15 FIELDS";
  drawText(r, 1010 - textW(r, 2, 1), 4, 2, GOLD, 1);
  rect(0, 22, W, 2, GOLD);
}
function renderMasthead() {
  drawText("SATURDAY, 28 NOVEMBER 2026", (W - textW("SATURDAY, 28 NOVEMBER 2026", 5, 1)) / 2, 27, 5, INK, 1);
  rect(10, 66, W - 20, 2, RED);
  drawText(SUB_L1, (W - textW(SUB_L1, 2, 1)) / 2, 72, 2, RED, 1);
  drawText(SUB_L2, (W - textW(SUB_L2, 2, 1)) / 2, 88, 2, RED, 1);
}
function renderChips(y: number) {
  let total = 0;
  for (const lab of CHIP_ABBR) total += lab.length * 10 + 6;
  total += (CHIP_ABBR.length - 1) * 1;
  let x = Math.floor((W - total) / 2);
  for (let i = 0; i < CHIP_ABBR.length; i++) {
    const w = CHIP_ABBR[i].length * 10 + 6;
    rect(x, y, w, 16, REGIONS[i][2]);
    drawText(CHIP_ABBR[i], x + 3, y + 1, 2, WHITE, 0);
    x += w + 1;
  }
}
function renderUTC(y: number) {
  rect(0, y, W, 36, NAVY);
  drawText(UTC_L1, (W - textW(UTC_L1, 2, 0)) / 2, y + 3, 2, GOLD, 0);
  drawText(UTC_L2, (W - textW(UTC_L2, 2, 0)) / 2, y + 19, 2, GOLD, 0);
}
const LABEL_COLORS: Record<Label, number[]> = {
  OFFICIAL: [30, 120, 70],
  REPORTED: [20, 60, 140],
  "ON RECORD": [120, 80, 20],
  CLAIM: [160, 40, 30],
};
function renderHero(s: Story, x: number, y: number) {
  const w = 245, h = 236;
  card(x, y, w, h);
  SCENES[s.scene](x + 1, y + 1, w - 2, 58);
  circle(x + 18, y + 18, 11, RED);
  drawText(String(s.n), x + 8, y + 11, 2, WHITE, 0, "c", 20);
  drawText(s.place, x + 6, y + 63, 2, RED, 1);
  drawPara(s.headline, x + 6, y + 81, 3, INK, 14, 22, 3, 1);
  drawPara(s.body, x + 6, y + 129, 2, INK, 23, 15, 3, 0);
  drawPara(s.why || "", x + 6, y + 178, 2, RED, 23, 15, 2, 0);
  drawText(s.source.split(" - ")[0], x + 6, y + h - 15, 2, GREY, 0);
  const lw = s.label.length * 10 + 6;
  labelPill(x + w - 6 - lw, y + h - 17, s.label, LABEL_COLORS[s.label]);
}
function renderKPI(x: number, y: number) {
  const w = 245, h = 236;
  rect(x, y, w, h, NAVY);
  drawText("THE DAY IN NUMBERS", (x + (w - textW("THE DAY IN NUMBERS", 2, 1)) / 2), y + 8, 2, GOLD, 1);
  const items: [string, string][] = [
    ["10", "KILLED AT AFGHAN SCHOOL"],
    ["1,246", "DRONES CLAIMED DOWNED"],
    ["7.43M", "YES VOTES, NUCLEAR POLL"],
    ["$13.1BN", "BLACK FRIDAY SALES"],
    ["77,000", "UK NET MIGRATION, -60%"],
  ];
  let yy = y + 32;
  for (const [num, lab] of items) {
    drawText(num, x + 10, yy, 3, GOLD, 1);
    drawText(lab, x + 10, yy + 20, 2, WHITE, 0);
    yy += 37;
  }
}
function renderGridCard(s: Story, x: number, y: number) {
  const w = 196, h = 172;
  card(x, y, w, h);
  SCENES[s.scene](x + 1, y + 1, w - 2, 36);
  circle(x + 13, y + 13, 8, RED);
  drawText(String(s.n), x + 5, y + 10, 1, WHITE, 0, "c", 16);
  drawText(s.place, x + 6, y + 41, 2, RED, 1);
  drawPara(s.headline, x + 6, y + 59, 2, INK, 18, 15, 3, 0);
  drawPara(s.body, x + 6, y + 108, 2, INK, 18, 15, 3, 0);
  drawText(s.source.split(" - ")[0], x + 6, y + h - 16, 2, GREY, 0);
  const lw = s.label.length * 10 + 6;
  labelPill(x + w - 6 - lw, y + h - 18, s.label, LABEL_COLORS[s.label]);
}
function renderMapCell(x: number, y: number) {
  const w = 196, h = 172;
  card(x, y, w, h);
  drawText("WHERE IT HAPPENED", (x + (w - textW("WHERE IT HAPPENED", 2, 1)) / 2), y + 5, 2, NAVY, 1);
  drawMap(x + 1, y + 22, w - 2, h - 23, [...HEROES, ...GRID]);
}
function renderOverflow(y: number) {
  drawText("ALSO ON SATURDAY, 28 NOVEMBER", 10, y, 2, NAVY, 1);
  const colW = 495;
  for (let i = 0; i < OVERFLOW.length; i++) {
    const [n, place, head] = OVERFLOW[i];
    const col = i < 14 ? 0 : 1;
    const row = i % 14;
    drawText(`${n} ${place} - ${head}`, 10 + col * 505, y + 14 + row * 15, 2, INK, 0);
  }
}
function renderDateCheck(y: number) {
  rect(0, y, W, 48, NAVY);
  drawText(DATE_L1, (W - textW(DATE_L1, 2, 0)) / 2, y + 2, 2, WHITE, 0);
  drawText(DATE_L2, (W - textW(DATE_L2, 2, 0)) / 2, y + 17, 2, WHITE, 0);
  drawText(DATE_L3, (W - textW(DATE_L3, 2, 0)) / 2, y + 32, 2, WHITE, 0);
}
function renderPage() {
  fill(PAPER);
  renderTopBar();
  renderMasthead();
  renderChips(106);
  renderUTC(126);
  let yy = 164;
  for (let i = 0; i < 3; i++) renderHero(HEROES[i], 10 + i * 253, yy);
  renderKPI(769, yy);
  yy += 238;
  for (let i = 0; i < 5; i++) renderGridCard(GRID[i], 10 + i * 202, yy);
  yy += 174;
  for (let i = 0; i < 4; i++) renderGridCard(GRID[5 + i], 10 + i * 202, yy);
  renderMapCell(818, yy);
  yy += 174;
  renderOverflow(yy);
  yy += 14 + 14 * 15;
  renderDateCheck(yy + 1);
  yy += 48;
  // page frame
  hline(0, 0, W, INK); hline(0, 1, W, INK);
  hline(0, H - 2, W, INK); hline(0, H - 1, W, INK);
  vline(0, 0, H, INK); vline(1, 0, H, INK);
  vline(W - 2, 0, H, INK); vline(W - 1, 0, H, INK);
  return yy;
}

// ---- PNG encoder (RGB, filter 0, deterministic) ----
const CRC_TABLE: number[] = (() => {
  const t: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(b: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < b.length; i++) c = CRC_TABLE[(c ^ b[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}
function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter 0
    raw.set(px.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const idat = deflateSync(raw, { level: 9 });
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type RGB
  ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", idat),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- main ----
// (EXPECTED_SHA256 / EXPECTED_BYTES are declared near the top of this file)
function main() {
  const outDir = process.env.MAKEFUN_OUTPUT_DIR;
  if (!outDir) throw new Error("MAKEFUN_OUTPUT_DIR is not set");
  const endY = renderPage();
  if (endY > H) throw new Error(`page overflow: content ends at y=${endY}, canvas is ${H}`);
  const png = encodePNG();
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, "entry.png");
  writeFileSync(outPath, png);
  // read-back self-check
  const back = readFileSync(outPath);
  if (back.length < 33) throw new Error("entry.png too short");
  if (back[0] !== 0x89 || back[1] !== 0x50 || back[2] !== 0x4e || back[3] !== 0x47) throw new Error("bad PNG signature");
  const w = back.readUInt32BE(16);
  const h = back.readUInt32BE(20);
  if (w !== 1024 || h !== 1024) throw new Error(`bad dims ${w}x${h}, need 1024x1024`);
  const sha = createHash("sha256").update(back).digest("hex");
  console.log(`entry.png ${w}x${h} bytes=${back.length} sha256=${sha} contentEndY=${endY}`);
  if (EXPECTED_SHA256 !== "PENDING") {
    if (sha !== EXPECTED_SHA256) throw new Error(`sha256 mismatch: got ${sha}, expected ${EXPECTED_SHA256}`);
    if (back.length !== EXPECTED_BYTES) throw new Error(`byte-length mismatch: got ${back.length}, expected ${EXPECTED_BYTES}`);
    console.log("pins OK: sha256 + byte-length match");
  } else {
    console.log("pins pending: fill EXPECTED_SHA256 / EXPECTED_BYTES, then re-run twice");
  }
}
main();
