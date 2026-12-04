// tracker.js
import { authCheckCalendar, dbCheckCalendar } from "./firebase.js";

import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  addDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";

import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-auth.js";

// ======================================================
// ELEMENTI
// ======================================================

const panel = document.getElementById("tracker-panel");
const panelBackdrop = document.getElementById("tracker-panel-backdrop");
const trackerList = document.getElementById("tracker-list");

const sidebarButton = document.getElementById("tracker-sidebar");
const closePanelButton = document.getElementById("close-tracker-panel");
const addTrackerButton = document.getElementById("panel-add-tracker");
const statsButton = document.getElementById("panel-stats-tracker");

const modal = document.getElementById("tracker-modal");
const modalBackdrop = document.getElementById("tracker-modal-backdrop");
const closeModalButton = document.getElementById("close-tracker-modal");
const trackerForm = document.getElementById("tracker-form");
const trackerPreview = document.getElementById("tracker-preview");

// ======================================================
// STATO
// ======================================================

let currentUser = null;
let trackers = [];
let occurrences = {};
let selectedDates = {};
let showingStats = false;
let isLoading = false;

const COLORS = [
  "#64d8ff",
  "#8b9cff",
  "#b69cff",
  "#e49bc8",
  "#ff9b9b",
  "#ffbd75",
  "#c8d77b",
  "#78c9a5"
];

const today = getLocalDateString();

// ======================================================
// DATE
// ======================================================

function getLocalDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function formatDate(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);

  return new Date(year, month - 1, day).toLocaleDateString("it-IT", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });
}

function dateFromString(dateString) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(year, month - 1, day);
}

// ======================================================
// FIRESTORE PATHS
// ======================================================

function tasksCollection() {
  return collection(dbCheckCalendar, "users", currentUser.uid, "tasks");
}

function occurrencesCollection(taskId) {
  return collection(
    dbCheckCalendar,
    "users",
    currentUser.uid,
    "tasks",
    taskId,
    "occurrences"
  );
}

function occurrenceDocument(taskId, dateString) {
  return doc(
    dbCheckCalendar,
    "users",
    currentUser.uid,
    "tasks",
    taskId,
    "occurrences",
    dateString
  );
}

// ======================================================
// INIZIALIZZAZIONE
// ======================================================

export function initTracker() {
  if (
    !panel ||
    !trackerList ||
    !sidebarButton ||
    !trackerForm
  ) {
    console.error("Tracker: elementi HTML non trovati.");
    return;
  }

  onAuthStateChanged(authCheckCalendar, (user) => {
    currentUser = user;

    if (!user) {
      trackers = [];
      occurrences = {};
      trackerList.innerHTML = "";
      return;
    }

    if (panel.classList.contains("open")) {
      loadTrackers();
    }
  });

  sidebarButton.addEventListener("click", openTrackerPanel);

  closePanelButton.addEventListener("click", closeTrackerPanel);
  panelBackdrop.addEventListener("click", closeTrackerPanel);

  addTrackerButton.addEventListener("click", openTrackerModal);

  statsButton.addEventListener("click", toggleStats);

  closeModalButton.addEventListener("click", closeTrackerModal);
  modalBackdrop.addEventListener("click", closeTrackerModal);

  trackerForm.addEventListener("submit", createTracker);

  const nameInput = document.getElementById("tracker-name");

  nameInput.addEventListener("input", () => {
    trackerPreview.textContent =
      nameInput.value.trim() || "Enter a tracker";
  });
}

// ======================================================
// APERTURA / CHIUSURA PANNELLO
// ======================================================

async function openTrackerPanel() {
  if (!currentUser) return;

  panel.classList.add("open");
  panel.setAttribute("aria-hidden", "false");

  sidebarButton.classList.add("active");

  await loadTrackers();
}

function closeTrackerPanel() {
  panel.classList.remove("open");
  panel.setAttribute("aria-hidden", "true");

  sidebarButton.classList.remove("active");
}

function openTrackerModal() {
  trackerForm.reset();

  const defaultColor = COLORS[0];
  const colorInput = document.getElementById("tracker-color");

  colorInput.value = defaultColor;
  trackerPreview.textContent = "Enter a tracker";

  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  modalBackdrop.classList.add("open");

  document.getElementById("tracker-name").focus();
}

function closeTrackerModal() {
  modal.classList.remove("open");
  modal.setAttribute("aria-hidden", "true");
  modalBackdrop.classList.remove("open");
}

// ======================================================
// CARICAMENTO TRACKER E OCCORRENZE
// ======================================================

