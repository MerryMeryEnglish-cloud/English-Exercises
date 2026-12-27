import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, setDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDsdz-K8h112uGHxD07WML710DKyjLDPEY",
  authDomain: "merry-mery-english.firebaseapp.com",
  projectId: "merry-mery-english",
  storageBucket: "merry-mery-english.firebasestorage.app",
  messagingSenderId: "715913401967",
  appId: "1:715913401967:web:d784ab7d29e7efb1ca9f9a"
};

const STORAGE_KEY = "mme_portal_scores_v1";
const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

let currentUser = null;
onAuthStateChanged(auth, (user) => {
  currentUser = user;
  if (user) syncAllLocalScores();
});

async function syncAllLocalScores() {
  if (!currentUser) return;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return;
    const scores = JSON.parse(raw);
    for (const [exId, data] of Object.entries(scores)) {
      if (data && typeof data === "object") {
        await setDoc(doc(db, "users", currentUser.uid, "scores", exId), data, { merge: true });
      }
    }
  } catch (e) {
    console.warn("Firebase sync error:", e);
  }
}

// Intercepta cada vez que un ejercicio guarda un puntaje en localStorage
const originalSetItem = localStorage.setItem.bind(localStorage);
localStorage.setItem = function (key, value) {
  originalSetItem(key, value);
  if (key === STORAGE_KEY && currentUser) {
    syncAllLocalScores();
  }
};