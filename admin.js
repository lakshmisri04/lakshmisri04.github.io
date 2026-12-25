// Owner-Only Private Inbox Dashboard (Firebase Auth + Cloud Firestore)
// Only the verified owner account (lakshmisri.somadula@gmail.com) passes
// Firestore Security Rules to list, read, reply to, and delete conversations.

import {
  GoogleAuthProvider,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import {
  auth,
  db,
  formatTime,
  isOwnerUser,
  persistenceReady
} from "./firebase-config.js";

// Theme sync (matches main site)
const root = document.documentElement;
const themeToggle = document.getElementById("adminThemeToggle");
const themeLabel = document.getElementById("adminThemeLabel");
const themeColorMeta = document.getElementById("themeColorMeta");

const savedTheme = localStorage.getItem("preferred-theme");
if (savedTheme === "ink" || savedTheme === "paper") {
  root.setAttribute("data-theme", savedTheme);
}
function syncThemeUI() {
  const current = root.getAttribute("data-theme");
  if (themeLabel) themeLabel.textContent = current === "ink" ? "Paper" : "Ink";
  if (themeColorMeta) {
    themeColorMeta.setAttribute("content", current === "ink" ? "#0e172c" : "#14234a");
  }
}
syncThemeUI();
if (themeToggle) {
  themeToggle.addEventListener("click", function () {
    const next = root.getAttribute("data-theme") === "ink" ? "paper" : "ink";
    root.setAttribute("data-theme", next);
    localStorage.setItem("preferred-theme", next);
    syncThemeUI();
  });
}

// DOM references
const loadingView = document.getElementById("adminLoading");
const loginView = document.getElementById("adminLoginView");
const verifyView = document.getElementById("adminVerifyView");
const deniedView = document.getElementById("adminDeniedView");
const inboxView = document.getElementById("adminInboxView");
const signOutBtn = document.getElementById("adminSignOutBtn");
const deniedSignOutBtn = document.getElementById("deniedSignOutBtn");
const deniedEmail = document.getElementById("deniedEmail");

const googleSignInBtn = document.getElementById("googleSignInBtn");
const emailLoginForm = document.getElementById("emailLoginForm");
const adminEmail = document.getElementById("adminEmail");
const adminPassword = document.getElementById("adminPassword");
const emailSignInBtn = document.getElementById("emailSignInBtn");
const loginStatus = document.getElementById("loginStatus");

const sendVerifyBtn = document.getElementById("sendVerifyBtn");
const refreshVerifyBtn = document.getElementById("refreshVerifyBtn");
const verifyStatus = document.getElementById("verifyStatus");

const inboxOwnerEmail = document.getElementById("inboxOwnerEmail");
const unreadTotalBadge = document.getElementById("unreadTotalBadge");
const convSearchInput = document.getElementById("convSearchInput");
const convList = document.getElementById("convList");
const inboxGrid = document.getElementById("inboxGrid");
const inboxThreadEmpty = document.getElementById("inboxThreadEmpty");
const inboxThreadActive = document.getElementById("inboxThreadActive");
const mobileBackBtn = document.getElementById("mobileBackBtn");
const activeVisitorName = document.getElementById("activeVisitorName");
const activeVisitorEmail = document.getElementById("activeVisitorEmail");
const copyVisitorEmailBtn = document.getElementById("copyVisitorEmailBtn");
const deleteThreadBtn = document.getElementById("deleteThreadBtn");
const adminMessages = document.getElementById("adminMessages");
const adminReplyForm = document.getElementById("adminReplyForm");
const adminReplyInput = document.getElementById("adminReplyInput");
const adminReplyBtn = document.getElementById("adminReplyBtn");
const adminReplyStatus = document.getElementById("adminReplyStatus");

let unsubConvs = null;
let unsubActiveMsgs = null;
let allConversations = [];
let activeConvId = null;
let activeConvData = null;

function showView(view) {
  loadingView.hidden = view !== "loading";
  loginView.hidden = view !== "login";
  verifyView.hidden = view !== "verify";
  deniedView.hidden = view !== "denied";
  inboxView.hidden = view !== "inbox";
  if (signOutBtn) signOutBtn.hidden = view === "login" || view === "loading";
}

function setStatus(el, text, kind) {
  if (!el) return;
  el.className = "form-status" + (kind ? " " + kind : "");
  el.textContent = text;
}

function cleanupListeners() {
  if (unsubConvs) {
    unsubConvs();
    unsubConvs = null;
  }
  if (unsubActiveMsgs) {
    unsubActiveMsgs();
    unsubActiveMsgs = null;
  }
  activeConvId = null;
  activeConvData = null;
  allConversations = [];
}

function friendlyAuthError(err) {
  const code = err && err.code ? err.code : "";
  if (code === "auth/unauthorized-domain") {
    return "Add your domain (e.g. lakshmisri04.github.io) under Firebase Console → Authentication → Settings → Authorized domains.";
  }
  if (code === "auth/operation-not-allowed") {
    return "Enable this sign-in method in Firebase Console → Authentication → Sign-in method.";
  }
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Incorrect email or password. Make sure your owner account is created in Firebase Authentication.";
  }
  if (code === "auth/popup-closed-by-user") {
    return "Sign-in popup was closed before completing.";
  }
  return (err && err.message) || "Sign-in failed. Please try again.";
}

