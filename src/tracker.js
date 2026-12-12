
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

// NUMERIC VALUE
const valueEnabledInput = document.getElementById("tracker-value-enabled");
const valueFields = document.getElementById("tracker-value-fields");
const valueLabelInput = document.getElementById("tracker-value-label");
const valueUnitInput = document.getElementById("tracker-value-unit");

// TAGS
const tagsEnabledInput = document.getElementById("tracker-tags-enabled");
const tagsFields = document.getElementById("tracker-tags-fields");
const tagsListInput = document.getElementById("tracker-tags-list");

// ======================================================
// STATO
// ======================================================

let currentUser = null;
let trackers = [];
let occurrences = {};
let entries = {};
let selectedDates = {};

let entryEditor = null;
let entryDraft = null;

let animateEntryEditor = false;
let selectedStatsTrackerId = null;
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
      entries = {};
      entryEditor = null;
      entryDraft = null;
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

  valueEnabledInput?.addEventListener("change", () => {
    valueFields.hidden = !valueEnabledInput.checked;
  });
  
  tagsEnabledInput?.addEventListener("change", () => {
    tagsFields.hidden = !tagsEnabledInput.checked;
  });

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
  trackerList.addEventListener("input", handleEntryEditorInput);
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

  if (valueFields) valueFields.hidden = true;
  if (tagsFields) tagsFields.hidden = true;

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

  // NUMERIC VALUE
  const valueEnabled = tracker.valueEnabled === true;
  
  valueEnabledInput.checked = valueEnabled;
  valueFields.hidden = !valueEnabled;
  
  valueLabelInput.value = tracker.valueLabel || "";
  valueUnitInput.value = tracker.valueUnit || "";
  
  // TAGS
  const tagsEnabled = tracker.tagsEnabled === true;
  
  tagsEnabledInput.checked = tagsEnabled;
  tagsFields.hidden = !tagsEnabled;
  
  tagsListInput.value = Array.isArray(tracker.tags)
    ? tracker.tags.join(", ")
    : "";
  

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
    entries = {};
    
    trackers.forEach((tracker) => {
      occurrences[tracker.id] = new Set();
      entries[tracker.id] = {};
    });
    
    entrySnapshot.docs.forEach((document) => {
      const entry = document.data();
    
      if (
        entry.trackerId &&
        entry.date &&
        occurrences[entry.trackerId]
      ) {
        occurrences[entry.trackerId].add(entry.date);
    
        entries[entry.trackerId][entry.date] = {
          value: entry.value ?? null,
          tags: Array.isArray(entry.tags) ? entry.tags : []
        };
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


function hasEntryOptions(tracker) {
  return (
    tracker.valueEnabled === true ||
    (
      tracker.tagsEnabled === true &&
      Array.isArray(tracker.tags) &&
      tracker.tags.length > 0
    )
  );
}


function renderEntryEditor(tracker) {
  const value = entryDraft?.value ?? "";
  const selectedTags = entryDraft?.tags || [];

  return `
    <div class="tracker-entry-editor">

      ${
        tracker.valueEnabled
          ? `
            <div class="tracker-entry-field">
              <label>
                ${escapeHTML(tracker.valueLabel || "Value")}
                ${tracker.valueUnit
                  ? `(${escapeHTML(tracker.valueUnit)})`
                  : ""}
              </label>

              <input
                type="number"
                step="any"
                class="tracker-entry-value"
                value="${escapeHTML(value)}"
                placeholder="Enter value"
              >
            </div>
          `
          : ""
      }

      ${
        tracker.tagsEnabled &&
        Array.isArray(tracker.tags) &&
        tracker.tags.length
          ? `
            <div class="tracker-entry-field">
              <label>Tags</label>

              <div class="tracker-entry-tags">
                ${tracker.tags.map((tag, index) => `
                  <button
                    type="button"
                    class="tracker-entry-tag ${
                      selectedTags.includes(tag) ? "selected" : ""
                    }"
                    data-entry-tag-index="${index}"
                  >
                    ${escapeHTML(tag)}
                  </button>
                `).join("")}
              </div>
            </div>
          `
          : ""
      }

      <div class="tracker-entry-actions">
        <button
          type="button"
          class="tracker-entry-cancel"
          data-entry-cancel
        >
          Cancel
        </button>

        <button
          type="button"
          class="tracker-entry-confirm"
          data-entry-confirm
        >
          Confirm
        </button>
      </div>

    </div>
  `;
}




function renderTrackerCard(tracker) {
  const color = tracker.color || COLORS[0];
  const selectedDate = selectedDates[tracker.id] || today;

  const completed =
    occurrences[tracker.id]?.has(selectedDate) || false;

  const days = occurrences[tracker.id] || new Set();

  const editorOpen =
    entryEditor?.trackerId === tracker.id &&
    entryEditor?.date === selectedDate;

  return `
    <article
      class="tracker-card ${editorOpen ? "entry-editor-open" : ""}"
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

          <div
            class="tracker-check-button ${completed ? "completed" : ""} ${editorOpen ? "editor-open" : ""}
${editorOpen && animateEntryEditor ? "animate-open" : ""}"
            data-check-tracker="${tracker.id}"
            role="button"
            tabindex="${editorOpen ? "-1" : "0"}"
            aria-label="${completed ? "Remove completion" : "Mark as completed"}"
            title="${completed ? "Completed" : "Mark as completed"}"
          >
            ${
              editorOpen
                ? renderEntryEditor(tracker)
                : "✓"
            }
          </div>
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

function renderYearGrid(trackerId, completedDates, color) {
  const year = new Date().getFullYear();
  const dates = getYearDates(year);

  return dates.map((date) => {
    const dateString = getLocalDateString(date);

    const isCurrentYear = date.getFullYear() === year;
    const isFuture = dateString > today;
    
    const isCompleted = completedDates.has(dateString);
    const entry = entries[trackerId]?.[dateString];
    
    const details = [];
    
    if (entry?.value !== null && entry?.value !== undefined) {
      const valueLabel = trackers.find(
        (tracker) => tracker.id === trackerId
      )?.valueLabel || "Value";
    
      const valueUnit = trackers.find(
        (tracker) => tracker.id === trackerId
      )?.valueUnit || "";
    
      details.push(
        `${valueLabel}: ${entry.value}${valueUnit ? ` ${valueUnit}` : ""}`
      );
    }
    
    if (entry?.tags?.length) {
      details.push(`Tags: ${entry.tags.join(", ")}`);
    }
    
    const ariaLabel = [
      formatDate(dateString),
      ...(isCompleted ? ["Completed"] : []),
      ...details
    ].join(" · ");
    
    const style = isCompleted
      ? `background-color: ${color};`
      : "";
    
    return `
      <button
        type="button"
        class="tracker-day ${isCompleted ? "completed" : ""} ${isFuture || !isCurrentYear ? "outside" : ""}"
        style="${style}"
        data-calendar-date="${dateString}"
        data-calendar-tracker="${trackerId}"
        aria-label="${escapeHTML(ariaLabel)}"
        title="${escapeHTML(ariaLabel)}"
        ${isFuture || !isCurrentYear ? "disabled" : ""}
      ></button>
    `;
  }).join("");
}


function handleEntryEditorInput(event) {
  if (!event.target.matches(".tracker-entry-value")) return;
  if (!entryDraft) return;

  entryDraft.value = event.target.value;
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
  entryEditor = null;
  entryDraft = null;

  renderTrackers();
}

async function handleTrackerClick(event) {
  // Selezione tracker nelle statistiche
  const statsTrackerButton = event.target.closest("[data-stats-tracker]");

  if (statsTrackerButton) {
    selectedStatsTrackerId = statsTrackerButton.dataset.statsTracker;
    renderStats();
    return;
  }
  
  // Click sul calendario: seleziona la data
  const dayButton = event.target.closest("[data-calendar-date]");

  if (dayButton) {
    const trackerId = dayButton.dataset.calendarTracker;
    const dateString = dayButton.dataset.calendarDate;

    selectedDates[trackerId] = dateString;
    entryEditor = null;
    entryDraft = null;
    renderTrackers();
    return;
  }

  // Click sulla spunta: completa o rimuove
  // CONFERMA REGISTRAZIONE
  if (event.target.closest("[data-entry-confirm]")) {
    if (!entryEditor) return;
  
    await saveEntryOccurrence(
      entryEditor.trackerId,
      entryEditor.date
    );
  
    return;
  }
  
  // ANNULLA REGISTRAZIONE
  if (event.target.closest("[data-entry-cancel]")) {
    entryEditor = null;
    entryDraft = null;
    renderTrackers();
    return;
  }
  
  // SELEZIONE TAG
  const tagButton = event.target.closest("[data-entry-tag-index]");
  
  if (tagButton) {
    if (!entryEditor || !entryDraft) return;
  
    const tracker = trackers.find(
      (item) => item.id === entryEditor.trackerId
    );
  
    const tag = tracker?.tags?.[
      Number(tagButton.dataset.entryTagIndex)
    ];
  
    if (!tag) return;
  
    const selected = entryDraft.tags.includes(tag);
  
    entryDraft.tags = selected
      ? entryDraft.tags.filter((item) => item !== tag)
      : [...entryDraft.tags, tag];
  
    renderTrackers();
    return;
  }
  
  // CLICK SULLA SPUNTA
  const checkButton = event.target.closest("[data-check-tracker]");
  
  if (checkButton) {
    const trackerId = checkButton.dataset.checkTracker;
    // Se il click avviene dentro l'editor,
    // non trattarlo come un nuovo click sulla spunta.
    if (event.target.closest(".tracker-entry-editor")) {
      return;
    }
    
    const tracker = trackers.find(
      (item) => item.id === trackerId
    );
  
    const dateString = selectedDates[trackerId] || today;
    const completed = occurrences[trackerId]?.has(dateString) || false;
  
    // Se già completato, rimuove direttamente
    if (completed) {
      await toggleOccurrence(trackerId);
      return;
    }
  
    // Se il modulo è già aperto, lo chiude
    if (
      entryEditor?.trackerId === trackerId &&
      entryEditor?.date === dateString
    ) {
      entryEditor = null;
      entryDraft = null;
      renderTrackers();
      return;
    }
  
    // Tracker semplice: completa immediatamente
    if (!hasEntryOptions(tracker)) {
      await toggleOccurrence(trackerId);
      return;
    }
  
    // Tracker configurato: apre il modulo
    animateEntryEditor = true;
    entryEditor = {
      trackerId,
      date: dateString
    };
  
    entryDraft = {
      value: "",
      tags: []
    };
  
    renderTrackers();
    animateEntryEditor = false;
    return;
  }

  // Non aprire il modal cliccando sui controlli o sul calendario
  if (event.target.closest(".tracker-card-controls, .tracker-calendar, .tracker-entry-editor")) {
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
async function saveEntryOccurrence(trackerId, dateString) {
  if (!currentUser || !entryDraft) return;

  const tracker = trackers.find(
    (item) => item.id === trackerId
  );

  if (!tracker) return;

  const entryData = {
    trackerId,
    date: dateString,
    createdAt: serverTimestamp()
  };

  // Salva il valore numerico solo se compilato
  if (tracker.valueEnabled && entryDraft.value.trim() !== "") {
    const numericValue = Number(entryDraft.value);

    if (!Number.isFinite(numericValue)) {
      alert("Please enter a valid number.");
      return;
    }

    entryData.value = numericValue;
  }

  // Salva i tag selezionati
  if (tracker.tagsEnabled && entryDraft.tags.length) {
    entryData.tags = [...entryDraft.tags];
  }

  try {
    await setDoc(
      trackerEntryDocument(trackerId, dateString),
      entryData
    );

    if (!occurrences[trackerId]) {
      occurrences[trackerId] = new Set();
    }

    if (!entries[trackerId]) {
      entries[trackerId] = {};
    }

    occurrences[trackerId].add(dateString);

    entries[trackerId][dateString] = {
      value: entryData.value ?? null,
      tags: entryData.tags ?? []
    };

    entryEditor = null;
    entryDraft = null;

    renderTrackers();

  } catch (error) {
    console.error("Errore salvataggio registrazione:", error);
    alert("Unable to save entry.");
  }
}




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
    
      if (entries[trackerId]) {
        delete entries[trackerId][dateString];
      }
    
      entryEditor = null;
      entryDraft = null;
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
      if (!entries[trackerId]) {
        entries[trackerId] = {};
      }
      
      entries[trackerId][dateString] = {
        value: null,
        tags: []
      };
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
  
  // NUMERIC VALUE
  const valueEnabled = valueEnabledInput.checked;
  const valueLabel = valueLabelInput.value.trim();
  const valueUnit = valueUnitInput.value.trim();
  
  // TAGS
  const tagsEnabled = tagsEnabledInput.checked;
  
  const tags = tagsListInput.value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean)
    .filter((tag, index, array) =>
      array.findIndex(
        (item) => item.toLowerCase() === tag.toLowerCase()
      ) === index
    );
  
  const trackerConfig = {
    valueEnabled,
    valueLabel: valueEnabled ? valueLabel : "",
    valueUnit: valueEnabled ? valueUnit : "",
    tagsEnabled,
    tags: tagsEnabled ? tags : []
  };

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
        color,
        ...trackerConfig
      });

    } else {
      await addDoc(trackersCollection(), {
        name,
        color,
        ...trackerConfig,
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
    delete entries[trackerId];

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

// ======================================================
// STATISTICHE
// ======================================================

function getHistoryStartDate() {
  const dates = trackers.flatMap((tracker) =>
    [...(occurrences[tracker.id] || new Set())]
  );

  if (!dates.length) return today;

  return dates.sort()[0];
}


// ======================================================
// CALENDARIO STATISTICHE
// ======================================================

function getStatsYearDates(startDate, endDate) {
  const dates = [];

  const cursor = new Date(`${startDate}T12:00:00`);
  const end = new Date(`${endDate}T12:00:00`);

  while (cursor <= end) {
    dates.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  return dates;
}


function renderStatsYearGrid(year, startDate, endDate) {
  const dates = getStatsYearDates(startDate, endDate);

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

  return dates.map((date, index) => {
    const dateString = getLocalDateString(date);
    const completedTrackers = dailyCompletions[dateString] || [];

    const colors = [
      ...new Set(completedTrackers.map((item) => item.color))
    ];

    let background = "";

    if (colors.length === 1) {
      background = colors[0];
    } else if (colors.length > 1) {
      const stops = colors.map((color, i) => {
        const position = (i / (colors.length - 1)) * 100;
        return `${color} ${position}%`;
      });

      background = `linear-gradient(135deg, ${stops.join(", ")})`;
    }

    const style = [
      index === 0 ? `grid-column-start: ${date.getDay() + 1}` : "",
      background ? `background: ${background}` : ""
    ].filter(Boolean).join(";");

    const tooltip = completedTrackers.length
      ? `${formatDate(dateString)}\n${completedTrackers
          .map((item) => item.name)
          .join(", ")}`
      : formatDate(dateString);

    return `
      <div
        class="tracker-day ${completedTrackers.length ? "completed" : ""}"
        style="${style}"
        title="${escapeHTML(tooltip)}"
      ></div>
    `;
  }).join("");
}


function renderStatsCalendar(startDate) {
  const [year, month] = startDate.split("-").map(Number);

  // Partenza dalla domenica precedente al primo giorno del mese iniziale
  const gridStart = new Date(year, month - 1, 1, 12);
  gridStart.setDate(gridStart.getDate() - gridStart.getDay());

  const gridEnd = new Date(`${today}T12:00:00`);
  const dates = [];

  const cursor = new Date(gridStart);

  while (cursor <= gridEnd) {
    dates.push(new Date(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }

  const totalWeeks = Math.ceil(dates.length / 7);

  const getWeekIndex = (date) => {
    const dateUTC = Date.UTC(
      date.getFullYear(),
      date.getMonth(),
      date.getDate()
    );
  
    const startUTC = Date.UTC(
      gridStart.getFullYear(),
      gridStart.getMonth(),
      gridStart.getDate()
    );
  
    return Math.floor((dateUTC - startUTC) / (7 * 86400000));
  };

  // Raggruppa le occorrenze per giorno
  const dailyCompletions = {};

  trackers.forEach((tracker) => {
    const days = occurrences[tracker.id] || new Set();

    days.forEach((dateString) => {
      if (!dailyCompletions[dateString]) {
        dailyCompletions[dateString] = [];
      }

      dailyCompletions[dateString].push({
        name: tracker.name || "Untitled tracker",
        color: tracker.color || COLORS[0]
      });
    });
  });

  // Etichette dei mesi
  const monthLabels = [];
  const monthCursor = new Date(year, month - 1, 1, 12);

  while (monthCursor <= gridEnd) {
    const weekIndex = getWeekIndex(monthCursor);

    monthLabels.push(`
      <span
        class="tracker-stats-month"
        style="left: ${weekIndex * 17}px"
      >
        ${monthCursor.toLocaleDateString("en", {
          month: "short"
        })}
        ${monthCursor.getMonth() === 0
          ? `<span class="tracker-stats-year-label">${String(
              monthCursor.getFullYear()
            ).slice(-2)}</span>`
          : ""}
      </span>
    `);

    monthCursor.setMonth(monthCursor.getMonth() + 1);
  }

  // Celle del calendario
  const daysHTML = dates.map((date) => {
    const dateString = getLocalDateString(date);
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

    const weekIndex = getWeekIndex(date);
    
    const style = [
      `grid-column: ${weekIndex + 1}`,
      `grid-row: ${date.getDay() + 1}`,
      background ? `background: ${background}` : ""
    ].filter(Boolean).join(";");

    const tooltip = completedTrackers.length
      ? `${formatDate(dateString)}\n${completedTrackers
          .map((item) => item.name)
          .join(", ")}`
      : formatDate(dateString);

    return `
      <div
        class="tracker-stats-day ${completedTrackers.length ? "completed" : ""}"
        style="${style}"
        title="${escapeHTML(tooltip)}"
      >
        <span>${date.getDate()}</span>
      </div>
    `;
  }).join("");

  return `
    <div class="tracker-stats-calendar-scroll">
      <div class="tracker-stats-calendar-content">

        <div
          class="tracker-stats-months"
          style="width: ${totalWeeks * 17}px"
        >
          ${monthLabels.join("")}
        </div>

        <div
          class="tracker-stats-grid"
          style="grid-template-columns: repeat(${totalWeeks}, 13px)"
        >
          ${daysHTML}
        </div>

        <div class="tracker-stats-calendar-footer">
          <span>All trackers</span>
        </div>

      </div>
    </div>
  `;
}

// ======================================================
// GRAFICO OCCORRENZE MENSILI
// ======================================================


function renderMonthlyChart(startDate) {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonth = now.getMonth();

  if (!startDate || !trackers.length) {
    return `<div class="tracker-chart-empty">No activity yet</div>`;
  }

  const [firstYear, firstMonth] = startDate.split("-").map(Number);

  const months = [];
  const cursor = new Date(firstYear, firstMonth - 1, 1);

  while (
    cursor.getFullYear() < currentYear ||
    (cursor.getFullYear() === currentYear &&
      cursor.getMonth() <= currentMonth)
  ) {
    months.push({
      year: cursor.getFullYear(),
      month: cursor.getMonth(),
      label: cursor.toLocaleDateString("en", {
        month: "short",
        year: "2-digit"
      })
    });

    cursor.setMonth(cursor.getMonth() + 1);
  }

  // Conteggio mensile separato per ogni tracker
  const monthlyData = months.map((month) => ({
    ...month,
    counts: trackers.map((tracker) => {
      const days = occurrences[tracker.id] || new Set();

      return [...days].filter((dateString) => {
        const [year, entryMonth] = dateString.split("-").map(Number);

        return (
          year === month.year &&
          entryMonth - 1 === month.month
        );
      }).length;
    })
  }));

  const maxCount = Math.max(
    0,
    ...monthlyData.flatMap((month) => month.counts)
  );

  const step = Math.max(1, Math.ceil(maxCount / 4));
  const axisMax = step * 4;

  const gridLines = Array.from({ length: 5 }, (_, index) => {
    const value = axisMax - index * step;
    const position = index * 25;

    return `
      <div
        class="tracker-chart-axis-label"
        style="top: ${position}%"
      >${value}</div>

      <div
        class="tracker-chart-gridline"
        style="top: ${position}%"
      ></div>
    `;
  }).join("");

  const bars = monthlyData.map((month) => `
    <div class="tracker-chart-month-group">
      ${trackers.map((tracker, index) => {
        const count = month.counts[index];
        const height = (count / axisMax) * 100;
        const color = tracker.color || COLORS[0];

        const tooltip =
          `${tracker.name || "Untitled tracker"} · ${month.label}: ${count}`;

        return `
        <div
          class="tracker-chart-bar"
          style="
            height: ${height}%;
            background-color: ${color};
          "
          title="${escapeHTML(tooltip)}"
          aria-label="${escapeHTML(tooltip)}"
        >
          ${count > 0 ? `<span class="tracker-chart-bar-value">${count}</span>` : ""}
        </div>
      `;
      }).join("")}
    </div>
  `).join("");

  const monthLabels = monthlyData.map((month) => `
    <span class="tracker-chart-month">
      ${month.label}
    </span>
  `).join("");

  const legend = trackers.map((tracker) => `
    <div class="tracker-chart-legend-item">
      <span
        class="tracker-chart-legend-dot"
        style="background-color: ${tracker.color || COLORS[0]}"
      ></span>
      <span>${escapeHTML(tracker.name || "Untitled tracker")}</span>
    </div>
  `).join("");

  return `
    <div class="tracker-monthly-chart-wrapper">
  
      <div class="tracker-chart-main">
  
        <div class="tracker-chart-axis">
          ${gridLines.replace(
            /<div class="tracker-chart-gridline"[\s\S]*?<\/div>/g,
            ""
          )}
        </div>
  
        <div class="tracker-monthly-chart-scroll">
          <div class="tracker-monthly-chart">
  
            <div class="tracker-chart-plot">
  
              <div class="tracker-chart-bars">
                ${bars}
              </div>
  
            </div>
  
            <div class="tracker-chart-months">
              ${monthLabels}
            </div>
  
          </div>
        </div>
  
      </div>
  
      <div class="tracker-chart-legend">
        ${legend}
      </div>
  
    </div>
  `;
}




function getTrackerStatsMonths(trackerId, useValues = false) {
  const trackerEntries = entries[trackerId] || {};

  const dates = Object.entries(trackerEntries)
    .filter(([, entry]) => {
      if (!useValues) return true;

      return (
        entry.value !== null &&
        entry.value !== undefined &&
        entry.value !== "" &&
        Number.isFinite(Number(entry.value))
      );
    })
    .map(([date]) => date)
    .sort();

  if (!dates.length) return [];

  const [firstYear, firstMonth] = dates[0].split("-").map(Number);
  const now = new Date();

  const months = [];
  const cursor = new Date(firstYear, firstMonth - 1, 1);

  while (
    cursor.getFullYear() < now.getFullYear() ||
    (
      cursor.getFullYear() === now.getFullYear() &&
      cursor.getMonth() <= now.getMonth()
    )
  ) {
    months.push({
      year: cursor.getFullYear(),
      month: cursor.getMonth(),
      key: `${cursor.getFullYear()}-${String(
        cursor.getMonth() + 1
      ).padStart(2, "0")}`,
      label: cursor.toLocaleDateString("en", {
        month: "short",
        year: "2-digit"
      })
    });

    cursor.setMonth(cursor.getMonth() + 1);
  }

  return months;
}


// ======================================================
// GRAFICO VALORI NUMERICI
// ======================================================
function renderTrackerValueChart(tracker) {
  const trackerEntries = entries[tracker.id] || {};

  const recordedValues = Object.entries(trackerEntries)
    .filter(([date, entry]) => {
      return (
        entry.value !== null &&
        entry.value !== undefined &&
        entry.value !== "" &&
        Number.isFinite(Number(entry.value))
      );
    })
    .map(([date, entry]) => ({
      date,
      value: Number(entry.value)
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

  if (!recordedValues.length) {
    return `
      <div class="tracker-chart-empty">
        No numeric values recorded yet.
      </div>
    `;
  }

  const availableValues = recordedValues.map(item => item.value);

  const minValue = Math.min(...availableValues);
  const maxValue = Math.max(...availableValues);
  const range = maxValue - minValue || 1;

  const width = Math.max(320, recordedValues.length * 52);
  const height = 150;
  const left = 20;
  const right = 20;
  const top = 18;
  const bottom = 28;
  const plotHeight = height - top - bottom;

  const points = recordedValues.map((item, index) => {
    const x = recordedValues.length === 1
      ? width / 2
      : left + index * ((width - left - right) / (recordedValues.length - 1));

    const y = top + (
      (maxValue - item.value) / range
    ) * plotHeight;

    return {
      x,
      y,
      value: item.value,
      date: item.date
    };
  });

  const coordinates = points
    .map(point => `${point.x},${point.y}`)
    .join(" ");

  const line = `
    <polyline
      points="${coordinates}"
      fill="none"
      stroke="${tracker.color || COLORS[0]}"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
    />
  `;

    const circles = points.map(point => {
      const [year, month, day] = point.date.split("-");
      const formattedDate = `${day}/${month}/${year}`;
  
      const tooltip =
        `${formattedDate}: ${point.value} ${tracker.valueUnit || ""}`;
  
      return `
        <circle
          cx="${point.x}"
          cy="${point.y}"
          r="3.5"
          fill="${tracker.color || COLORS[0]}"
        >
          <title>${escapeHTML(tooltip)}</title>
        </circle>
  
        <text
          x="${point.x}"
          y="${point.y - 9}"
          text-anchor="middle"
          class="tracker-value-chart-value"
        >${escapeHTML(String(point.value))}</text>
      `;
    }).join("");

  // Mostra le date in modo alternato per evitare sovrapposizioni.
  const labels = points.map((point, index) => {
    if (
      points.length > 12 &&
      index % Math.ceil(points.length / 8) !== 0 &&
      index !== points.length - 1
    ) {
      return "";
    }

    const [, month, day] = point.date.split("-");
    const label = `${day}/${month}`;

    return `
      <text
        x="${point.x}"
        y="${height - 5}"
        text-anchor="middle"
        class="tracker-value-chart-label"
      >${label}</text>
    `;
  }).join("");

  return `
    <div class="tracker-value-chart-scroll">
      <svg
        class="tracker-value-chart"
        viewBox="0 0 ${width} ${height}"
        width="${width}"
        height="${height}"
        role="img"
        aria-label="Recorded numeric values over time"
      >
        <line
          x1="${left}"
          y1="${top}"
          x2="${width - right}"
          y2="${top}"
          class="tracker-value-chart-gridline"
        />

        <line
          x1="${left}"
          y1="${top + plotHeight / 2}"
          x2="${width - right}"
          y2="${top + plotHeight / 2}"
          class="tracker-value-chart-gridline"
        />

        <line
          x1="${left}"
          y1="${top + plotHeight}"
          x2="${width - right}"
          y2="${top + plotHeight}"
          class="tracker-value-chart-gridline"
        />

        ${line}
        ${circles}
        ${labels}
      </svg>
    </div>
  `;
}


// ======================================================
// GRAFICO TAG
// ======================================================

function renderTrackerTagsChart(tracker) {
  const months = getTrackerStatsMonths(tracker.id);
  const trackerEntries = entries[tracker.id] || {};
  const tags = Array.isArray(tracker.tags) ? tracker.tags : [];

  if (!tags.length || !months.length) {
    return `
      <div class="tracker-chart-empty">
        No tag activity recorded yet.
      </div>
    `;
  }

  const monthlyData = months.map((month) => {
    const counts = tags.map((tag) => {
      return Object.entries(trackerEntries).filter(
        ([date, entry]) => (
          date.startsWith(month.key) &&
          Array.isArray(entry.tags) &&
          entry.tags.includes(tag)
        )
      ).length;
    });

    return {
      ...month,
      counts
    };
  });

  const maxCount = Math.max(
    1,
    ...monthlyData.flatMap((month) => month.counts)
  );

  const bars = monthlyData.map((month) => `
    <div class="tracker-chart-month-group">
      ${tags.map((tag, index) => {
        const count = month.counts[index];
        const height = (count / maxCount) * 100;

        const tooltip = `${tag} · ${month.label}: ${count}`;

        return `
          <div
            class="tracker-chart-bar"
            style="
              height: ${count ? Math.max(height, 2) : 0}%;
              background-color: ${tracker.color || COLORS[0]};
              opacity: ${0.35 + (index / Math.max(tags.length - 1, 1)) * 0.65};
            "
            title="${escapeHTML(tooltip)}"
          >
            ${
              count
                ? `<span class="tracker-chart-bar-value">${count}</span>`
                : ""
            }
          </div>
        `;
      }).join("")}
    </div>
  `).join("");

  const monthLabels = monthlyData.map((month) => `
    <span class="tracker-chart-month">
      ${escapeHTML(month.label)}
    </span>
  `).join("");

  const legend = tags.map((tag, index) => `
    <div class="tracker-chart-legend-item">
      <span
        class="tracker-chart-legend-dot"
        style="
          background-color: ${tracker.color || COLORS[0]};
          opacity: ${0.35 + (index / Math.max(tags.length - 1, 1)) * 0.65};
        "
      ></span>
      <span>${escapeHTML(tag)}</span>
    </div>
  `).join("");

  return `
    <div class="tracker-monthly-chart-wrapper">
      <div class="tracker-tag-chart-scroll">
        <div class="tracker-monthly-chart">
          <div class="tracker-chart-plot">
            <div class="tracker-chart-bars">
              ${bars}
            </div>
          </div>

          <div class="tracker-chart-months">
            ${monthLabels}
          </div>
        </div>
      </div>

      <div class="tracker-chart-legend">
        ${legend}
      </div>
    </div>
  `;
}





function renderTrackerStatsCalendar(tracker) {
  const days = occurrences[tracker.id] || new Set();
  const trackerEntries = entries[tracker.id] || {};

  const trackerColor = tracker.color || COLORS[0];
  const tags = Array.isArray(tracker.tags) ? tracker.tags : [];

  // Stessa progressione di opacità del grafico TAG.
  const getTagOpacity = (index) => (
    0.35 + (index / Math.max(tags.length - 1, 1)) * 0.65
  );

  const recordedDates = [...days].sort();

  let startDate;

  if (recordedDates.length) {
    const [year, month] = recordedDates[0].split("-").map(Number);
    startDate = new Date(year, month - 1, 1, 12);
  } else {
    const now = new Date();
    startDate = new Date(now.getFullYear(), now.getMonth(), 1, 12);
  }

  const currentDate = new Date(`${today}T12:00:00`);
  const currentMonth = new Date(
    currentDate.getFullYear(),
    currentDate.getMonth(),
    1,
    12
  );

  const monthsHTML = [];
  const cursor = new Date(startDate);

  while (cursor <= currentMonth) {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();

    const firstDay = new Date(year, month, 1, 12);
    const lastDay = new Date(year, month + 1, 0, 12);

    const leadingDays = firstDay.getDay();
    const totalDays = lastDay.getDate();

    const totalCells = Math.ceil(
      (leadingDays + totalDays) / 7
    ) * 7;

    const totalWeeks = totalCells / 7;

    const cells = [];

    for (let i = 0; i < leadingDays; i++) {
      cells.push(`
        <span class="tracker-single-calendar-empty"></span>
      `);
    }

    for (let day = 1; day <= totalDays; day++) {
      const date = new Date(year, month, day, 12);
      const dateString = getLocalDateString(date);

      const isFuture = dateString > today;
      const isCompleted = days.has(dateString);

      const entry = trackerEntries[dateString];

      const selectedTags = tags.filter(tag =>
        Array.isArray(entry?.tags) && entry.tags.includes(tag)
      );

      const tagColors = selectedTags.map(tag => {
        const index = tags.indexOf(tag);
        const opacity = getTagOpacity(index);

        return {
          color: trackerColor,
          opacity
        };
      });

      let background = "";

      if (isCompleted) {
        if (tagColors.length === 1) {
          const { color, opacity } = tagColors[0];

          background = `
            color-mix(in srgb, ${color} ${opacity * 100}%, transparent)
          `;
        } else if (tagColors.length > 1) {
          const stops = tagColors.map(({ color, opacity }, index) => {
            const start = (index / tagColors.length) * 100;
            const end = ((index + 1) / tagColors.length) * 100;

            return `
              color-mix(in srgb, ${color} ${opacity * 100}%, transparent)
              ${start}% ${end}%
            `;
          });

          background = `linear-gradient(135deg, ${stops.join(", ")})`;
        } else {
          background = "var(--color-surface-hover)";
        }
      }

      const details = [];

      if (selectedTags.length) {
        details.push(`Tags: ${selectedTags.join(", ")}`);
      }

      if (entry?.value !== null && entry?.value !== undefined) {
        details.push(
          `${tracker.valueLabel || "Value"}: ${entry.value}${tracker.valueUnit ? ` ${tracker.valueUnit}` : ""}`
        );
      }

      const tooltip = [
        formatDate(dateString),
        ...(isCompleted ? ["Completed"] : []),
        ...details
      ].join(" · ");

      cells.push(`
        <div
          class="tracker-single-calendar-day ${isCompleted ? "completed" : ""} ${isFuture ? "future" : ""}"
          style="
            ${background ? `background: ${background};` : ""}
            ${isCompleted && tagColors.length === 0 ? `border: 1px solid ${trackerColor};` : ""}
          "
          title="${escapeHTML(tooltip)}"
        >
          <span>${day}</span>
        </div>
      `);

    }

    while (cells.length < totalCells) {
      cells.push(`
        <span class="tracker-single-calendar-empty"></span>
      `);
    }

    const monthLabel = cursor.toLocaleDateString("en", {
      month: "short",
      year: "2-digit"
    });

    monthsHTML.push(`
      <div class="tracker-single-calendar-month">
        <span class="tracker-single-calendar-month-label">
          ${monthLabel}
        </span>

        <div
          class="tracker-single-calendar-grid"
          style="grid-template-columns: repeat(${totalWeeks}, 15px)"
        >
          ${cells.join("")}
        </div>
      </div>
    `);

    cursor.setMonth(cursor.getMonth() + 1);
  }

  return `
    <div class="tracker-single-calendar-section">
      <span class="tracker-stats-label">ACTIVITY</span>

      <div class="tracker-single-calendar-scroll">
        <div class="tracker-single-calendar">
          ${monthsHTML.join("")}
        </div>
      </div>
    </div>
  `;
}




// ======================================================
// STATISTICHE SINGOLO TRACKER
// ======================================================


function renderSingleTrackerStats(tracker) {
  const hasValues = tracker.valueEnabled === true;

  const hasTags = (
    tracker.tagsEnabled === true &&
    Array.isArray(tracker.tags) &&
    tracker.tags.length > 0
  );

  return `
    ${renderTrackerStatsCalendar(tracker)}

    ${
      hasValues || hasTags
        ? `
          <div class="tracker-stats-detail">

            ${
              hasValues
                ? `
                  <div class="tracker-stats-detail-section">
                    <span class="tracker-stats-label">
                      ${escapeHTML(
                        (tracker.valueLabel || "VALUE").toUpperCase()
                      )} OVER TIME
                    </span>

                    ${renderTrackerValueChart(tracker)}
                  </div>
                `
                : ""
            }

            ${
              hasTags
                ? `
                  <div class="tracker-stats-detail-section">
                    <span class="tracker-stats-label">
                      TAG ACTIVITY
                    </span>

                    ${renderTrackerTagsChart(tracker)}
                  </div>
                `
                : ""
            }

          </div>
        `
        : ""
    }
  `;
}




// ======================================================
// RENDER STATISTICHE
// ======================================================

function renderStats() {
  const startDate = getHistoryStartDate();

  if (
    !trackers.some((tracker) => tracker.id === selectedStatsTrackerId)
  ) {
    selectedStatsTrackerId = trackers[0]?.id || null;
  }

  const selectedTracker = trackers.find(
    (tracker) => tracker.id === selectedStatsTrackerId
  );

  const trackerButtons = trackers.map((tracker) => `
    <button
      type="button"
      class="tracker-stats-tab ${
        tracker.id === selectedStatsTrackerId ? "active" : ""
      }"
      data-stats-tracker="${tracker.id}"
      aria-pressed="${tracker.id === selectedStatsTrackerId}"
    >
      <span
        class="tracker-stats-tab-dot"
        style="background-color: ${tracker.color || COLORS[0]}"
      ></span>
      ${escapeHTML(tracker.name || "Untitled tracker")}
    </button>
  `).join("");

  trackerList.innerHTML = `
    <div class="tracker-stats">

      <div class="tracker-card">
        <div class="tracker-stats-calendar">
          ${renderStatsCalendar(startDate)}
        </div>
      </div>

      <div class="tracker-stats-summary">

        <span class="tracker-stats-label">
          MONTHLY ACTIVITY
        </span>

        ${renderMonthlyChart(startDate)}

      </div>

      <div class="tracker-stats-trackers">

        <span class="tracker-stats-label">
          TRACKER STATISTICS
        </span>

        <div class="tracker-stats-tabs">
          ${trackerButtons}
        </div>

        ${
          selectedTracker
            ? `
              <div class="tracker-stats-selected">
                ${renderSingleTrackerStats(selectedTracker)}
              </div>
            `
            : ""
        }

      </div>

    </div>
  `;

  const calendarScroll = trackerList.querySelector(
    ".tracker-stats-calendar-scroll"
  );

  if (calendarScroll) {
    calendarScroll.scrollLeft = calendarScroll.scrollWidth;
  }

  const chartScroll = trackerList.querySelector(
    ".tracker-monthly-chart-scroll"
  );

  if (chartScroll) {
    chartScroll.scrollLeft = chartScroll.scrollWidth;
  }

  const statsTrackersScroll = trackerList.querySelector(
    ".tracker-stats-tabs"
  );
  
  if (statsTrackersScroll) {
    statsTrackersScroll.scrollRight = statsTrackersScroll.scrollWidth;
  }

  const tagChartScroll = trackerList.querySelector(
    ".tracker-tag-chart-scroll"
  );

  if (tagChartScroll) {
    tagChartScroll.scrollLeft = tagChartScroll.scrollWidth;
  }

  const valueChartScroll = trackerList.querySelector(
    ".tracker-value-chart-scroll"
  );

  if (valueChartScroll) {
    valueChartScroll.scrollLeft = valueChartScroll.scrollWidth;
  }

  const singleCalendarScroll = trackerList.querySelector(
    ".tracker-single-calendar-scroll"
  );

  if (singleCalendarScroll) {
    singleCalendarScroll.scrollLeft = singleCalendarScroll.scrollWidth;
  }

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
