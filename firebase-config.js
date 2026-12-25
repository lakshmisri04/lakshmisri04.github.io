// Shared Firebase initialization (modular v11 Web SDK via official Google CDN)
// Note: Firebase Web config is intentionally public. All access control is enforced
// on the server by Firebase Authentication + Cloud Firestore Security Rules.

import { initializeApp } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js";
import {
  getAuth,
  browserLocalPersistence,
  setPersistence
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";

export const firebaseConfig = {
  apiKey: "AIzaSyCCcsJmEUAFjDTxIASnTROhUfW6ckvCeoE",
  authDomain: "lakshmisri-portfolio.firebaseapp.com",
  projectId: "lakshmisri-portfolio",
  storageBucket: "lakshmisri-portfolio.firebasestorage.app",
  messagingSenderId: "92232234465",
  appId: "1:92232234465:web:fe2e24dd53dcdd6052cea0",
  measurementId: "G-QG33KNLWFB"
};

export const OWNER_EMAIL = "lakshmisri.somadula@gmail.com";

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

// Keep visitor anonymous sessions and owner sessions across reloads
export const persistenceReady = setPersistence(auth, browserLocalPersistence).catch(
  function () {
    // Ignore storage restriction errors gracefully
  }
);

export function isOwnerUser(user) {
  return Boolean(
    user &&
      !user.isAnonymous &&
      typeof user.email === "string" &&
      user.email.toLowerCase() === OWNER_EMAIL.toLowerCase()
  );
}

export function formatTime(timestamp) {
  if (!timestamp || typeof timestamp.toDate !== "function") {
    return "Just now";
  }
  const date = timestamp.toDate();
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();

  if (sameDay) {
    return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
  }
  return date.toLocaleDateString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

export function escapeHtml(text) {
  return String(text || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}