function renderConversationList() {
  const term = (convSearchInput ? convSearchInput.value : "").trim().toLowerCase();
  const filtered = allConversations.filter(function (c) {
    if (!term) return true;
    return (
      (c.visitorName || "").toLowerCase().includes(term) ||
      (c.visitorEmail || "").toLowerCase().includes(term) ||
      (c.lastMessage || "").toLowerCase().includes(term)
    );
  });

  const unreadCount = allConversations.filter(function (c) {
    return c.unreadByOwner;
  }).length;
  if (unreadTotalBadge) {
    unreadTotalBadge.textContent = String(unreadCount);
    unreadTotalBadge.hidden = unreadCount === 0;
  }
  document.title =
    (unreadCount > 0 ? "(" + unreadCount + ") " : "") +
    "Private Inbox — Somadula Lakshmi Sri Raja Rajeswari";

  convList.innerHTML = "";
  if (!filtered.length) {
    const empty = document.createElement("li");
    empty.className = "conv-empty";
    empty.textContent = term
      ? "No conversations match your search."
      : "No private messages yet. Messages from your website will appear here live.";
    convList.appendChild(empty);
    return;
  }

  filtered.forEach(function (c) {
    const item = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className =
      "conv-item" +
      (c.id === activeConvId ? " is-active" : "") +
      (c.unreadByOwner ? " is-unread" : "");

    const topRow = document.createElement("div");
    topRow.className = "conv-item-top";

    const nameEl = document.createElement("span");
    nameEl.className = "conv-item-name";
    nameEl.textContent = c.visitorName || "Guest";
    if (c.unreadByOwner) {
      const dot = document.createElement("span");
      dot.className = "unread-dot";
      dot.setAttribute("aria-label", "Unread");
      nameEl.prepend(dot);
    }

    const timeEl = document.createElement("span");
    timeEl.className = "conv-item-time";
    timeEl.textContent = formatTime(c.updatedAt);

    topRow.appendChild(nameEl);
    topRow.appendChild(timeEl);

    const previewEl = document.createElement("p");
    previewEl.className = "conv-item-preview";
    previewEl.textContent =
      (c.lastSender === "owner" ? "You: " : "") + (c.lastMessage || "");

    btn.appendChild(topRow);
    btn.appendChild(previewEl);
    btn.addEventListener("click", function () {
      openConversation(c.id);
    });
    item.appendChild(btn);
    convList.appendChild(item);
  });
}

function renderAdminMessages(docs) {
  adminMessages.innerHTML = "";
  if (!docs.length) {
    const empty = document.createElement("p");
    empty.className = "chat-empty-note";
    empty.textContent = "No messages in this thread.";
    adminMessages.appendChild(empty);
    return;
  }

  docs.forEach(function (snap) {
    const data = snap.data();
    const isOwner = data.senderRole === "owner";

    const row = document.createElement("div");
    row.className = "chat-bubble-row " + (isOwner ? "is-visitor" : "is-owner");

    const bubble = document.createElement("div");
    bubble.className = "chat-bubble";

    const meta = document.createElement("div");
    meta.className = "chat-bubble-meta";
    meta.textContent =
      (isOwner ? "You" : (activeConvData && activeConvData.visitorName) || "Visitor") +
      " · " +
      formatTime(data.createdAt);

    const text = document.createElement("p");
    text.className = "chat-bubble-text";
    text.textContent = data.text || "";

    bubble.appendChild(meta);
    bubble.appendChild(text);
    row.appendChild(bubble);
    adminMessages.appendChild(row);
  });

  adminMessages.scrollTop = adminMessages.scrollHeight;
}

