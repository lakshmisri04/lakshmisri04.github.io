// Shared Firebase initialization (modular v11 Web SDK via official Google CDN)
// Note: Firebase Web config is intentionally public. All privacy and mutual-consent
// chat security are enforced server-side by Firebase Auth + Firestore Security Rules.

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
export const EMAIL_LINK_STORAGE_KEY = "ls_portfolio_email_link_addr";

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);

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

export function isVerifiedVisitorUser(user) {
  return Boolean(
    user &&
      !user.isAnonymous &&
      user.emailVerified === true &&
      typeof user.email === "string" &&
      user.email.toLowerCase() !== OWNER_EMAIL.toLowerCase()
  );
}

export function formatClock(timestamp) {
  if (!timestamp || typeof timestamp.toDate !== "function") {
    return "Now";
  }
  return timestamp.toDate().toLocaleTimeString([], {
    hour: "numeric",
    minute: "2-digit"
  });
}

export function formatDateHeading(timestamp) {
  if (!timestamp || typeof timestamp.toDate !== "function") {
    return "Today";
  }
  const date = timestamp.toDate();
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const diffDays = Math.round((startOfToday - startOfDate) / 86400000);

  if (diffDays === 0) return "Today";
  if (diffDays === 1) return "Yesterday";
  return date.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: date.getFullYear() !== now.getFullYear() ? "numeric" : undefined
  });
}

export function formatListTime(timestamp) {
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
    day: "numeric"
  });
}

export function formatFullDateTime(timestamp) {
  if (!timestamp || typeof timestamp.toDate !== "function") {
    return "Just now";
  }
  return timestamp.toDate().toLocaleString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit"
  });
}

export function toMillis(timestamp) {
  if (!timestamp) return 0;
  if (typeof timestamp.toMillis === "function") return timestamp.toMillis();
  return 0;
}

export function truncateText(text, maxLen) {
  const s = String(text || "").trim().replace(/\s+/g, " ");
  if (s.length <= maxLen) return s;
  return s.slice(0, maxLen - 1) + "…";
}

export function sameCalendarDay(tsA, tsB) {
  if (!tsA || !tsB) return false;
  if (typeof tsA.toDate !== "function" || typeof tsB.toDate !== "function") {
    return true;
  }
  const a = tsA.toDate();
  const b = tsB.toDate();
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}
