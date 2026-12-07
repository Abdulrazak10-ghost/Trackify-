// ==========================================
// TRACKIFY - SHIPMENT TRACKING DEMO
// ==========================================

const VALID_TRACKING_ID = "HT3131423";
const STORAGE_KEY = "trackify_demo_session_v1";

const JOURNEY_MS = 72 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const HALT_AT = 0.70;
const HALT_TIME = JOURNEY_MS * HALT_AT;


// ==========================================
// PAGE ELEMENTS
// ==========================================

const pages = {
  home: document.getElementById("home-page"),
  lookup: document.getElementById("lookup-page"),
  tracking: document.getElementById("tracking-page")
};

let map = null;
let routeLine = null;
let movingMarker = null;
let routePoints = [];
let mapInitialized = false;


// ==========================================
// PAGE NAVIGATION
// ==========================================

function showPage(name) {

  Object.entries(pages).forEach(([key, element]) => {
    element.classList.toggle("active", key === name);
  });

  window.scrollTo({
    top: 0,
    behavior: "smooth"
  });

  if (name === "tracking") {

    setTimeout(() => {

      initMap();

      if (map) {
        map.invalidateSize();
      }

      const session = readSession();

      if (session) {
        updateMap(
          getStage(session),
          getProgress(session)
        );
      }

    }, 150);
  }
}


// Navigation buttons

document.querySelectorAll("[data-page]").forEach(button => {

  button.addEventListener("click", () => {
    showPage(button.dataset.page);
  });

});


// Start tracking button

document.getElementById("start-tracking")
  .addEventListener("click", () => {

    showPage("lookup");

  });


// ==========================================
// SESSION STORAGE
// ==========================================

function readSession() {

  try {

    const session = JSON.parse(
      localStorage.getItem(STORAGE_KEY)
    );

    if (
      !session ||
      session.trackingId !== VALID_TRACKING_ID ||
      !Number.isFinite(session.startedAt) ||
      !Number.isFinite(session.etaAt)
    ) {
      return null;
    }

    return session;

  } catch {

    return null;

  }

}


function saveSession(session) {

  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify(session)
  );

}


function startSession() {

  const now = Date.now();

  const session = {

    trackingId: VALID_TRACKING_ID,

    startedAt: now,

    etaAt: now + JOURNEY_MS

  };

  saveSession(session);

  return session;

}


// ==========================================
// DELIVERY PROGRESS
// ==========================================

function getProgress(session) {

  const elapsed = Math.max(
    0,
    Date.now() - session.startedAt
  );

  // Progress stops at 70%

  return Math.min(
    HALT_AT,
    elapsed / JOURNEY_MS
  );

}


// ==========================================
// TRACKING STAGES
// ==========================================

function getStage(session) {

  const elapsed = Math.max(
    0,
    Date.now() - session.startedAt
  );

  // DAY 1: ORDER SHIPPED

  if (elapsed < DAY_MS) {

    return "shipped";

  }

  // DAY 2: IN TRANSIT

  if (elapsed < DAY_MS * 2) {

    return "transit";

  }

  // DAY 3: DELIVERY IN PROGRESS

  if (elapsed < HALT_TIME) {

    return "delivery";

  }

  // 70%: DELIVERY HALTED

  return "halted";

}


// ==========================================
// DATE AND TIME FORMATTING
// ==========================================

function fmtDate(date) {

  return new Intl.DateTimeFormat("en-US", {

    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric"

  }).format(date);

}


function fmtTime(date) {

  return new Intl.DateTimeFormat("en-US", {

    hour: "numeric",
    minute: "2-digit"

  }).format(date);

}


// ==========================================
// RENDER TRACKING DASHBOARD
// ==========================================

function renderTracking() {

  const session = readSession();

  if (!session) {

    showPage("lookup");

    return;

  }

  const stage = getStage(session);

  const progress = getProgress(session);

  const start = new Date(session.startedAt);

  const eta = new Date(session.etaAt);


  // ESTIMATED ARRIVAL

  document.getElementById("eta-date").textContent =
    fmtDate(eta);

  document.getElementById("eta-time").textContent =
    `Estimated by ${fmtTime(eta)} (local device time)`;


  // TIMELINE DATES

  document.getElementById("date-day-0").textContent =
    `Day 1 · ${fmtDate(start)}`;

  document.getElementById("date-day-1").textContent =
    `Day 2 · ${fmtDate(new Date(session.startedAt + DAY_MS))}`;

  document.getElementById("date-day-2").textContent =
    `Day 3 · ${fmtDate(new Date(session.startedAt + DAY_MS * 2))}`;


  // PROGRESS PERCENTAGE

  document.getElementById("progress-value").textContent =
    `${Math.round(progress * 100)}%`;


  // ========================================
  // CURRENT STATUS
  // ========================================

  const details = {

    shipped: [
      "✈",
      "Order shipped",
      "The shipment journey has started."
    ],

    transit: [
      "📦",
      "In transit",
      "The shipment is travelling toward its destination."
    ],

    delivery: [
      "🏍",
      "Delivery in progress",
      "The courier is approaching the destination."
    ],

    halted: [
      "!",
      "Delivery halted",
      "Delivery halted due to uncertainty. Contact your vendor for more information."
    ]

  }[stage];


  document.getElementById("status-icon").textContent =
    details[0];

  document.getElementById("status-title").textContent =
    details[1];

  document.getElementById("status-description").textContent =
    details[2];


  // HALTED STATUS DESIGN

  document.getElementById("status-banner")
    .classList.toggle(
      "halted-banner",
      stage === "halted"
    );


  // ========================================
  // PROGRESSIVE TRACKING TIMELINE
  // ========================================

  const stageIndex = {

    shipped: 0,
    transit: 1,
    delivery: 2,
    halted: 3

  }[stage];


  const timelineItems = document.querySelectorAll(
    ".timeline-item"
  );


  timelineItems.forEach((item, index) => {

    // Hide all future events

    item.style.display =
      index <= stageIndex ? "grid" : "none";


    // Completed events

    item.classList.toggle(
      "done",
      index < stageIndex
    );


    // Current event

    item.classList.toggle(
      "current",
      index === stageIndex
    );

  });


  // UPDATE MAP

  updateMap(stage, progress);

}