function openConversation(convId) {
  const conv = allConversations.find(function (c) {
    return c.id === convId;
  });
  if (!conv) return;

  activeConvId = convId;
  activeConvData = conv;
  renderConversationList();

  inboxThreadEmpty.hidden = true;
  inboxThreadActive.hidden = false;
  if (inboxGrid) inboxGrid.classList.add("has-active-thread");

  activeVisitorName.textContent = conv.visitorName || "Guest";
  activeVisitorEmail.textContent = conv.visitorEmail || "No email provided";
  if (copyVisitorEmailBtn) {
    copyVisitorEmailBtn.hidden = !conv.visitorEmail;
  }
  setStatus(adminReplyStatus, "", "");

  // Mark thread read for owner
  if (conv.unreadByOwner) {
    updateDoc(doc(db, "conversations", convId), {
      unreadByOwner: false
    }).catch(function () {
      // Non-blocking
    });
  }

  if (unsubActiveMsgs) unsubActiveMsgs();
  const msgsQuery = query(
    collection(db, "conversations", convId, "messages"),
    orderBy("createdAt", "asc")
  );
  unsubActiveMsgs = onSnapshot(
    msgsQuery,
    function (snapshot) {
      renderAdminMessages(snapshot.docs);
    },
    function (err) {
      setStatus(adminReplyStatus, err.message || "Could not load messages.", "is-error");
    }
  );

  if (adminReplyInput) adminReplyInput.focus({ preventScroll: true });
}

function startInboxListener(user) {
  if (inboxOwnerEmail) inboxOwnerEmail.textContent = user.email || "";
  const convsQuery = query(
    collection(db, "conversations"),
    orderBy("updatedAt", "desc")
  );

  if (unsubConvs) unsubConvs();
  unsubConvs = onSnapshot(
    convsQuery,
    function (snapshot) {
      allConversations = snapshot.docs.map(function (d) {
        return Object.assign({ id: d.id }, d.data());
      });

      if (activeConvId) {
        const updated = allConversations.find(function (c) {
          return c.id === activeConvId;
        });
        if (!updated) {
          activeConvId = null;
          activeConvData = null;
          if (unsubActiveMsgs) {
            unsubActiveMsgs();
            unsubActiveMsgs = null;
          }
          inboxThreadEmpty.hidden = false;
          inboxThreadActive.hidden = true;
          if (inboxGrid) inboxGrid.classList.remove("has-active-thread");
        } else {
          activeConvData = updated;
        }
      }

      renderConversationList();
    },
    function (err) {
      convList.innerHTML = "";
      const li = document.createElement("li");
      li.className = "conv-empty";
      li.textContent =
        err && err.code === "permission-denied"
          ? "Firestore Security Rules denied access. Make sure firestore.rules is published in Firebase Console."
          : "Could not load conversations right now.";
      convList.appendChild(li);
    }
  );
}

// Auth state observer
persistenceReady.then(function () {
  onAuthStateChanged(auth, function (user) {
    cleanupListeners();

    if (!user || user.isAnonymous) {
      showView("login");
      return;
    }

    if (!isOwnerUser(user)) {
      if (deniedEmail) deniedEmail.textContent = user.email || "another account";
      showView("denied");
      return;
    }

    if (!user.emailVerified) {
      showView("verify");
      return;
    }

    showView("inbox");
    startInboxListener(user);
  });
});

// Sign-in actions
if (googleSignInBtn) {
  googleSignInBtn.addEventListener("click", async function () {
    setStatus(loginStatus, "Opening Google sign-in…", "");
    try {
      await persistenceReady;
      await signInWithPopup(auth, new GoogleAuthProvider());
      setStatus(loginStatus, "", "");
    } catch (err) {
      setStatus(loginStatus, friendlyAuthError(err), "is-error");
    }
  });
}

if (emailLoginForm) {
  emailLoginForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    const email = adminEmail ? adminEmail.value.trim() : "";
    const password = adminPassword ? adminPassword.value : "";
    if (!email || !password) {
      setStatus(loginStatus, "Please enter both email and password.", "is-error");
      return;
    }
    emailSignInBtn.disabled = true;
    setStatus(loginStatus, "Signing in…", "");
    try {
      await persistenceReady;
      await signInWithEmailAndPassword(auth, email, password);
      setStatus(loginStatus, "", "");
      adminPassword.value = "";
    } catch (err) {
      setStatus(loginStatus, friendlyAuthError(err), "is-error");
    } finally {
      emailSignInBtn.disabled = false;
    }
  });
}