async function loadTrackers() {
  if (!currentUser || isLoading) return;

  isLoading = true;

  trackerList.innerHTML = `
    <div class="tracker-empty">
      <span>Loading trackers...</span>
    </div>
  `;

  try {
    const snapshot = await getDocs(tasksCollection());

    trackers = snapshot.docs.map((document) => ({
      id: document.id,
      ...document.data()
    }));

    trackers.sort((a, b) =>
      (a.name || "").localeCompare(b.name || "")
    );

    const occurrenceResults = await Promise.all(
      trackers.map(async (tracker) => {
        const snapshot = await getDocs(
          occurrencesCollection(tracker.id)
        );

        return {
          taskId: tracker.id,
          dates: snapshot.docs
            .filter((document) => Number(document.data().quantity) === 1)
            .map((document) => document.id)
        };
      })
    );

    occurrences = {};

    occurrenceResults.forEach((result) => {
      occurrences[result.taskId] = new Set(result.dates);
    });

    trackers.forEach((tracker) => {
      if (!selectedDates[tracker.id]) {
        selectedDates[tracker.id] = today;
      }
    });

    renderTrackers();

  } catch (error) {
    console.error("Errore caricamento tracker:", error);

    trackerList.innerHTML = `
      <div class="tracker-empty">
        <span>Unable to load trackers.</span>
        <small>Check your connection and try again.</small>
      </div>
    `;
  } finally {
    isLoading = false;
  }
}

// ======================================================
// RENDER TRACKER
// ======================================================

function renderTrackers() {
  if (!trackers.length) {
    trackerList.innerHTML = `
      <div class="tracker-empty">
        <span>No trackers yet</span>
        <small>Press + to create your first tracker.</small>
      </div>
    `;
    return;
  }

  if (showingStats) {
    renderStats();
    return;
  }

  trackerList.innerHTML = trackers
    .map((tracker) => renderTrackerCard(tracker))
    .join("");
}

function renderTrackerCard(tracker) {
  const color = tracker.color || COLORS[0];
  const selectedDate = selectedDates[tracker.id] || today;

  const completed =
    occurrences[tracker.id]?.has(selectedDate) || false;

  const days = occurrences[tracker.id] || new Set();

  return `
    <article
      class="tracker-card"
      data-tracker-id="${tracker.id}"
      style="--tracker-color: ${color}"
    >

      <div class="tracker-card-top">

        <div class="tracker-card-title">
          <span class="tracker-color-dot"></span>
          <h3>${escapeHTML(tracker.name || "Untitled tracker")}</h3>
        </div>

      </div>

      <div class="tracker-card-controls">

        <input
          class="tracker-date-input"
          type="date"
          value="${selectedDate}"
          max="${today}"
          data-date-tracker="${tracker.id}"
          aria-label="Select date"
        >

        <button
          type="button"
          class="tracker-check-button ${completed ? "completed" : ""}"
          data-check-tracker="${tracker.id}"
          aria-label="${completed ? "Remove completion" : "Mark as completed"}"
          title="${completed ? "Completed" : "Mark as completed"}"
        >${completed ? "✓" : "∨"}</button>

      </div>

      <div class="tracker-calendar">

        <div class="tracker-months">
          ${renderMonthLabels()}
        </div>

        <div class="tracker-grid">
          ${renderYearGrid(tracker.id, days, color)}
        </div>

      </div>

      <div class="tracker-card-footer">
        <span>${days.size} completed days</span>
        <span>${new Date().getFullYear()}</span>
      </div>

    </article>
  `;
}

// ======================================================
// CALENDARIO ANNUALE
// ======================================================

