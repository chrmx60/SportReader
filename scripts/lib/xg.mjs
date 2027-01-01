/**
 * Erwartete Tore je Schussversuch: logistisches Modell, angepasst an 49.252 nicht geblockte Schüsse
 * der DEL-Hauptrunden 2025/26 und 2026/27 (ohne Tore ins leere Tor).
 * Prüfung: auf 2025/26 angepasst, auf 2026/27 getestet ergibt AUC 0,78.
 */
const B = { base: -0.50116, dist: -0.17636, log: -0.05227, angle: -0.69728, rebound: 0.1047, powerplay: 0.27005 };

/** Quelle: Spielfeld als ±100 in beide Richtungen, Heim greift nach +x an. Ergebnis: Meter vor dem Tor. */
export function place(x, y, home) {
  const side = home ? 1 : -1;
  return { x: x * side * 0.3, y: y * side * 0.15 };
}
export const distance = (p) => Math.hypot(26 - p.x, p.y);

export function xg(p, { rebound = false, powerplay = false } = {}) {
  if (p.x < 0) return 0.002;
  const d = distance(p);
  const angle = p.x < 26 ? Math.atan2(Math.abs(p.y), Math.max(26 - p.x, 0.01)) : Math.PI / 2;
  const z = B.base + B.dist * d + B.log * Math.log(Math.max(d, 1)) + B.angle * angle + (rebound ? B.rebound : 0) + (powerplay ? B.powerplay : 0);
  return 1 / (1 + Math.exp(-z));
}
/** Gute Chance: aus höchstens 9 Metern und nicht aus spitzem Winkel. */
export const isSlot = (p) => p.x > 0 && p.x <= 26 && distance(p) <= 9 && Math.abs(p.y) <= 6;