// ==========================================
// TRACKING FORM
// ==========================================

document.getElementById("tracking-form")
  .addEventListener("submit", event => {

    event.preventDefault();

    const input = document.getElementById(
      "tracking-input"
    );

    const error = document.getElementById(
      "input-error"
    );


    const enteredID = input.value
      .trim()
      .toUpperCase();


    // CHECK TRACKING ID

    if (enteredID !== VALID_TRACKING_ID) {

      error.textContent =
        "That tracking ID was not recognised. Please check and try again.";

      return;

    }


    error.textContent = "";


    // START SESSION ONLY ON FIRST SUCCESSFUL ENTRY

    let session = readSession();

    if (!session) {

      session = startSession();

    }


    renderTracking();

    showPage("tracking");

  });


// ==========================================
// RESET TRACKING
// ==========================================

document.getElementById("reset-demo")
  .addEventListener("click", () => {

    localStorage.removeItem(STORAGE_KEY);

    showPage("lookup");

  });


// ==========================================
// MAP INITIALIZATION
// ==========================================

function initMap() {

  if (mapInitialized || !window.L) {

    return;

  }

  mapInitialized = true;


  // Illustrative route coordinates

  const origin = [
    40.7357,
    -74.1724
  ];

  const destination = [
    39.7212,
    -85.8969
  ];


  routePoints = [

    origin,

    [40.25, -76.3],

    [39.95, -79.0],

    [39.78, -82.5],

    destination

  ];


  // CREATE MAP

  map = L.map("map", {

    scrollWheelZoom: false,
    zoomControl: true

  }).setView([40.15, -80.0], 5);


  // MAP TILES

  L.tileLayer(
    "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
    {

      maxZoom: 18,

      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'

    }

  ).addTo(map);


  // ROUTE LINE

  routeLine = L.polyline(

    routePoints,

    {

      color: "#3478f6",
      weight: 4,
      opacity: 0.75,
      dashArray: "8 8"

    }

  ).addTo(map);


  // ORIGIN MARKER

  L.marker(origin)
    .addTo(map)
    .bindPopup("Origin: New Jersey");


  // DESTINATION MARKER

  L.marker(destination)
    .addTo(map)
    .bindPopup("Destination: New Palestine, Indiana");


  // MOVING MARKER

  const icon = L.divIcon({

    className: "moving-pin",

    html: `
      <div style="
        background:#101b2c;
        border:3px solid white;
        border-radius:50%;
        width:34px;
        height:34px;
        display:grid;
        place-items:center;
        box-shadow:0 3px 12px #0004;
        font-size:17px;
      ">🚚</div>
    `,

    iconSize: [34, 34],

    iconAnchor: [17, 17]

  });


  movingMarker = L.marker(

    origin,

    { icon }

  ).addTo(map);


  movingMarker.bindPopup(
    " shipment marker GPS"
  );


  // FIT ROUTE TO MAP

  map.fitBounds(
    routeLine.getBounds(),
    { padding: [20, 20] }
  );

}


// ==========================================
// MAP MOVEMENT
// ==========================================

function pointAlongRoute(progress) {

  const p = Math.max(

    0,

    Math.min(
      1,
      progress / HALT_AT
    )

  );


  const segments = routePoints.length - 1;

  const scaled = p * segments;

  const index = Math.min(

    segments - 1,

    Math.floor(scaled)

  );


  const local = Math.min(

    1,

    scaled - index

  );


  const a = routePoints[index];

  const b = routePoints[index + 1];


  return [

    a[0] + (b[0] - a[0]) * local,

    a[1] + (b[1] - a[1]) * local

  ];

}


// ==========================================
// UPDATE MAP POSITION
// ==========================================

function updateMap(stage, progress) {

  if (!map || !movingMarker) {

    return;

  }


  movingMarker.setLatLng(
    pointAlongRoute(progress)
  );


  if (stage === "halted") {

    movingMarker.setPopupContent(
      "Shipment marker stopped · 70%  milestone"
    );

  } else {

    movingMarker.setPopupContent(
      " shipment marker GPS"
    );

  }

}


// ==========================================
// AUTOMATIC TRACKING REFRESH
// ==========================================

function boot() {

  const existing = readSession();


  if (existing) {

    renderTracking();

    showPage("tracking");

  } else {

    showPage("home");

  }


  // Refresh tracking every 30 seconds

  setInterval(() => {

    if (

      pages.tracking.classList.contains("active") &&
      readSession()

    ) {

      renderTracking();

    }

  }, 30000);

}


// ==========================================
// START APPLICATION
// ==========================================

boot();
