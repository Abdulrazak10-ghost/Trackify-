const VALID_TRACKING_ID = "HT3131423";
const STORAGE_KEY = "trackify_demo_session_v1";
const JOURNEY_MS = 72 * 60 * 60 * 1000;
const HALT_AT = 0.70;

const pages = {
  home: document.getElementById("home-page"),
  lookup: document.getElementById("lookup-page"),
  tracking: document.getElementById("tracking-page")
};
let map, routeLine, movingMarker, routePoints = [];
let mapInitialized = false;

function showPage(name) {
  Object.entries(pages).forEach(([key, el]) => el.classList.toggle("active", key === name));
  window.scrollTo({top: 0, behavior: "smooth"});
  if (name === "tracking") setTimeout(() => { initMap(); if (map) map.invalidateSize(); }, 100);
}
document.querySelectorAll("[data-page]").forEach(btn => btn.addEventListener("click", () => showPage(btn.dataset.page)));
document.getElementById("start-tracking").addEventListener("click", () => showPage("lookup"));

function readSession() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY)); } catch { return null; }
}
function saveSession(session) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
}
function startSession() {
  const now = Date.now();
  const session = { trackingId: VALID_TRACKING_ID, startedAt: now, etaAt: now + JOURNEY_MS };
  saveSession(session);
  return session;
}
function getProgress(session) {
  const elapsed = Math.max(0, Date.now() - session.startedAt);
  return Math.min(HALT_AT, elapsed / JOURNEY_MS);
}
function getStage(session) {
  const elapsed = Math.max(0, Date.now() - session.startedAt);
  const day = elapsed / (24 * 60 * 60 * 1000);
  if (day >= 2.1) return "halted";
  if (day >= 1) return "delivery";
  if (day >= 0.0001) return "transit";
  return "shipped";
}
function fmtDate(date) {
  return new Intl.DateTimeFormat("en-US", {weekday:"short", month:"short", day:"numeric", year:"numeric"}).format(date);
}
function fmtTime(date) {
  return new Intl.DateTimeFormat("en-US", {hour:"numeric", minute:"2-digit"}).format(date);
}
function renderTracking() {
  const session = readSession();
  if (!session) { showPage("lookup"); return; }
  const stage = getStage(session);
  const progress = getProgress(session);
  const start = new Date(session.startedAt);
  const eta = new Date(session.etaAt);
  document.getElementById("eta-date").textContent = fmtDate(eta);
  document.getElementById("eta-time").textContent = `Estimated by ${fmtTime(eta)} (local device time)`;
  document.getElementById("date-day-0").textContent = `Day 1 · ${fmtDate(start)}`;
  document.getElementById("date-day-1").textContent = `Day 2 · ${fmtDate(new Date(session.startedAt + 86400000))}`;
  document.getElementById("date-day-2").textContent = `Day 3 · ${fmtDate(new Date(session.startedAt + 172800000))}`;
  document.getElementById("progress-value").textContent = `${Math.round(progress * 100)}%`;

  const details = {
    shipped: ["✈", "Order shipped", "The sample shipment journey has started."],
    transit: ["📦", "Shipped – dispatch on its way", "The sample dispatch is travelling toward its destination."],
    delivery: ["🏍", "Delivery in progress", "The sample courier is approaching the destination."],
    halted: ["!", "Delivery halted (demo state)", "Illustrative hold state: delivery halted due to uncertainty. Contact the vendor for more information."]
  }[stage];
  document.getElementById("status-icon").textContent = details[0];
  document.getElementById("status-title").textContent = details[1];
  document.getElementById("status-description").textContent = details[2];
  document.getElementById("status-banner").classList.toggle("halted-banner", stage === "halted");

  const stageIndex = {shipped:0, transit:1, delivery:2, halted:3}[stage];
  document.querySelectorAll(".timeline-item").forEach((item, i) => {
    item.classList.toggle("done", i < stageIndex);
    item.classList.toggle("current", i === stageIndex);
  });
  updateMap(stage, progress);
}

document.getElementById("tracking-form").addEventListener("submit", event => {
  event.preventDefault();
  const input = document.getElementById("tracking-input");
  const error = document.getElementById("input-error");
  if (input.value.trim().toUpperCase() !== VALID_TRACKING_ID) {
    error.textContent = "That demo tracking ID was not recognised. Please check and try again.";
    return;
  }
  error.textContent = "";
  if (!readSession()) startSession();
  renderTracking();
  showPage("tracking");
});
document.getElementById("reset-demo").addEventListener("click", () => {
  localStorage.removeItem(STORAGE_KEY);
  showPage("lookup");
});

function initMap() {
  if (mapInitialized || !window.L) return;
  mapInitialized = true;
  const origin = [40.7357, -74.1724]; // illustrative New Jersey point
  const destination = [39.7212, -85.8969]; // New Palestine, Indiana
  routePoints = [origin, [40.25,-76.3], [39.95,-79.0], [39.78,-82.5], destination];
  map = L.map("map", {scrollWheelZoom:false, zoomControl:true}).setView([40.15,-80.0], 5);
  L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
    maxZoom: 18, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
  }).addTo(map);
  routeLine = L.polyline(routePoints, {color:"#3478f6", weight:4, opacity:.75, dashArray:"8 8"}).addTo(map);
  L.marker(origin).addTo(map).bindPopup("Sample origin: New Jersey");
  L.marker(destination).addTo(map).bindPopup("Sample destination: New Palestine, Indiana");
  const icon = L.divIcon({className:"moving-pin", html:'<div style="background:#101b2c;border:3px solid white;border-radius:50%;width:34px;height:34px;display:grid;place-items:center;box-shadow:0 3px 12px #0004;font-size:17px">🚚</div>', iconSize:[34,34], iconAnchor:[17,17]});
  movingMarker = L.marker(origin, {icon}).addTo(map).bindPopup("Simulated shipment marker");
  map.fitBounds(routeLine.getBounds(), {padding:[20,20]});
}
function pointAlongRoute(progress) {
  const p = Math.max(0, Math.min(1, progress / HALT_AT));
  const segments = routePoints.length - 1;
  const scaled = p * segments;
  const index = Math.min(segments - 1, Math.floor(scaled));
  const local = Math.min(1, scaled - index);
  const a = routePoints[index], b = routePoints[index + 1];
  return [a[0] + (b[0]-a[0])*local, a[1] + (b[1]-a[1])*local];
}
function updateMap(stage, progress) {
  if (!map || !movingMarker) return;
  movingMarker.setLatLng(pointAlongRoute(progress));
  movingMarker.setPopupContent(stage === "halted" ? "Simulated marker stopped · demo state" : "Simulated shipment marker · not GPS");
}
function boot() {
  const existing = readSession();
  if (existing && existing.trackingId === VALID_TRACKING_ID) {
    renderTracking();
    showPage("tracking");
  } else {
    showPage("home");
  }
  setInterval(() => {
    if (pages.tracking.classList.contains("active") && readSession()) renderTracking();
  }, 30000);
}
boot();
