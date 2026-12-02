
// time-hub.js

import { auth, db } from "./firebase.js";
import {
  collection,
  addDoc,
  serverTimestamp,
  onSnapshot,
  deleteDoc,
  doc
} from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";


// ELEMENTS =========================================================

const timeHubSidebar = document.getElementById("time-sidebar");
const timeHubPanel = document.getElementById("timeHub-panel");
const closeTimeHubPanelButton = document.getElementById("close-timeHub-panel");
const timeHubPanelBackdrop = document.getElementById("timeHub-panel-backdrop");
const timeHubList = document.getElementById("timeHub-list");
const addTimeButton = document.getElementById("panel-add-time");

const sunriseElement = document.getElementById("timeHub-sunrise");
const sunsetElement = document.getElementById("timeHub-sunset");
const moonIconElement = document.getElementById("timeHub-moon-icon");
const moonPhaseElement = document.getElementById("timeHub-moon-phase");
const moonIlluminationElement = document.getElementById("timeHub-moon-illumination");
const locationElement = document.getElementById("timeHub-location");
const countElement = document.getElementById("timeHub-count");


// STATE =========================================================

let weatherData = null;
let timeLocations = [];
let unsubscribeLocations = null;
let clockInterval = null;

const timeFormatters = new Map();
const dateFormatters = new Map();

const homeTimezone =
  Intl.DateTimeFormat().resolvedOptions().timeZone;


// FORMATTER CACHE =========================================================

function getTimeFormatter(timezone) {
  if (!timeFormatters.has(timezone)) {
    timeFormatters.set(
      timezone,
      new Intl.DateTimeFormat("en-GB", {
        timeZone: timezone,
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23"
      })
    );
  }

  return timeFormatters.get(timezone);
}

function getDateFormatter(timezone) {
  if (!dateFormatters.has(timezone)) {
    dateFormatters.set(
      timezone,
      new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
      })
    );
  }

  return dateFormatters.get(timezone);
}


// INITIALIZATION =========================================================

export function initTimeHub(initialWeatherData = null) {

  if (!timeHubSidebar || !timeHubPanel) {
    console.warn("Time Hub elements not found.");
    return;
  }

  weatherData = initialWeatherData;

  timeHubSidebar.addEventListener("click", openTimeHubPanel);

  closeTimeHubPanelButton?.addEventListener("click", closeTimeHubPanel);
  timeHubPanelBackdrop?.addEventListener("click", closeTimeHubPanel);
  addTimeButton?.addEventListener("click", addTimeLocation);

  updateAstronomy();
  updateTimeHubPreview();

  // Aggiorna gli orologi ogni minuto
  if (clockInterval) clearInterval(clockInterval);

  clockInterval = setInterval(() => {
    renderTimeLocations();
  }, 60000);
}


// WEATHER =========================================================

export function updateTimeHubWeather(data) {
  weatherData = data;
  updateAstronomy();
}


function updateAstronomy() {

  if (!weatherData) return;

  const location = weatherData.location || "--";

  if (locationElement) {
    locationElement.textContent = location;
  }

  const sunrise = weatherData.daily?.sunrise?.[0];
  const sunset = weatherData.daily?.sunset?.[0];

  if (sunriseElement) {
    sunriseElement.textContent = formatSunTime(sunrise);
  }

  if (sunsetElement) {
    sunsetElement.textContent = formatSunTime(sunset);
  }

  updateMoonPhase();
}


function formatSunTime(value) {

  if (!value) return "--";

  const time = value.split("T")[1];

  return time ? time.slice(0, 5) : "--";
}


// MOON PHASE =========================================================

function updateMoonPhase() {

  if (!moonPhaseElement) return;

  const synodicMonth = 29.530588853;
  const referenceNewMoon = Date.UTC(2000, 0, 6, 18, 14);

  const daysSinceReference =
    (Date.now() - referenceNewMoon) / 86400000;

  const phase =
    ((daysSinceReference % synodicMonth) + synodicMonth) %
    synodicMonth / synodicMonth;

  const illumination =
    Math.round((1 - Math.cos(phase * 2 * Math.PI)) / 2 * 100);

  const phases = [
    { name: "New moon", icon: "🌑" },
    { name: "Waxing crescent", icon: "🌒" },
    { name: "First quarter", icon: "🌓" },
    { name: "Waxing gibbous", icon: "🌔" },
    { name: "Full moon", icon: "🌕" },
    { name: "Waning gibbous", icon: "🌖" },
    { name: "Last quarter", icon: "🌗" },
    { name: "Waning crescent", icon: "🌘" }
  ];

  const index = Math.round(phase * 8) % 8;
  const currentPhase = phases[index];

  if (moonIconElement) {
    moonIconElement.textContent = currentPhase.icon;
  }

  moonPhaseElement.textContent = currentPhase.name;

  if (moonIlluminationElement) {
    moonIlluminationElement.textContent =
      `Illumination · ${illumination}%`;
  }
}


// FIRESTORE =========================================================

function getTimeLocationsCollection() {

  const user = auth.currentUser;

  if (!user) return null;

  return collection(
    db,
    "users",
    user.uid,
    "timeLocations"
  );
}


function listenToTimeHub() {

  const locationsCollection = getTimeLocationsCollection();

  if (!locationsCollection) {
    timeHubList.innerHTML =
      '<div class="timeHub-empty">Sign in to save locations.</div>';
    return;
  }

  if (unsubscribeLocations) return;

  unsubscribeLocations = onSnapshot(
    locationsCollection,
    (snapshot) => {

      timeLocations = snapshot.docs.map(item => ({
        id: item.id,
        ...item.data()
      }));

      // Un solo rendering
      updateTimeHubPreview();
    },
    (error) => {
      console.error("Time Hub Firestore error:", error);
    }
  );
}


