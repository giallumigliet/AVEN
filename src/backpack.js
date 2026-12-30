// backpack.js
import { auth, db } from "./firebase.js";

import {
  collection,
  addDoc,
  serverTimestamp,
  onSnapshot,
  doc,
  updateDoc,
  getDocs,
  deleteDoc
} from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";



// ELEMENTS =========================================================
const backpackSidebar = document.getElementById("backpacks-sidebar");

const backpackPanel = document.getElementById("backpacks-panel");
const closeBackpackPanelButton = document.getElementById("close-backpacks-panel");
const addBackpackPanelButton = document.getElementById("panel-add-backpack");
const backpackPanelBackdrop = document.getElementById("backpacks-panel-backdrop");

const backpacksList = document.getElementById("backpacks-list");
const backpackDetail = document.getElementById("backpack-detail");
const backpackDetailTitle = document.getElementById("backpack-detail-title");
const backpackDetailItems = document.getElementById("backpack-detail-items");
const backpackDetailBackButton = document.getElementById("backpack-detail-back");
const backpackDetailEditButton = document.getElementById("backpack-detail-edit");

let currentBackpackId = null;
let currentBackpackData = null;

const addBackpackButton = document.getElementById("add-backpack");
const backpackModal = document.getElementById("backpack-modal");
const backpackModalBackdrop = document.getElementById("backpack-modal-backdrop");
const closeBackpackModalButton = document.getElementById("close-backpack-modal");
const deleteBackpackButton = document.getElementById("delete-backpack");
const backpackForm = document.getElementById("backpack-form");
const backpackSubmitButton = backpackForm.querySelector('button[type="submit"]');

const backpackName = document.getElementById("backpack-name");

const backpackPreview = document.getElementById("backpack-preview");
const backpackSourceCarousel = document.getElementById("backpack-source-carousel");
const backpackSourceField = backpackSourceCarousel.closest(".backpack-field");

let availableBackpacks = [];
let selectedSourceBackpackId = null;

let editingBackpackId = null;
let backpacksUnsubscribe = null;
let backpackItemsUnsubscribe = null;
let currentBackpackItems = [];

// MODAL =========================================================
function renderBackpackSourceCarousel() {
  backpackSourceCarousel.innerHTML = "";

  const options = [
    { id: null, name: "NEW" },
    ...availableBackpacks.map((backpack) => ({
      id: backpack.id,
      name: backpack.name || "Viaggio senza nome"
    }))
  ];

  options.forEach((option) => {
    const button = document.createElement("button");

    button.type = "button";
    button.className = "backpack-source-option";
    button.textContent = option.name;
    button.classList.toggle(
      "selected",
      option.id === selectedSourceBackpackId
    );
    button.setAttribute(
      "aria-pressed",
      String(option.id === selectedSourceBackpackId)
    );

    button.addEventListener("click", () => {
      selectedSourceBackpackId = option.id;
      renderBackpackSourceCarousel();
    });

    backpackSourceCarousel.appendChild(button);
  });
}



export async function openBackpackModal() {
  closeBackpackPanel();

  editingBackpackId = null;
  selectedSourceBackpackId = null;

  backpackSubmitButton.textContent = "Crea viaggio";
  backpackForm.reset();
  backpackPreview.textContent = "Inserisci il nome del viaggio";
  deleteBackpackButton.hidden = true;
  backpackSourceField.hidden = false;

  try {
    const user = auth.currentUser;

    if (!user) {
      throw new Error("User not authenticated.");
    }

    const snapshot = await getDocs(
      collection(db, "users", user.uid, "backpacks")
    );

    availableBackpacks = snapshot.docs.map((item) => ({
      id: item.id,
      ...item.data()
    }));

    renderBackpackSourceCarousel();

    backpackModal.classList.add("open");
    backpackModalBackdrop.classList.add("open");
    backpackModal.setAttribute("aria-hidden", "false");

    backpackName.focus();
  } catch (error) {
    console.error("Error loading trips:", error);
  }
}