function getYearDates(year) {
  const firstDay = new Date(year, 0, 1);
  const lastDay = new Date(year, 11, 31);

  // La griglia inizia dalla domenica della prima settimana.
  const start = new Date(firstDay);
  start.setDate(start.getDate() - start.getDay());

  const end = new Date(lastDay);
  end.setDate(end.getDate() + (6 - end.getDay()));

  const dates = [];

  const cursor = new Date(start);

  while (cursor <= end) {
    dates.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  return dates;
}

function renderMonthLabels() {
  const year = new Date().getFullYear();

  return Array.from({ length: 12 }, (_, index) => {
    const month = new Date(year, index, 1)
      .toLocaleDateString("en", { month: "short" });

    return `<span>${month}</span>`;
  }).join("");
}

function renderYearGrid(taskId, completedDates, color) {
  const year = new Date().getFullYear();
  const dates = getYearDates(year);

  return dates.map((date) => {
    const dateString = getLocalDateString(date);

    const isCurrentYear = date.getFullYear() === year;
    const isFuture = dateString > today;
    const isCompleted = completedDates.has(dateString);

    const week = Math.floor(
      (date.getTime() - getYearDates(year)[0].getTime()) /
      (7 * 24 * 60 * 60 * 1000)
    );

    const day = date.getDay();

    const style = isCompleted
      ? `background-color: ${color};`
      : "";

    return `
      <button
        type="button"
        class="tracker-day ${isCompleted ? "completed" : ""} ${isFuture || !isCurrentYear ? "outside" : ""}"
        style="${style}"
        data-calendar-date="${dateString}"
        data-calendar-tracker="${taskId}"
        title="${formatDate(dateString)}${isCompleted ? " · Completed" : ""}"
        ${isFuture || !isCurrentYear ? "disabled" : ""}
      ></button>
    `;
  }).join("");
}

// ======================================================
// SELEZIONE DATA
// ======================================================

trackerList.addEventListener("change", (event) => {
  const input = event.target.closest("[data-date-tracker]");

  if (!input) return;

  const taskId = input.dataset.dateTracker;
  const selectedDate = input.value;

  if (!selectedDate || selectedDate > today) return;

  selectedDates[taskId] = selectedDate;

  renderTrackers();
});

trackerList.addEventListener("click", async (event) => {
  const dayButton = event.target.closest("[data-calendar-date]");

  if (dayButton) {
    const taskId = dayButton.dataset.calendarTracker;
    const dateString = dayButton.dataset.calendarDate;

    selectedDates[taskId] = dateString;
    renderTrackers();
    return;
  }

  const checkButton = event.target.closest("[data-check-tracker]");

  if (checkButton) {
    await toggleOccurrence(checkButton.dataset.checkTracker);
  }
});

// ======================================================
// AGGIUNTA / RIMOZIONE OCCORRENZA
// ======================================================

async function toggleOccurrence(taskId) {
  if (!currentUser) return;

  const dateString = selectedDates[taskId] || today;
  const dateDocument = occurrenceDocument(taskId, dateString);

  const completed = occurrences[taskId]?.has(dateString) || false;

  try {
    if (completed) {
      await deleteDoc(dateDocument);
      occurrences[taskId].delete(dateString);
    } else {
      await setDoc(dateDocument, {
        quantity: 1
      });

      if (!occurrences[taskId]) {
        occurrences[taskId] = new Set();
      }

      occurrences[taskId].add(dateString);
    }

    renderTrackers();

  } catch (error) {
    console.error("Errore aggiornamento occorrenza:", error);
    alert("Unable to update tracker.");
  }
}

// ======================================================
// CREAZIONE TRACKER
// ======================================================

async function createTracker(event) {
  event.preventDefault();

  if (!currentUser) return;

  const nameInput = document.getElementById("tracker-name");
  const colorInput = document.getElementById("tracker-color");
  const submitButton = trackerForm.querySelector('[type="submit"]');

  const name = nameInput.value.trim();
  const color = colorInput.value;

  if (!name) return;

  submitButton.disabled = true;

  try {
    await addDoc(tasksCollection(), {
      name,
      color,
      createdAt: serverTimestamp()
    });

    closeTrackerModal();
    await loadTrackers();

  } catch (error) {
    console.error("Errore creazione tracker:", error);
    alert("Unable to create tracker.");
  } finally {
    submitButton.disabled = false;
  }
}

// ======================================================
// STATS
// ======================================================

function toggleStats() {
  showingStats = !showingStats;

  statsButton.classList.toggle("active", showingStats);
  statsButton.textContent = showingStats ? "←" : "%";
  statsButton.setAttribute(
    "aria-label",
    showingStats ? "Back to trackers" : "Show stats"
  );

  renderTrackers();
}

function renderStats() {
  const total = trackers.reduce((sum, tracker) => {
    return sum + (occurrences[tracker.id]?.size || 0);
  }, 0);

  trackerList.innerHTML = `
    <div class="tracker-stats">

      <div class="tracker-stats-summary">
        <span class="tracker-stats-label">TOTAL COMPLETIONS</span>
        <strong>${total}</strong>
      </div>

      ${trackers.map((tracker) => {
        const days = occurrences[tracker.id] || new Set();
        const count = days.size;

        const year = new Date().getFullYear();
        const yearCount = [...days].filter((date) =>
          date.startsWith(String(year))
        ).length;

        return `
          <div
            class="tracker-stat-row"
            style="--tracker-color: ${tracker.color || COLORS[0]}"
          >
            <span class="tracker-color-dot"></span>

            <div class="tracker-stat-info">
              <strong>${escapeHTML(tracker.name || "Untitled tracker")}</strong>
              <small>${yearCount} completions this year</small>
            </div>

            <strong>${count}</strong>
          </div>
        `;
      }).join("")}

    </div>
  `;
}

// ======================================================
// UTILITIES
// ======================================================

function escapeHTML(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[character]);
}