// Verification actions
if (sendVerifyBtn) {
  sendVerifyBtn.addEventListener("click", async function () {
    if (!auth.currentUser) return;
    sendVerifyBtn.disabled = true;
    try {
      await sendEmailVerification(auth.currentUser);
      setStatus(verifyStatus, "Verification email sent! Check your Gmail inbox, click the link, then click Refresh.", "is-success");
    } catch (err) {
      setStatus(verifyStatus, (err && err.message) || "Could not send verification email.", "is-error");
    } finally {
      sendVerifyBtn.disabled = false;
    }
  });
}

if (refreshVerifyBtn) {
  refreshVerifyBtn.addEventListener("click", async function () {
    if (!auth.currentUser) return;
    refreshVerifyBtn.disabled = true;
    try {
      await reload(auth.currentUser);
      if (auth.currentUser.emailVerified) {
        await auth.currentUser.getIdToken(true);
        showView("inbox");
        startInboxListener(auth.currentUser);
      } else {
        setStatus(verifyStatus, "Still not verified yet. Click the link in your Gmail first, then try again.", "is-error");
      }
    } catch (err) {
      setStatus(verifyStatus, (err && err.message) || "Could not refresh status.", "is-error");
    } finally {
      refreshVerifyBtn.disabled = false;
    }
  });
}

// Sign out buttons
function handleSignOut() {
  cleanupListeners();
  signOut(auth).catch(function () {});
}
if (signOutBtn) signOutBtn.addEventListener("click", handleSignOut);
if (deniedSignOutBtn) deniedSignOutBtn.addEventListener("click", handleSignOut);

// Search filter
if (convSearchInput) {
  convSearchInput.addEventListener("input", renderConversationList);
}

// Mobile back button
if (mobileBackBtn) {
  mobileBackBtn.addEventListener("click", function () {
    if (inboxGrid) inboxGrid.classList.remove("has-active-thread");
  });
}

// Copy visitor email
if (copyVisitorEmailBtn) {
  copyVisitorEmailBtn.addEventListener("click", function () {
    const email = activeConvData && activeConvData.visitorEmail;
    if (!email) return;
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(email).then(function () {
        const orig = copyVisitorEmailBtn.textContent;
        copyVisitorEmailBtn.textContent = "Copied";
        window.setTimeout(function () {
          copyVisitorEmailBtn.textContent = orig;
        }, 1500);
      });
    }
  });
}

// Delete thread (messages subcollection + parent doc)
if (deleteThreadBtn) {
  deleteThreadBtn.addEventListener("click", async function () {
    if (!activeConvId) return;
    const confirmed = window.confirm(
      "Permanently delete this conversation and all its messages?"
    );
    if (!confirmed) return;

    deleteThreadBtn.disabled = true;
    try {
      const msgsSnap = await getDocs(
        collection(db, "conversations", activeConvId, "messages")
      );
      const batch = writeBatch(db);
      msgsSnap.docs.forEach(function (m) {
        batch.delete(m.ref);
      });
      batch.delete(doc(db, "conversations", activeConvId));
      await batch.commit();
    } catch (err) {
      // Fallback single doc delete
      await deleteDoc(doc(db, "conversations", activeConvId)).catch(function () {});
      setStatus(adminReplyStatus, (err && err.message) || "Could not delete thread.", "is-error");
    } finally {
      deleteThreadBtn.disabled = false;
    }
  });
}

// Reply to active visitor privately
if (adminReplyForm) {
  adminReplyForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!activeConvId || !auth.currentUser) return;

    const text = adminReplyInput ? adminReplyInput.value.trim() : "";
    if (!text) return;
    if (text.length > 2000) {
      setStatus(adminReplyStatus, "Reply must be 2000 characters or fewer.", "is-error");
      return;
    }

    adminReplyBtn.disabled = true;
    setStatus(adminReplyStatus, "", "");

    try {
      const convRef = doc(db, "conversations", activeConvId);
      const msgRef = doc(collection(db, "conversations", activeConvId, "messages"));

      const batch = writeBatch(db);
      batch.set(msgRef, {
        senderRole: "owner",
        senderUid: auth.currentUser.uid,
        text: text,
        createdAt: serverTimestamp()
      });
      batch.update(convRef, {
        lastMessage: text,
        lastSender: "owner",
        updatedAt: serverTimestamp(),
        unreadByOwner: false,
        unreadByVisitor: true
      });
      await batch.commit();

      adminReplyInput.value = "";
      adminReplyInput.focus();
    } catch (err) {
      setStatus(adminReplyStatus, (err && err.message) || "Could not send reply.", "is-error");
    } finally {
      adminReplyBtn.disabled = false;
    }
  });

  if (adminReplyInput) {
    adminReplyInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        adminReplyForm.requestSubmit();
      }
    });
  }
}
