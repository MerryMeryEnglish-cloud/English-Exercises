// firebase-sync.js - Merry Mery English (Progreso por solapa, habilidad y feedback)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDsdz-K8h112uGHxD07WML710DKyjlDPEY",
  authDomain: "merry-mery-english.firebaseapp.com",
  projectId: "merry-mery-english",
  storageBucket: "merry-mery-english.firebasestorage.app",
  messagingSenderId: "715913401967",
  appId: "1:715913401967:web:d784ab7d29e7efb1ca9f9a"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const SESSION_KEY = "mme_student_session_v1";
const SCORES_KEY = "mme_portal_scores_v1";

const VALID_SKILLS = [
  "grammar", "gerunds", "vocabulary", "collocations",
  "phrasal", "idioms", "listening", "reading", "writing"
];

function getSession() {
  try {
    const raw = localStorage.getItem(SESSION_KEY) || sessionStorage.getItem(SESSION_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function getDocId(email) {
  return email.toLowerCase().trim().replace(/[^a-z0-9]/g, "_");
}

// Descarga el progreso del alumno desde Firebase al localStorage del portal
async function pullScoresFromCloud() {
  const session = getSession();
  if (!session || !session.email) return;

  try {
    const snap = await getDoc(doc(db, "students", getDocId(session.email)));
    if (snap.exists() && snap.data().scores) {
      localStorage.setItem(SCORES_KEY, JSON.stringify(snap.data().scores));
      window.dispatchEvent(new Event("mme-scores-updated"));
    }
  } catch (err) {
    console.warn("[firebase-sync] Error al leer progreso:", err);
  }
}

// Guarda una solapa o habilidad puntual + resultado/mensaje de felicitación opcional
async function saveSkill(exerciseId, skillName, percent, tabName = "", feedback = "") {
  const skill = skillName.toLowerCase().trim();
  if (!exerciseId || !VALID_SKILLS.includes(skill)) {
    console.warn("[firebase-sync] exerciseId o skill inválido:", exerciseId, skillName);
    return false;
  }

  const score = Math.max(0, Math.min(100, Math.round(Number(percent) || 0)));

  let allScores = {};
  try {
    allScores = JSON.parse(localStorage.getItem(SCORES_KEY) || "{}");
  } catch (e) {}

  if (!allScores[exerciseId]) allScores[exerciseId] = {};
  const prev = allScores[exerciseId][skill];
  allScores[exerciseId][skill] = typeof prev === "number" ? Math.max(prev, score) : score;

  if (tabName) {
    if (!allScores[exerciseId].tabs) allScores[exerciseId].tabs = {};
    allScores[exerciseId].tabs[tabName] = score;
  }

  // Guarda el mensaje de felicitación / resultado real si viene desde el ejercicio
  if (feedback) {
    const fbText = typeof feedback === "string"
      ? feedback.trim()
      : (feedback.message || feedback.text || JSON.stringify(feedback));

    if (fbText) {
      allScores[exerciseId].lastFeedback = fbText;
      if (tabName) {
        if (!allScores[exerciseId].tabsFeedback) allScores[exerciseId].tabsFeedback = {};
        allScores[exerciseId].tabsFeedback[tabName] = fbText;
      }
    }
  }

  allScores[exerciseId].updatedAt = new Date().toISOString();
  localStorage.setItem(SCORES_KEY, JSON.stringify(allScores));

  const session = getSession();
  if (!session || !session.email) return true;

  try {
    const userRef = doc(db, "students", getDocId(session.email));
    await setDoc(
      userRef,
      {
        name: session.name || session.email,
        email: session.email,
        lastActive: serverTimestamp(),
        scores: {
          [exerciseId]: allScores[exerciseId]
        }
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.warn("[firebase-sync] Error al guardar en Firebase:", err);
    return false;
  }
}

window.MMESync = {
  saveSkill,
  pullScoresFromCloud,
  VALID_SKILLS
};

pullScoresFromCloud();