// ADD LOCATION =========================================================

async function addTimeLocation() {

  const locationsCollection = getTimeLocationsCollection();

  if (!locationsCollection) {
    alert("Sign in to add a location.");
    return;
  }

  const city = prompt("Enter a city:");

  if (!city || !city.trim()) return;

  try {

    const params = new URLSearchParams({
      name: city.trim(),
      count: "1",
      language: "en",
      format: "json"
    });

    const response = await fetch(
      `https://geocoding-api.open-meteo.com/v1/search?${params}`
    );

    if (!response.ok) {
      throw new Error("Geocoding service unavailable.");
    }

    const data = await response.json();
    const result = data.results?.[0];

    if (!result) {
      alert("City not found.");
      return;
    }

    if (!result.timezone) {
      alert("Timezone not available for this city.");
      return;
    }

    const alreadyExists = timeLocations.some(
      item => item.timezone === result.timezone
    );

    if (alreadyExists) {
      alert("This location is already in your list.");
      return;
    }

    await addDoc(locationsCollection, {
      city: result.name,
      country: result.country || "",
      timezone: result.timezone,
      createdAt: serverTimestamp()
    });

  } catch (error) {
    console.error("Error adding time location:", error);
    alert("Unable to add this location. Please try again.");
  }
}


// DELETE LOCATION =========================================================

async function deleteTimeLocation(id) {

  const user = auth.currentUser;

  if (!user) return;

  try {

    await deleteDoc(
      doc(db, "users", user.uid, "timeLocations", id)
    );

  } catch (error) {
    console.error("Error deleting time location:", error);
  }
}


// RENDER =========================================================

function renderTimeLocations() {
  if (!timeHubList) return;

  const now = new Date();

  const sortedLocations = [...timeLocations].sort((a, b) => {
    const timeA = getMinutesInTimezone(a.timezone, now);
    const timeB = getMinutesInTimezone(b.timezone, now);
    return timeA - timeB;
  });

  timeHubList.innerHTML = "";

  // Il conteggio considera solo le città salvate
  if (countElement) {
    countElement.textContent = sortedLocations.length;
  }

  // LOCAL TIME — elemento fisso, non eliminabile
  const localItem = document.createElement("div");
  localItem.className = "timeHub-item timeHub-item-local";

  const localInfo = document.createElement("div");
  localInfo.className = "timeHub-item-info";

  const localCity = document.createElement("span");
  localCity.className = "timeHub-city";
  localCity.textContent = "LOCAL TIME";

  const localCountry = document.createElement("span");
  localCountry.className = "timeHub-country";
  localCountry.textContent = homeTimezone.replace(/_/g, " ");

  const localTime = document.createElement("span");
  localTime.className = "timeHub-time";
  localTime.textContent = getLocalTime(homeTimezone, now);

  localInfo.append(localCity, localCountry);
  localItem.append(localInfo, localTime);
  timeHubList.appendChild(localItem);

  // Messaggio se non ci sono ancora città aggiunte
  if (!sortedLocations.length) {
    const emptyMessage = document.createElement("div");
    emptyMessage.className = "timeHub-empty";
    emptyMessage.textContent = "Add a city to see its local time.";
    timeHubList.appendChild(emptyMessage);
    return;
  }

  // Città salvate
  sortedLocations.forEach(location => {
    const item = document.createElement("div");
    item.className = "timeHub-item";

    const info = document.createElement("div");
    info.className = "timeHub-item-info";

    const city = document.createElement("span");
    city.className = "timeHub-city";
    city.textContent = location.city;

    const country = document.createElement("span");
    country.className = "timeHub-country";
    country.textContent = location.country || "";

    const time = document.createElement("span");
    time.className = "timeHub-time";
    time.textContent = getLocalTime(location.timezone, now);

    const day = document.createElement("span");
    day.className = "timeHub-day";
    day.textContent = getDayDifference(location.timezone, now);

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "timeHub-delete";
    deleteButton.textContent = "×";
    deleteButton.setAttribute(
      "aria-label",
      `Remove ${location.city}`
    );

    deleteButton.addEventListener("click", () => {
      deleteTimeLocation(location.id);
    });

    info.append(city, country, day);
    item.append(info, time, deleteButton);
    timeHubList.appendChild(item);
  });
}


function getLocalTime(timezone, date = new Date()) {

  try {
    return getTimeFormatter(timezone).format(date);
  } catch {
    return "--:--";
  }
}


function getMinutesInTimezone(timezone, date = new Date()) {

  const time = getLocalTime(timezone, date);

  if (time === "--:--") return 0;

  const [hours, minutes] = time.split(":").map(Number);

  return hours * 60 + minutes;
}


function getDayDifference(timezone, date = new Date()) {

  try {

    const localDate = getDateFormatter(timezone).format(date);
    const homeDate = getDateFormatter(homeTimezone).format(date);

    if (localDate === homeDate) return "";

    const local = new Date(`${localDate}T12:00:00Z`);
    const home = new Date(`${homeDate}T12:00:00Z`);

    const difference = Math.round(
      (local - home) / 86400000
    );

    if (difference > 0) return `+${difference} DAY${difference > 1 ? "S" : ""}`;

    return `${difference} DAY${difference < -1 ? "S" : ""}`;

  } catch {
    return "";
  }
}


// PREVIEW =========================================================

function updateTimeHubPreview() {
  renderTimeLocations();
}


// OPEN / CLOSE =========================================================

function openTimeHubPanel() {

  listenToTimeHub();

  timeHubPanel.classList.add("open");
  timeHubSidebar.classList.add("active");
}


function closeTimeHubPanel() {

  timeHubPanel.classList.remove("open");
  timeHubSidebar.classList.remove("active");
}