function openBackpackEditModal(backpackId, backpack) {
  editingBackpackId = backpackId;

  deleteBackpackButton.hidden = false;
  backpackSourceField.hidden = true;
  backpackSubmitButton.textContent = "Salva modifiche";

  backpackName.value = backpack.name || "";
  updateBackpackPreview();

  backpackModal.classList.add("open");
  backpackModalBackdrop.classList.add("open");
  backpackModal.setAttribute("aria-hidden", "false");

  backpackName.focus();
}


function closeBackpackModal() {
  if (
    document.activeElement instanceof HTMLElement
  ) {
    document.activeElement.blur();
  }

  backpackModal.classList.remove("open");
  backpackModalBackdrop.classList.remove("open");

  backpackModal.setAttribute(
    "aria-hidden",
    "true"
  );
}

// DATA =========================================================
function getBackpackData() {
  return {
    name: backpackName.value.trim()
  };
}


// FIRESTORE =========================================================

async function saveBackpack(
  backpack
) {
  const user = auth.currentUser;

  if (!user) {
    throw new Error(
      "User not authenticated."
    );
  }

  const backpacksRef =
    collection(
      db,
      "users",
      user.uid,
      "backpacks"
    );

  if (editingBackpackId) {

    const backpackRef =
      doc(
        backpacksRef,
        editingBackpackId
      );

    await updateDoc(
      backpackRef,
      {
        ...backpack,
        updatedAt:
          serverTimestamp()
      }
    );

    return;
  }

  await addDoc(
    backpacksRef,
    {
      ...backpack,
      createdAt:
        serverTimestamp(),
      updatedAt:
        serverTimestamp()
    }
  );
}


async function deleteBackpackData(backpackId) {
  const user = auth.currentUser;
  if (!user) throw new Error("User not authenticated.");

  const itemsRef = collection(
    db,
    "users",
    user.uid,
    "backpacks",
    backpackId,
    "items"
  );

  const itemsSnapshot = await getDocs(itemsRef);

  await Promise.all(
    itemsSnapshot.docs.map((item) => deleteDoc(item.ref))
  );

  await deleteDoc(
    doc(db, "users", user.uid, "backpacks", backpackId)
  );
}

async function deleteBackpack() {
  if (!editingBackpackId) return;

  const confirmed = confirm(
    "Sei sicuro di voler eliminare questo viaggio e tutti i suoi oggetti?"
  );

  if (!confirmed) return;

  try {
    await deleteBackpackData(editingBackpackId);

    if (currentBackpackId === editingBackpackId) {
      showBackpacksList();
    }

    editingBackpackId = null;
    closeBackpackModal();
  } catch (error) {
    console.error("Error deleting backpack:", error);
  }
}




// PREVIEW =========================================================

function updateBackpackPreview() {
  const name = backpackName.value.trim();

  backpackPreview.textContent = name
    ? `Viaggio: ${name}`
    : "Inserisci il nome del viaggio";
}


// SUBMIT =========================================================
async function handleBackpackSubmit(event) {
  event.preventDefault();

  const backpack = getBackpackData();

  if (!backpack.name) {
    backpackPreview.textContent = "Inserisci un nome per il viaggio.";
    backpackName.focus();
    return;
  }

  try {
    if (editingBackpackId) {
      await saveBackpack(backpack);
    } else if (selectedSourceBackpackId) {
      await duplicateBackpack(
        selectedSourceBackpackId,
        backpack.name
      );
    } else {
      await saveBackpack(backpack);
    }

    editingBackpackId = null;
    backpackForm.reset();
    selectedSourceBackpackId = null;

    closeBackpackModal();

    if (typeof window.showAddedToast === "function") {
      window.showAddedToast();
    }
  } catch (error) {
    console.error("Error saving trip:", error);
  }
}

