
import { auth, db } from "./firebase.js";

import {
  collection,
  doc,
  getDocs,
  setDoc,
  deleteDoc,
  addDoc,  
  updateDoc,
  serverTimestamp,
  query,
  where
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

const nameInput = document.getElementById("tracker-name");
const colorInput = document.getElementById("tracker-color");
const deleteTrackerButton = document.getElementById("delete-tracker");

// ======================================================
// STATO
// ======================================================

let currentUser = null;
let trackers = [];
let occurrences = {};
let selectedDates = {};
let showingStats = false;
let isLoading = false;
let editingTrackerId = null;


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

// ======================================================
// FIRESTORE PATHS
// ======================================================

function trackersCollection() {
  return collection(db, "users", currentUser.uid, "trackers");
}

function trackerEntriesCollection() {
  return collection(db, "users", currentUser.uid, "trackerEntries");
}

function trackerEntryDocument(trackerId, dateString) {
  return doc(
    db,
    "users",
    currentUser.uid,
    "trackerEntries",
    `${trackerId}_${dateString}`
  );
}

// ======================================================
// INIZIALIZZAZIONE
// ======================================================

export function initTracker() {
  if (!panel || !trackerList || !sidebarButton || !trackerForm) {
    console.error("Tracker: elementi HTML non trovati.");
    return;
  }

  onAuthStateChanged(auth, (user) => {
    currentUser = user;

    if (!user) {
      trackers = [];
      occurrences = {};
      selectedDates = {};
      trackerList.innerHTML = "";
      return;
    }

    if (panel.classList.contains("open")) {
      loadTrackers();
    }
  });

  sidebarButton.addEventListener("click", openTrackerPanel);

  closePanelButton?.addEventListener("click", closeTrackerPanel);
  panelBackdrop?.addEventListener("click", closeTrackerPanel);

  addTrackerButton?.addEventListener("click", openTrackerModal);

  statsButton?.addEventListener("click", toggleStats);

  closeModalButton?.addEventListener("click", closeTrackerModal);
  modalBackdrop?.addEventListener("click", closeTrackerModal);

  trackerForm.addEventListener("submit", createTracker);

  // DELETE TRACKER
  deleteTrackerButton?.addEventListener("click", deleteTracker);

  nameInput?.addEventListener("input", () => {
    if (trackerPreview) {
      trackerPreview.textContent =
        nameInput.value.trim() || "Enter a tracker";
    }
  });

  trackerList.addEventListener("change", handleDateChange);
  trackerList.addEventListener("click", handleTrackerClick);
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
  showingStats = true;
  toggleStats()
}

// ======================================================
// MODAL
// ======================================================

export function openTrackerModal() {
  if (!modal || !trackerForm) return;

  editingTrackerId = null;
  trackerForm.reset();

  if (colorInput) colorInput.value = COLORS[0];

  if (trackerPreview) {
    trackerPreview.textContent = "Enter a tracker";
  }

  const submitButton = trackerForm.querySelector('[type="submit"]');

  if (submitButton) submitButton.textContent = "Create tracker";

  if (deleteTrackerButton) {
    deleteTrackerButton.hidden = true;
  }

  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  modalBackdrop?.classList.add("open");

  nameInput?.focus();
}



function openEditTrackerModal(trackerId) {
  const tracker = trackers.find((item) => item.id === trackerId);

  if (!tracker) return;

  editingTrackerId = trackerId;

  nameInput.value = tracker.name || "";
  colorInput.value = tracker.color || COLORS[0];

  if (trackerPreview) {
    trackerPreview.textContent = tracker.name || "Enter a tracker";
  }

  const submitButton = trackerForm.querySelector('[type="submit"]');

  if (submitButton) submitButton.textContent = "Save changes";

  if (deleteTrackerButton) {
    deleteTrackerButton.hidden = false;
  }

  modal.classList.add("open");
  modal.setAttribute("aria-hidden", "false");
  modalBackdrop?.classList.add("open");

  nameInput.focus();
}




function closeTrackerModal() {
  modal?.classList.remove("open");
  modal?.setAttribute("aria-hidden", "true");
  modalBackdrop?.classList.remove("open");

  editingTrackerId = null;

  if (deleteTrackerButton) {
    deleteTrackerButton.hidden = true;
  }
}

// ======================================================
// CARICAMENTO TRACKER E REGISTRAZIONI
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
    const [trackerSnapshot, entrySnapshot] = await Promise.all([
      getDocs(trackersCollection()),
      getDocs(trackerEntriesCollection())
    ]);
    
    trackers = trackerSnapshot.docs.map((document) => ({
      id: document.id,
      ...document.data()
    }));

    trackers.sort((a, b) =>
      (a.name || "").localeCompare(b.name || "")
    );

    occurrences = {};

    trackers.forEach((tracker) => {
      occurrences[tracker.id] = new Set();
    });

    entrySnapshot.docs.forEach((document) => {
      const entry = document.data();

      if (
        entry.trackerId &&
        entry.date &&
        occurrences[entry.trackerId]
      ) {
        occurrences[entry.trackerId].add(entry.date);
      }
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
          >${completed ? "✓" : "✓"}</button>

        </div>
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
        <span>${days.size} completed days this year</span>
        <span>${new Date().getFullYear()}</span>
      </div>

    </article>
  `;
}

// ======================================================
// CALENDARIO ANNUALE
// ======================================================
function getHistoryStartYear() {
  const allDates = trackers.flatMap((tracker) => {
    return [...(occurrences[tracker.id] || [])];
  });

  if (!allDates.length) {
    return new Date().getFullYear();
  }

  const firstDate = allDates.sort()[0];

  return Number(firstDate.slice(0, 4));
}



function getYearDates(year) {
  const firstDay = new Date(year, 0, 1);
  const lastDay = new Date(year, 11, 31);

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

function renderStatsYearGrid(year) {
  const dates = getYearDates(year);
  const dailyCompletions = {};

  trackers.forEach((tracker) => {
    const days = occurrences[tracker.id] || new Set();
    const color = tracker.color || COLORS[0];

    days.forEach((dateString) => {
      if (!dailyCompletions[dateString]) {
        dailyCompletions[dateString] = [];
      }

      dailyCompletions[dateString].push({
        name: tracker.name || "Untitled tracker",
        color
      });
    });
  });

  return dates.map((date) => {
    const dateString = getLocalDateString(date);

    const isCurrentYear = date.getFullYear() === year;
    const isFuture = dateString > today;

    const completedTrackers = dailyCompletions[dateString] || [];

    const colors = [
      ...new Set(completedTrackers.map((item) => item.color))
    ];

    let background = "";

    if (colors.length === 1) {
      background = colors[0];
    } else if (colors.length > 1) {
      const stops = colors.map((color, index) => {
        const position = (index / (colors.length - 1)) * 100;
        return `${color} ${position}%`;
      });

      background = `linear-gradient(135deg, ${stops.join(", ")})`;
    }

    const style = background
      ? `background: ${background};`
      : "";

    const tooltip = completedTrackers.length
      ? `${formatDate(dateString)}\n${completedTrackers
          .map((item) => item.name)
          .join(", ")}`
      : formatDate(dateString);

    return `
      <div
        class="tracker-day ${completedTrackers.length ? "completed" : ""} ${isFuture || !isCurrentYear ? "outside" : ""}"
        style="${style}"
        title="${escapeHTML(tooltip)}"
      ></div>
    `;
  }).join("");
}

// ======================================================
// SELEZIONE DATA
// ======================================================

function handleDateChange(event) {
  const input = event.target.closest("[data-date-tracker]");

  if (!input) return;

  const trackerId = input.dataset.dateTracker;
  const selectedDate = input.value;

  if (!selectedDate || selectedDate > today) return;

  selectedDates[trackerId] = selectedDate;

  renderTrackers();
}

async function handleTrackerClick(event) {
  // Click sul calendario: seleziona la data
  const dayButton = event.target.closest("[data-calendar-date]");

  if (dayButton) {
    const trackerId = dayButton.dataset.calendarTracker;
    const dateString = dayButton.dataset.calendarDate;

    selectedDates[trackerId] = dateString;
    renderTrackers();
    return;
  }

  // Click sulla spunta: completa o rimuove
  const checkButton = event.target.closest("[data-check-tracker]");

  if (checkButton) {
    await toggleOccurrence(checkButton.dataset.checkTracker);
    return;
  }

  // Non aprire il modal cliccando sui controlli o sul calendario
  if (event.target.closest(".tracker-card-controls, .tracker-calendar")) {
    return;
  }

  // Click sul resto della card: modifica
  const card = event.target.closest(".tracker-card");

  if (card) {
    openEditTrackerModal(card.dataset.trackerId);
  }
}

// ======================================================
// AGGIUNTA / RIMOZIONE REGISTRAZIONE
// ======================================================

async function toggleOccurrence(trackerId) {
  if (!currentUser) return;

  const dateString = selectedDates[trackerId] || today;
  const entryDocument = trackerEntryDocument(trackerId, dateString);

  const completed =
    occurrences[trackerId]?.has(dateString) || false;

  try {
    if (completed) {
      await deleteDoc(entryDocument);
      occurrences[trackerId].delete(dateString);
    } else {
      await setDoc(entryDocument, {
        trackerId,
        date: dateString,
        createdAt: serverTimestamp()
      });

      if (!occurrences[trackerId]) {
        occurrences[trackerId] = new Set();
      }

      occurrences[trackerId].add(dateString);
    }

    renderTrackers();

  } catch (error) {
    console.error("Errore aggiornamento tracker:", error);
    alert("Unable to update tracker.");
  }
}

// ======================================================
// CREAZIONE TRACKER
// ======================================================

async function createTracker(event) {
  event.preventDefault();

  if (!currentUser || !nameInput || !colorInput) return;

  const submitButton = trackerForm.querySelector('[type="submit"]');

  const name = nameInput.value.trim();
  const color = colorInput.value;

  if (!name) return;

  if (submitButton) submitButton.disabled = true;

  try {
    if (editingTrackerId) {
      const trackerRef = doc(
        db,
        "users",
        currentUser.uid,
        "trackers",
        editingTrackerId
      );

      await updateDoc(trackerRef, {
        name,
        color
      });

    } else {
      await addDoc(trackersCollection(), {
        name,
        color,
        createdAt: serverTimestamp()
      });
    }

    editingTrackerId = null;
    closeTrackerModal();

    await loadTrackers();

  } catch (error) {
    console.error("Errore salvataggio tracker:", error);
    alert("Unable to save tracker.");
  } finally {
    if (submitButton) submitButton.disabled = false;
  }
}



async function deleteTracker() {
  if (!currentUser || !editingTrackerId) return;

  const trackerId = editingTrackerId;

  const confirmed = confirm(
    "Are you sure you want to delete this tracker and all its entries?"
  );

  if (!confirmed) return;

  deleteTrackerButton.disabled = true;

  try {
    // Recupera tutte le registrazioni associate
    const entriesQuery = query(
      trackerEntriesCollection(),
      where("trackerId", "==", trackerId)
    );

    const snapshot = await getDocs(entriesQuery);

    // Elimina le registrazioni
    await Promise.all(
      snapshot.docs.map((entry) => deleteDoc(entry.ref))
    );

    // Elimina il tracker
    await deleteDoc(
      doc(db, "users", currentUser.uid, "trackers", trackerId)
    );

    delete occurrences[trackerId];
    delete selectedDates[trackerId];

    editingTrackerId = null;

    closeTrackerModal();
    await loadTrackers();

  } catch (error) {
    console.error("Errore eliminazione tracker:", error);
    alert("Unable to delete tracker.");
  } finally {
    deleteTrackerButton.disabled = false;
  }
}




// ======================================================
// STATS
// ======================================================

function toggleStats() {
  showingStats = !showingStats;

  if (statsButton) {
    statsButton.classList.toggle("active", showingStats);
    statsButton.textContent = showingStats ? "←" : "%";

    statsButton.setAttribute(
      "aria-label",
      showingStats ? "Back to trackers" : "Show stats"
    );
  }

  renderTrackers();
}


// ======================================================
// CALENDARIO STATISTICHE AGGREGATO
// ======================================================

function renderStatsYearGrid() {
  const year = new Date().getFullYear();
  const dates = getYearDates(year);

  // Raggruppa i completamenti per giornata
  const dailyCompletions = {};

  trackers.forEach((tracker) => {
    const days = occurrences[tracker.id] || new Set();
    const color = tracker.color || COLORS[0];

    days.forEach((dateString) => {
      if (!dailyCompletions[dateString]) {
        dailyCompletions[dateString] = [];
      }

      dailyCompletions[dateString].push({
        name: tracker.name || "Untitled tracker",
        color
      });
    });
  });

  return dates.map((date) => {
    const dateString = getLocalDateString(date);

    const isCurrentYear = date.getFullYear() === year;
    const isFuture = dateString > today;

    const completedTrackers = dailyCompletions[dateString] || [];

    // Evita di ripetere lo stesso colore
    const colors = [
      ...new Set(completedTrackers.map((item) => item.color))
    ];

    let background = "";

    if (colors.length === 1) {
      background = colors[0];
    } else if (colors.length > 1) {
      const stops = colors.map((color, index) => {
        const position = (index / (colors.length - 1)) * 100;
        return `${color} ${position}%`;
      });
    
      background = `linear-gradient(135deg, ${stops.join(", ")})`;
    }

    const style = background
      ? `background: ${background};`
      : "";

    const tooltip = completedTrackers.length
      ? `${formatDate(dateString)}\n${completedTrackers
          .map((item) => item.name)
          .join(", ")}`
      : formatDate(dateString);

    return `
      <div
        class="tracker-day ${completedTrackers.length ? "completed" : ""} ${isFuture || !isCurrentYear ? "outside" : ""}"
        style="${style}"
        title="${escapeHTML(tooltip)}"
      ></div>
    `;
  }).join("");
}




function getMonthlyOccurrences(tracker = null) {
  const year = new Date().getFullYear();

  const monthlyCounts = Array(12).fill(0);

  const selectedTrackers = tracker ? [tracker] : trackers;

  selectedTrackers.forEach((item) => {
    const days = occurrences[item.id] || new Set();

    days.forEach((dateString) => {
      const [entryYear, entryMonth] = dateString.split("-").map(Number);

      if (entryYear === year) {
        monthlyCounts[entryMonth - 1]++;
      }
    });
  });

  return monthlyCounts;
}


function getMonthlyTrend(current, previous) {
  const difference = current - previous;

  if (difference > 0) {
    return {
      text: `↑ ${difference} vs last month`,
      className: "positive"
    };
  }

  if (difference < 0) {
    return {
      text: `↓ ${Math.abs(difference)} vs last month`,
      className: "negative"
    };
  }

  return {
    text: "— No change",
    className: "neutral"
  };
}


function renderMonthlyChart(tracker) {
  const startYear = getHistoryStartYear();
  const currentYear = new Date().getFullYear();

  const days = occurrences[tracker.id] || new Set();

  const monthlyCounts = [];

  for (let year = startYear; year <= currentYear; year++) {
    for (let month = 0; month < 12; month++) {
      const count = [...days].filter((dateString) => {
        const [entryYear, entryMonth] = dateString
          .split("-")
          .map(Number);

        return entryYear === year && entryMonth === month + 1;
      }).length;

      // Non mostrare i mesi futuri
      const isFuture =
        year === currentYear &&
        month > new Date().getMonth();

      if (!isFuture) {
        monthlyCounts.push({
          year,
          month,
          count
        });
      }
    }
  }

  const maxCount = Math.max(
    ...monthlyCounts.map((item) => item.count),
    1
  );

  return `
    <div class="tracker-monthly-chart-scroll">

      <div class="tracker-monthly-chart">

        ${monthlyCounts.map((item) => {
          const height = item.count > 0
            ? Math.max((item.count / maxCount) * 100, 3)
            : 2;

          const monthLabel = new Date(
            item.year,
            item.month,
            1
          ).toLocaleDateString("it-IT", {
            month: "short"
          });

          const isJanuary = item.month === 0;

          return `
            <div class="tracker-chart-column">

              <span class="tracker-chart-value">
                ${item.count || ""}
              </span>

              <div class="tracker-chart-bar-container">
                <div
                  class="tracker-chart-bar"
                  style="
                    height: ${height}%;
                    background: ${tracker.color || COLORS[0]};
                  "
                ></div>
              </div>

              <span class="tracker-chart-month">
                ${monthLabel}
              </span>

              ${isJanuary ? `
                <span class="tracker-chart-year">
                  ${item.year}
                </span>
              ` : ""}

            </div>
          `;
        }).join("")}

      </div>

    </div>
  `;
}




function renderStats() {
  const startYear = getHistoryStartYear();
  const currentYear = new Date().getFullYear();

  const years = [];

  for (let year = startYear; year <= currentYear; year++) {
    years.push(year);
  }

  const currentMonth = new Date().getMonth();

  const previousMonth = currentMonth === 0
    ? 11
    : currentMonth - 1;

  const currentYearValue = new Date().getFullYear();

  trackerList.innerHTML = `
    <div class="tracker-stats">

      <!-- ALL-TIME CALENDAR -->

      <div class="tracker-stats-section">

        <span class="tracker-stats-label">
          ACTIVITY HISTORY
        </span>

        <div class="tracker-stats-calendar-scroll">

          <div class="tracker-stats-calendar-years">

            ${years.map((year) => `
              <div class="tracker-stats-year">

                <div class="tracker-stats-year-label">
                  ${year}
                </div>

                <div class="tracker-calendar">

                  <div class="tracker-months">
                    ${renderMonthLabels()}
                  </div>

                  <div class="tracker-grid">
                    ${renderStatsYearGrid(year)}
                  </div>

                </div>

              </div>
            `).join("")}

          </div>

        </div>

        <div class="tracker-stats-calendar-footer">
          <span>All trackers</span>
          <span>${startYear} – ${currentYear}</span>
        </div>

      </div>


      <!-- INDIVIDUAL MONTHLY CHARTS -->

      <div class="tracker-stats-section">

        <span class="tracker-stats-label">
          MONTHLY ACTIVITY
        </span>

        <div class="tracker-stats-charts">

          ${trackers.map((tracker) => {
            const monthly = getMonthlyOccurrences(tracker);

            const currentCount = monthly[currentMonth];
            const previousCount = monthly[previousMonth];

            const trend = getMonthlyTrend(
              currentCount,
              previousCount
            );

            return `
              <div class="tracker-stats-chart-card">

                <div class="tracker-stats-chart-header">

                  <div class="tracker-stat-info">
                    <strong>
                      ${escapeHTML(tracker.name || "Untitled tracker")}
                    </strong>

                    <small>
                      ${currentCount} this month

                      <span class="tracker-stat-trend ${trend.className}">
                        ${trend.text}
                      </span>
                    </small>
                  </div>

                  <span
                    class="tracker-color-dot"
                    style="--tracker-color: ${tracker.color || COLORS[0]}"
                  ></span>

                </div>

                ${renderMonthlyChart(tracker)}

              </div>
            `;
          }).join("")}

        </div>

      </div>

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
