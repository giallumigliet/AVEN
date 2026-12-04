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





