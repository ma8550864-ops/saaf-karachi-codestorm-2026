
// ==========================================
// SAAF KARACHI - MAP MANAGEMENT
// ==========================================

let saafKarachiMap = null;
let complaintMarkers = [];


// 1. VALIDATE COORDINATES
function isValidMapLocation(latitude, longitude) {

    return (
        Number.isFinite(Number(latitude)) &&
        Number.isFinite(Number(longitude)) &&
        Number(latitude) >= -90 &&
        Number(latitude) <= 90 &&
        Number(longitude) >= -180 &&
        Number(longitude) <= 180
    );
}


// 2. INITIALIZE MAP
function initializeMap(
    elementId,
    latitude = 24.8607,
    longitude = 67.0011
) {

    const mapElement = document.getElementById(elementId);

    if (!mapElement) {
        console.error("Map container not found.");
        return null;
    }

    if (typeof L === "undefined") {
        console.error("Leaflet library is not loaded.");
        return null;
    }

    if (!isValidMapLocation(latitude, longitude)) {
        console.error("Invalid map coordinates.");
        return null;
    }

    if (saafKarachiMap) {
        saafKarachiMap.remove();
        saafKarachiMap = null;
        complaintMarkers = [];
    }

    saafKarachiMap = L.map(elementId).setView(
        [Number(latitude), Number(longitude)],
        12
    );

    L.tileLayer(
        "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
        {
            attribution: "&copy; OpenStreetMap contributors",
            maxZoom: 19
        }
    ).addTo(saafKarachiMap);

    return saafKarachiMap;
}


// 3. ADD COMPLAINT MARKER
function addComplaintMarker(
    latitude,
    longitude,
    complaintNumber,
    category
) {

    if (!saafKarachiMap) {
        console.error("Please initialize the map first.");
        return null;
    }

    if (!isValidMapLocation(latitude, longitude)) {
        console.error("Invalid complaint coordinates.");
        return null;
    }

    const marker = L.marker([
        Number(latitude),
        Number(longitude)
    ]).addTo(saafKarachiMap);

    marker.bindPopup(`
        <strong>Complaint #${escapeMapText(complaintNumber)}</strong>
        <br>
        Category: ${escapeMapText(category)}
    `);

    complaintMarkers.push(marker);

    return marker;
}


// 4. CLEAR ALL COMPLAINT MARKERS
function clearComplaintMarkers() {

    if (saafKarachiMap) {

        complaintMarkers.forEach((marker) => {
            saafKarachiMap.removeLayer(marker);
        });

    }

    complaintMarkers = [];
}


// 5. ESCAPE POPUP TEXT
function escapeMapText(value) {

    return String(value ?? "").replace(/[&<>"']/g, (character) => {

        const entities = {
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        };

        return entities[character];
    });
}


// 6. MOVE MAP TO LOCATION
function moveMapToLocation(
    latitude,
    longitude,
    zoom = 15
) {

    if (!saafKarachiMap) {
        console.error("Please initialize the map first.");
        return false;
    }

    if (!isValidMapLocation(latitude, longitude)) {
        console.error("Invalid map coordinates.");
        return false;
    }

    const validZoom = Number(zoom);

    if (!Number.isFinite(validZoom) || validZoom < 0 || validZoom > 19) {
        console.error("Invalid map zoom level.");
        return false;
    }

    saafKarachiMap.setView(
        [Number(latitude), Number(longitude)],
        validZoom
    );

    return true;
}


console.log("Saaf Karachi Map Module Loaded!");