// INITIALIZATION =========================================================
export function initBackpacks() {

  if (
    !backpackSidebar ||
    !backpackPanel ||
    !backpackModal
  ) {

    console.warn(
      "Backpack elements not found."
    );

    return;
  }


  backpackSidebar.addEventListener("click", openBackpackPanel);
  closeBackpackPanelButton.addEventListener("click", closeBackpackPanel);
  addBackpackPanelButton.addEventListener("click", openBackpackModal);
  backpackPanelBackdrop.addEventListener("click", closeBackpackPanel);
  addBackpackButton.addEventListener("click", openBackpackModal);
  closeBackpackModalButton.addEventListener("click", closeBackpackModal);
  deleteBackpackButton.addEventListener("click", deleteBackpack);
  backpackModalBackdrop.addEventListener("click", closeBackpackModal);
  backpackDetailBackButton.addEventListener("click", showBackpacksList);
  backpackDetailEditButton.addEventListener("click", editCurrentBackpack);
  
  backpackName.addEventListener("input", updateBackpackPreview);
  backpackForm.addEventListener("submit", handleBackpackSubmit);

  updateBackpackPreview();
}

// DUPLICATE ======================================================

async function duplicateBackpack(sourceBackpackId, newName) {
  const user = auth.currentUser;

  if (!user) {
    throw new Error("User not authenticated.");
  }

  const backpacksRef = collection(
    db,
    "users",
    user.uid,
    "backpacks"
  );

  const sourceItemsRef = collection(
    db,
    "users",
    user.uid,
    "backpacks",
    sourceBackpackId,
    "items"
  );

  const sourceItemsSnapshot = await getDocs(sourceItemsRef);

  const newBackpackRef = await addDoc(backpacksRef, {
    name: newName.trim(),
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp()
  });

  const newItemsRef = collection(
    db,
    "users",
    user.uid,
    "backpacks",
    newBackpackRef.id,
    "items"
  );

  const sortedItems = [...sourceItemsSnapshot.docs].sort(
    (a, b) => {
      return (a.data().position ?? 0) - (b.data().position ?? 0);
    }
  );
  
  for (const itemSnapshot of sortedItems) {
    const item = itemSnapshot.data();
  
    await addDoc(newItemsRef, {
      ...item,
      checked: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  }

  return newBackpackRef.id;
}




// RENDER =========================================================
// RENDER =========================================================

function openBackpackDetail(backpackId, backpack) {
  currentBackpackId = backpackId;
  currentBackpackData = backpack;

  backpacksList.hidden = true;
  backpackDetail.hidden = false;

  renderBackpackDetail();
  listenToBackpackItems();
}

function renderBackpackDetail() {
  if (!currentBackpackData) return;

  backpackDetailTitle.textContent =
    currentBackpackData.name || "Viaggio senza nome";

  backpackDetailItems.innerHTML = `
    <div class="backpack-progress">
      <div class="backpack-progress-info">
        <span id="backpack-progress-label">0 di 0 oggetti</span>
        <button
          type="button"
          class="backpack-reset-button"
          id="backpack-reset"
        >
          Reset
        </button>
      </div>

      <div
        class="backpack-progress-track"
        role="progressbar"
        aria-label="Progresso checklist"
        aria-valuemin="0"
        aria-valuemax="100"
        aria-valuenow="0"
        id="backpack-progress-track"
      >
        <div
          class="backpack-progress-fill"
          id="backpack-progress-fill"
        ></div>
      </div>
    </div>

    <form class="backpack-add-form" id="backpack-add-form">
      <input
        type="text"
        id="backpack-item-input"
        class="routine-input"
        placeholder="Aggiungi un oggetto..."
        maxlength="150"
        autocomplete="off"
        required
      >

      <button
        type="submit"
        class="backpack-add-item-button"
        aria-label="Aggiungi oggetto"
      >+</button>
    </form>

    <div class="backpack-items-list" id="backpack-items-list">
      <div class="backpacks-empty">
        <span>Nessun oggetto</span>
        <small>Aggiungi il primo oggetto alla checklist.</small>
      </div>
    </div>
  `;

  document
    .getElementById("backpack-add-form")
    .addEventListener("submit", handleAddBackpackItem);

  document
    .getElementById("backpack-reset")
    .addEventListener("click", resetBackpackItems);
}

function showBackpacksList() {
  if (backpackItemsUnsubscribe) {
    backpackItemsUnsubscribe();
    backpackItemsUnsubscribe = null;
  }

  currentBackpackItems = [];
  currentBackpackId = null;
  currentBackpackData = null;

  backpackDetail.hidden = true;
  backpacksList.hidden = false;
}

function editCurrentBackpack() {
  if (!currentBackpackId || !currentBackpackData) return;

  openBackpackEditModal(currentBackpackId, currentBackpackData);
}


// ITEMS =========================================================

function getBackpackItemsRef() {
  const user = auth.currentUser;

  if (!user || !currentBackpackId) {
    throw new Error("No active backpack.");
  }

  return collection(
    db,
    "users",
    user.uid,
    "backpacks",
    currentBackpackId,
    "items"
  );
}

function listenToBackpackItems() {
  if (backpackItemsUnsubscribe) {
    backpackItemsUnsubscribe();
  }

  try {
    const itemsRef = getBackpackItemsRef();

    backpackItemsUnsubscribe = onSnapshot(
      itemsRef,
      (snapshot) => {
        currentBackpackItems = snapshot.docs
          .map((item) => ({
            id: item.id,
            ...item.data()
          }))
          .sort((a, b) => {
            return (a.position ?? 0) - (b.position ?? 0);
          });

        renderBackpackItems();
      },
      (error) => {
        console.error("Error loading backpack items:", error);
      }
    );
  } catch (error) {
    console.error("Error listening to backpack items:", error);
  }
}

function renderBackpackItems() {
  const list = document.getElementById("backpack-items-list");
  const progressLabel = document.getElementById("backpack-progress-label");
  const progressTrack = document.getElementById("backpack-progress-track");
  const progressFill = document.getElementById("backpack-progress-fill");

  if (!list || !progressLabel || !progressTrack || !progressFill) return;

  const total = currentBackpackItems.length;
  const checked = currentBackpackItems.filter(
    (item) => item.checked
  ).length;

  const percentage = total
    ? Math.round((checked / total) * 100)
    : 0;

  progressLabel.textContent = `${checked} di ${total} oggetti`;
  progressTrack.setAttribute("aria-valuenow", String(percentage));
  progressFill.style.width = `${percentage}%`;

  list.innerHTML = "";

  if (total === 0) {
    list.innerHTML = `
      <div class="backpacks-empty">
        <span>Nessun oggetto</span>
        <small>Aggiungi il primo oggetto alla checklist.</small>
      </div>
    `;
    return;
  }

  currentBackpackItems.forEach((item) => {
    const row = document.createElement("div");
    row.className = "backpack-item";
    row.classList.toggle("checked", Boolean(item.checked));

    const label = document.createElement("label");
    label.className = "backpack-item-label";

    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = Boolean(item.checked);
    checkbox.setAttribute(
      "aria-label",
      `Completa ${item.name}`
    );

    checkbox.addEventListener("change", () => {
      updateBackpackItem(item.id, {
        checked: checkbox.checked
      });
    });

    const name = document.createElement("span");
    name.className = "backpack-item-name";
    name.textContent = item.name;

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "backpack-item-delete";
    deleteButton.textContent = "×";
    deleteButton.setAttribute(
      "aria-label",
      `Elimina ${item.name}`
    );

    deleteButton.addEventListener("click", () => {
      deleteBackpackItem(item.id);
    });

    label.append(checkbox, name);
    row.append(label, deleteButton);
    list.appendChild(row);
  });
}

async function handleAddBackpackItem(event) {
  event.preventDefault();

  const input = document.getElementById("backpack-item-input");
  const name = input.value.trim();

  if (!name) return;

  try {
    await addDoc(getBackpackItemsRef(), {
      name,
      checked: false,
      position: currentBackpackItems.length
      ? Math.max(...currentBackpackItems.map((item) => item.position ?? 0)) + 1
      : 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });

    input.value = "";
    input.focus();
  } catch (error) {
    console.error("Error adding backpack item:", error);
  }
}

async function updateBackpackItem(itemId, changes) {
  const user = auth.currentUser;
  if (!user || !currentBackpackId) return;

  try {
    await updateDoc(
      doc(
        db,
        "users",
        user.uid,
        "backpacks",
        currentBackpackId,
        "items",
        itemId
      ),
      {
        ...changes,
        updatedAt: serverTimestamp()
      }
    );
  } catch (error) {
    console.error("Error updating backpack item:", error);
  }
}

async function deleteBackpackItem(itemId) {
  const user = auth.currentUser;
  if (!user || !currentBackpackId) return;

  try {
    await deleteDoc(
      doc(
        db,
        "users",
        user.uid,
        "backpacks",
        currentBackpackId,
        "items",
        itemId
      )
    );
  } catch (error) {
    console.error("Error deleting backpack item:", error);
  }
}

async function resetBackpackItems() {
  if (!currentBackpackItems.some((item) => item.checked)) return;

  const confirmed = confirm(
    "Vuoi deselezionare tutti gli oggetti di questo viaggio?"
  );

  if (!confirmed) return;

  const user = auth.currentUser;
  if (!user || !currentBackpackId) return;

  try {
    await Promise.all(
      currentBackpackItems
        .filter((item) => item.checked)
        .map((item) =>
          updateDoc(
            doc(
              db,
              "users",
              user.uid,
              "backpacks",
              currentBackpackId,
              "items",
              item.id
            ),
            {
              checked: false,
              updatedAt: serverTimestamp()
            }
          )
        )
    );
  } catch (error) {
    console.error("Error resetting backpack items:", error);
  }
}

function renderBackpacks(snapshot) {
  backpacksList.innerHTML = "";

  if (snapshot.empty) {
  backpacksList.innerHTML = `
    <div class="backpacks-empty backpacks-list-empty">
      <span>Nessun viaggio</span>
      <small>Crea il tuo primo viaggio con il pulsante +</small>
    </div>
  `;

  backpacksList.classList.add("is-empty");

  if (currentBackpackId) {
    showBackpacksList();
  }

  return;
}

backpacksList.classList.remove("is-empty");

  snapshot.forEach((documentSnapshot) => {
    const data = documentSnapshot.data();
    const id = documentSnapshot.id;

    const item = document.createElement("div");
    item.className = "backpack-list-item";

    const name = document.createElement("div");
    name.className = "backpack-list-name";
    name.textContent = data.name || "Viaggio senza nome";

    item.appendChild(name);

    item.addEventListener("click", () => {
      openBackpackDetail(id, {
        id,
        ...data
      });
    });

    backpacksList.appendChild(item);
  });

  if (currentBackpackId) {
    const updatedTrip = snapshot.docs.find(
      (item) => item.id === currentBackpackId
    );

    if (updatedTrip) {
      currentBackpackData = {
        id: updatedTrip.id,
        ...updatedTrip.data()
      };

      backpackDetailTitle.textContent =
        currentBackpackData.name || "Viaggio senza nome";
    } else {
      showBackpacksList();
    }
  }
}

function listenToBackpacks() {
  const user = auth.currentUser;

  if (!user) {
    return;
  }

  if (backpacksUnsubscribe) {
    backpacksUnsubscribe();
  }

  const backpacksRef =
    collection(
      db,
      "users",
      user.uid,
      "backpacks"
    );

  backpacksUnsubscribe =
    onSnapshot(
      backpacksRef,
      (snapshot) => {
        renderBackpacks(snapshot);
      },
      (error) => {
        console.error(
          "Error loading backpacks:",
          error
        );
      }
    );
}



function openBackpackPanel() {
  listenToBackpacks();
  backpackPanel.classList.add("open");
  backpackSidebar.classList.add("active");
}


function closeBackpackPanel() {
  backpackPanel.classList.remove("open");
  backpackSidebar.classList.remove("active");
  showBackpacksList()
}
