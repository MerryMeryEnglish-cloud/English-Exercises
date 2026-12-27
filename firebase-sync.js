// firebase-sync.js - Merry Mery English (Progreso por solapa + Panel de Profesora)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  doc,
  getDoc,
  getDocs,
  collection,
  setDoc,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Credenciales reales del proyecto merry-mery-english
const firebaseConfig = {
  apiKey: "AIzaSyDsdz-K8h112uGHxD07WML710DKyjlDPEY",
  authDomain: "merry-mery-english.firebaseapp.com",
  projectId: "merry-mery-english",
  storageBucket: "merry-mery-english.firebasestorage.app",
  messagingSenderId: "715913401967",
  appId: "1:715913401967:web:d784ab7d29e7efb1ca9f9a"
};

const COACH_EMAIL = "mdcarmesto@gmail.com";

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

function isCoach(session) {
  return Boolean(session && session.email && session.email.toLowerCase().trim() === COACH_EMAIL);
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

// Guarda una solapa o habilidad puntual (pisa el último intento, NO borra las demás solapas)
async function saveSkill(exerciseId, skillName, percent, tabName = "") {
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
  // Pisa siempre con el último intento de esa solapa/habilidad
  allScores[exerciseId][skill] = score;

  if (tabName) {
    if (!allScores[exerciseId].tabs) allScores[exerciseId].tabs = {};
    allScores[exerciseId].tabs[tabName] = score;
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

// ================= PANEL DE PROFESORA (solo visible para mdcarmesto@gmail.com) =================
async function renderCoachPanel() {
  const progressPanel = document.getElementById("progress-panel");
  if (!progressPanel) return; // Solo se dibuja en index.html

  const session = getSession();
  const existingPanel = document.getElementById("coach-dashboard-panel");
  if (!isCoach(session)) {
    if (existingPanel) existingPanel.remove();
    return;
  }

  let panel = existingPanel;
  if (!panel) {
    panel = document.createElement("section");
    panel.id = "coach-dashboard-panel";
    panel.style.cssText =
      "margin-top:32px;background:#ffffff;border:2px solid #0d9488;border-radius:22px;padding:28px;box-shadow:0 12px 30px -10px rgba(13,148,136,0.18);";
    panel.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:12px;margin-bottom:18px;padding-bottom:14px;border-bottom:1px solid #e2e8f0;">
        <div>
          <h2 style="font-family:'Outfit',sans-serif;font-size:1.35rem;font-weight:800;color:#0f2342;margin:0;">👩‍🏫 Panel de Alumnos (Coach View)</h2>
          <p style="font-size:0.86rem;color:#475569;margin-top:2px;">Solo visible para <strong>${COACH_EMAIL}</strong></p>
        </div>
        <button type="button" id="coach-refresh-btn" style="background:#0f2342;color:#fff;border:none;padding:9px 18px;border-radius:999px;font-family:'Outfit',sans-serif;font-weight:700;font-size:0.85rem;cursor:pointer;">↻ Actualizar lista</button>
      </div>
      <div id="coach-students-list" style="color:#475569;font-size:0.92rem;">Cargando alumnos desde Firebase...</div>
    `;
    progressPanel.parentNode.insertBefore(panel, progressPanel);
    document.getElementById("coach-refresh-btn").addEventListener("click", loadAllStudents);
  }

  loadAllStudents();
}

async function loadAllStudents() {
  const listEl = document.getElementById("coach-students-list");
  if (!listEl) return;
  listEl.innerHTML = "Cargando alumnos desde Firebase...";

  try {
    const querySnap = await getDocs(collection(db, "students"));
    const students = [];
    querySnap.forEach((docSnap) => {
      const data = docSnap.data();
      if (data && data.email && data.email.toLowerCase() !== COACH_EMAIL) {
        students.push(data);
      }
    });

    if (students.length === 0) {
      listEl.innerHTML = `<p style="padding:14px;background:#f8fafc;border-radius:12px;">Todavía no hay alumnos registrados con ejercicios guardados.</p>`;
      return;
    }

    students.sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));

    listEl.innerHTML = students.map((st) => {
      const scoresObj = st.scores || {};
      const exEntries = Object.entries(scoresObj);
      const lastDate = st.lastActive && st.lastActive.toDate
        ? st.lastActive.toDate().toLocaleString("es-AR")
        : "Sin fecha";

      const skillBuckets = {};
      VALID_SKILLS.forEach((s) => { skillBuckets[s] = []; });

      exEntries.forEach(([exId, data]) => {
        if (!data || typeof data !== "object") return;
        VALID_SKILLS.forEach((s) => {
          if (typeof data[s] === "number") skillBuckets[s].push(data[s]);
        });
      });

      const skillsBadges = VALID_SKILLS
        .filter((s) => skillBuckets[s].length > 0)
        .map((s) => {
          const avg = Math.round(skillBuckets[s].reduce((a, b) => a + b, 0) / skillBuckets[s].length);
          return `<span style="background:#f0fdfa;border:1px solid #ccfbf1;color:#0f2342;padding:4px 10px;border-radius:999px;font-size:0.78rem;font-weight:700;">${s}: ${avg}%</span>`;
        }).join(" ");

      const detailsHtml = exEntries.length === 0
        ? `<div style="font-size:0.84rem;color:#94a3b8;">Aún no completó ejercicios.</div>`
        : exEntries.map(([exId, data]) => {
            const parts = VALID_SKILLS
              .filter((s) => typeof data[s] === "number")
              .map((s) => `${s}: <strong>${data[s]}%</strong>`)
              .join(" • ");
            return `<div style="padding:6px 0;border-bottom:1px solid #f1f5f9;font-size:0.85rem;"><strong>${exId}</strong> — ${parts || "En progreso"}</div>`;
          }).join("");

      return `
        <details style="margin-bottom:12px;border:1px solid #e2e8f0;border-radius:16px;padding:14px 18px;background:#f8fafc;">
          <summary style="cursor:pointer;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;font-family:'Outfit',sans-serif;font-weight:700;color:#0f2342;">
            <span>${st.name || st.email} <small style="font-weight:500;color:#64748b;">(${st.email})</small></span>
            <span style="font-size:0.8rem;color:#0d9488;">${exEntries.length} ej. • Último acceso: ${lastDate}</span>
          </summary>
          <div style="margin-top:12px;display:flex;flex-wrap:wrap;gap:6px;margin-bottom:10px;">
            ${skillsBadges || ""}
          </div>
          <div style="background:#ffffff;border-radius:12px;padding:10px 14px;border:1px solid #e2e8f0;">
            ${detailsHtml}
          </div>
        </details>
      `;
    }).join("");
  } catch (err) {
    console.error("[coach-panel] Error al leer alumnos:", err);
    listEl.innerHTML = `<p style="color:#be123c;">No se pudo leer la lista de alumnos. Revisá las reglas de Firestore en Firebase Console.</p>`;
  }
}

// Exponer API global para todos los ejercicios HTML
window.MMESync = {
  saveSkill,
  pullScoresFromCloud,
  renderCoachPanel,
  VALID_SKILLS
};

// Al cargar la página, sincronizar puntajes y mostrar el Panel de Profesora si sos vos
pullScoresFromCloud();
if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", renderCoachPanel);
} else {
  renderCoachPanel();
}
