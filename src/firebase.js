// firebase.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/12.17.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyBWZL9-AJc9RqmwdiVkOBMVnk5ed3woNoo",
  authDomain: "aven-aven.firebaseapp.com",
  projectId: "aven-aven",
  storageBucket: "aven-aven.firebasestorage.app",
  messagingSenderId: "760754542696",
  appId: "1:760754542696:web:f842dbd67cd5f8be0cc3dd",
  measurementId: "G-ESVSP4MLMN"
};

const app = initializeApp(firebaseConfig, "aven");
export const auth = getAuth(app);
export const db = getFirestore(app);



//CHECK CALENDAR DB
const firebaseConfigCheckCalendar = {
  apiKey: "AIzaSyAOkre2FhmRFlSBPYznZUVAJxLQh-QeExc",
  authDomain: "check-calendar-giallumigliet.firebaseapp.com",
  projectId: "check-calendar-giallumigliet",
  storageBucket: "check-calendar-giallumigliet.firebasestorage.app",
  messagingSenderId: "741223614800",
  appId: "1:741223614800:web:398b2d41beb8d10cb5c455"
};

const appCheckCalendar = initializeApp(firebaseConfigCheckCalendar, "checkCalendar");
export const authCheckCalendar = getAuth(appCheckCalendar);
export const dbCheckCalendar = getFirestore(appCheckCalendar);
