// tracker.js
import { authCheckCalendar, dbCheckCalendar } from "./firebase.js";

import {
  collection,
  addDoc,
  serverTimestamp,
  onSnapshot,
  doc,
  updateDoc,
  deleteDoc,
  setDoc,  
  getDoc
} from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";



// ELEMENTS ------------------
const trackerSidebar = document.getElementById("tracker-sidebar");
const trackerPanel = document.getElementById("tracker-panel");
const closeTrackerPanelButton = document.getElementById("close-tracker-panel");
const addTrackerPanelButton = document.getElementById("panel-add-tracker");
const trackerPanelBackdrop = document.getElementById("tracker-panel-backdrop");
const trackerList = document.getElementById("tracker-list");
const trackerModal = document.getElementById("tracker-modal");
const trackerModalBackdrop = document.getElementById("tracker-modal-backdrop");
const closeTrackerModalButton = document.getElementById("close-tracker-modal");




// =========================================

const today = new Date();

function formatDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

// =========================================
// CALENDAR GENERATION
// =========================================

function getCalendarData(year) {
  const firstDay = new Date(year, 0, 1);
  const lastDay = new Date(year, 11, 31);

  // Lunedì della settimana contenente il 1 gennaio
  const start = new Date(firstDay);
  const dayOffset = (start.getDay() + 6) % 7;
  start.setDate(start.getDate() - dayOffset);

  const dates = [];
  const cursor = new Date(start);

  while (cursor <= lastDay || dates.length % 7 !== 0) {
    dates.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  const weeks = [];
  for (let i = 0; i < dates.length; i += 7) {
    weeks.push(dates.slice(i, i + 7));
  }

  return { dates, weeks };
}

function renderCalendar(tracker, year, selectedDate) {
  const { weeks } = getCalendarData(year);

  const occurrences = new Set(tracker.occurrences || []);

  const monthLabels = [];
  const monthNames = [
    "Jan", "Feb", "Mar", "Apr",
    "May", "Jun", "Jul", "Aug",
    "Sep", "Oct", "Nov", "Dec"
  ];

  monthNames.forEach((name, monthIndex) => {
    const firstOfMonth = new Date(year, monthIndex, 1);
    const offset = (firstOfMonth.getDay() + 6) % 7;

    const weekIndex = Math.floor(
      (firstOfMonth.getDate() - 1 + offset) / 7
    );

    monthLabels.push({
      name,
      weekIndex
    });
  });

  const monthsHTML = monthLabels.map(month => `
    <span
      class="tracker-month"
      style="grid-column: ${month.weekIndex + 1}"
    >${month.name}</span>
  `).join("");

  const daysHTML = weeks.map(week => {
    return week.map(date => {
      const key = formatDateKey(date);

      const isCurrentYear = date.getFullYear() === year;
      const isCompleted = occurrences.has(key);
      const isSelected = key === selectedDate;

      const classes = [
        "tracker-day",
        !isCurrentYear ? "is-empty" : "",
        isCompleted ? "is-completed" : "",
        isSelected ? "is-selected" : ""
      ].filter(Boolean).join(" ");

      return `
        <button
          type="button"
          class="${classes}"
          data-date="${key}"
          title="${key}"
          aria-label="${key}${isCompleted ? ", completed" : ""}"
          ${!isCurrentYear ? "disabled" : ""}
        ></button>
      `;
    }).join("");
  }).join("");

  return `
    <div class="tracker-calendar">
      <div
        class="tracker-months"
        style="grid-template-columns: repeat(${weeks.length}, 11px)"
      >
        ${monthsHTML}
      </div>

      <div
        class="tracker-grid"
        style="grid-template-columns: repeat(${weeks.length}, 11px)"
      >
        ${daysHTML}
      </div>
    </div>
  `;
}

// =========================================
// TRACKER CARD
// =========================================

function renderTrackerCard(tracker) {
  const selectedDate = tracker.selectedDate || formatDateKey(today);
  const year = tracker.year || today.getFullYear();

  const completed = (tracker.occurrences || []).includes(selectedDate);

  return `
    <section
      class="tracker-card"
      data-tracker-id="${escapeHTML(tracker.id)}"
      style="--tracker-color: ${escapeHTML(tracker.color || "#64d8ff")}"
    >

      <div class="tracker-card-header">
        <span class="tracker-card-name">
          ${escapeHTML(tracker.name)}
        </span>

        <select class="tracker-year" aria-label="Calendar year">
          ${Array.from({ length: 10 }, (_, i) => today.getFullYear() - i)
            .map(y => `
              <option value="${y}" ${y === year ? "selected" : ""}>
                ${y}
              </option>
            `).join("")}
        </select>
      </div>

      <div class="tracker-card-controls">
        <input
          type="date"
          class="tracker-date"
          value="${selectedDate}"
          max="${formatDateKey(today)}"
          aria-label="Select date"
        >

        <button
          type="button"
          class="tracker-check-button ${completed ? "is-completed" : ""}"
          aria-label="${completed ? "Remove occurrence" : "Mark occurrence"}"
        >✓</button>
      </div>

      ${renderCalendar(tracker, year, selectedDate)}

    </section>
  `;
}

// =========================================
// RENDER TRACKER LIST
// =========================================

export function renderTrackerList(trackers) {
  trackerList.innerHTML = trackers
    .map(renderTrackerCard)
    .join("");
}

// =========================================
// EVENTS
// =========================================

export function initTrackerEvents(trackers) {

  trackerList.addEventListener("change", event => {
    const card = event.target.closest(".tracker-card");
    if (!card) return;

    const tracker = trackers.find(
      item => item.id === card.dataset.trackerId
    );

    if (!tracker) return;

    if (event.target.classList.contains("tracker-date")) {
      tracker.selectedDate = event.target.value;

      renderTrackerList(trackers);
    }

    if (event.target.classList.contains("tracker-year")) {
      tracker.year = Number(event.target.value);

      renderTrackerList(trackers);
    }
  });

  trackerList.addEventListener("click", event => {
    const card = event.target.closest(".tracker-card");
    if (!card) return;

    const tracker = trackers.find(
      item => item.id === card.dataset.trackerId
    );

    if (!tracker) return;

    // Selezione di un giorno dalla griglia
    const day = event.target.closest(".tracker-day");

    if (day && !day.disabled) {
      tracker.selectedDate = day.dataset.date;
      renderTrackerList(trackers);
      return;
    }

    // Registrazione / annullamento
    if (event.target.closest(".tracker-check-button")) {
      const date = tracker.selectedDate || formatDateKey(today);

      tracker.occurrences ||= [];

      const index = tracker.occurrences.indexOf(date);

      if (index >= 0) {
        tracker.occurrences.splice(index, 1);
      } else {
        tracker.occurrences.push(date);
      }

      renderTrackerList(trackers);
    }
  });
}



