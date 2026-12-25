// Owner Dashboard (Completely Separate Admin Interface)
// Shows: (1) Active WhatsApp-style private chats, (2) Pending message requests
// waiting for owner agreement (Accept/Decline), and (3) Verified profile views.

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
  formatClock,
  formatDateHeading,
  formatFullDateTime,
  formatListTime,
  isOwnerUser,
  persistenceReady,
  sameCalendarDay,
  toMillis,
  truncateText
} from "./firebase-config.js";

// Theme sync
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

// DOM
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
const statViewsCount = document.getElementById("statViewsCount");
const statRequestsCount = document.getElementById("statRequestsCount");
const statChatsCount = document.getElementById("statChatsCount");
const chatsUnreadBadge = document.getElementById("chatsUnreadBadge");
const requestsPendingBadge = document.getElementById("requestsPendingBadge");

const ownerTabs = Array.from(document.querySelectorAll("[data-owner-tab]"));
const panelChats = document.getElementById("ownerPanelChats");
const panelRequests = document.getElementById("ownerPanelRequests");
const panelViews = document.getElementById("ownerPanelViews");

const convSearchInput = document.getElementById("convSearchInput");
const convList = document.getElementById("convList");
const inboxGrid = document.getElementById("inboxGrid");
const inboxThreadEmpty = document.getElementById("inboxThreadEmpty");
const inboxThreadActive = document.getElementById("inboxThreadActive");
const mobileBackBtn = document.getElementById("mobileBackBtn");
const activeAvatar = document.getElementById("activeAvatar");
const activeVisitorName = document.getElementById("activeVisitorName");
const activeVisitorEmail = document.getElementById("activeVisitorEmail");
const copyVisitorEmailBtn = document.getElementById("copyVisitorEmailBtn");
const endChatBtn = document.getElementById("endChatBtn");
const deleteThreadBtn = document.getElementById("deleteThreadBtn");
const adminMessages = document.getElementById("adminMessages");
const adminQuoteBar = document.getElementById("adminQuoteBar");
const adminQuoteSender = document.getElementById("adminQuoteSender");
const adminQuoteText = document.getElementById("adminQuoteText");
const adminQuoteCancel = document.getElementById("adminQuoteCancel");
const adminReplyForm = document.getElementById("adminReplyForm");
const adminReplyInput = document.getElementById("adminReplyInput");
const adminReplyBtn = document.getElementById("adminReplyBtn");
const adminReplyStatus = document.getElementById("adminReplyStatus");

const requestsList = document.getElementById("requestsList");
const viewsTableBody = document.getElementById("viewsTableBody");

let unsubConvs = null;
let unsubViews = null;
let unsubActiveMsgs = null;
let allConversations = [];
let allViews = [];
let activeConvId = null;
let activeConvData = null;
let latestMsgDocs = [];
let replyTarget = null;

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

function clearQuote() {
  replyTarget = null;
  if (adminQuoteBar) adminQuoteBar.hidden = true;
}

function switchTab(name) {
  ownerTabs.forEach(function (t) {
    t.classList.toggle("is-active", t.getAttribute("data-owner-tab") === name);
  });
  if (panelChats) panelChats.hidden = name !== "chats";
  if (panelRequests) panelRequests.hidden = name !== "requests";
  if (panelViews) panelViews.hidden = name !== "views";
}

ownerTabs.forEach(function (tab) {
  tab.addEventListener("click", function () {
    switchTab(tab.getAttribute("data-owner-tab"));
  });
});

function cleanupListeners() {
  if (unsubConvs) {
    unsubConvs();
    unsubConvs = null;
  }
  if (unsubViews) {
    unsubViews();
    unsubViews = null;
  }
  if (unsubActiveMsgs) {
    unsubActiveMsgs();
    unsubActiveMsgs = null;
  }
  activeConvId = null;
  activeConvData = null;
  allConversations = [];
  allViews = [];
  latestMsgDocs = [];
  clearQuote();
}

function initials(name) {
  const parts = String(name || "V").trim().split(/\s+/);
  return (parts[0][0] + (parts[1] ? parts[1][0] : "")).toUpperCase();
}

function friendlyAuthError(err) {
  const code = err && err.code ? err.code : "";
  if (code === "auth/unauthorized-domain") {
    return "Add your domain (lakshmisri04.github.io) under Firebase Console → Authentication → Settings → Authorized domains.";
  }
  if (code === "auth/operation-not-allowed") {
    return "Enable this sign-in method in Firebase Console → Authentication → Sign-in method.";
  }
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Incorrect email or password.";
  }
  if (code === "auth/popup-closed-by-user") {
    return "Sign-in popup was closed before completing.";
  }
  return (err && err.message) || "Sign-in failed. Please try again.";
}

function updateStatsAndTitle() {
  const accepted = allConversations.filter(function (c) {
    return c.status === "accepted";
  });
  const pending = allConversations.filter(function (c) {
    return c.status === "pending";
  });
  const unreadAccepted = accepted.filter(function (c) {
    return c.unreadByOwner;
  }).length;

  if (statViewsCount) statViewsCount.textContent = String(allViews.length);
  if (statRequestsCount) statRequestsCount.textContent = String(pending.length);
  if (statChatsCount) statChatsCount.textContent = String(accepted.length);

  if (chatsUnreadBadge) {
    chatsUnreadBadge.textContent = String(unreadAccepted);
    chatsUnreadBadge.hidden = unreadAccepted === 0;
  }
  if (requestsPendingBadge) {
    requestsPendingBadge.textContent = String(pending.length);
    requestsPendingBadge.hidden = pending.length === 0;
  }

  const attention = unreadAccepted + pending.length;
  document.title =
    (attention > 0 ? "(" + attention + ") " : "") +
    "Owner Dashboard — Somadula Lakshmi Sri Raja Rajeswari";
}

function renderActiveChatsList() {
  const term = (convSearchInput ? convSearchInput.value : "").trim().toLowerCase();
  const accepted = allConversations.filter(function (c) {
    if (c.status !== "accepted") return false;
    if (!term) return true;
    return (
      (c.visitorName || "").toLowerCase().includes(term) ||
      (c.visitorEmail || "").toLowerCase().includes(term) ||
      (c.lastMessage || "").toLowerCase().includes(term)
    );
  });

  convList.innerHTML = "";
  if (!accepted.length) {
    const li = document.createElement("li");
    li.className = "conv-empty";
    li.textContent = term
      ? "No active chats match your search."
      : "No active private chats yet. Accept a pending request under Message Requests to start chatting.";
    convList.appendChild(li);
    return;
  }

  accepted.forEach(function (c) {
    const li = document.createElement("li");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className =
      "conv-item" +
      (c.id === activeConvId ? " is-active" : "") +
      (c.unreadByOwner ? " is-unread" : "");

    const top = document.createElement("div");
    top.className = "conv-item-top";

    const nameEl = document.createElement("span");
    nameEl.className = "conv-item-name";
    if (c.unreadByOwner) {
      const dot = document.createElement("span");
      dot.className = "unread-dot";
      nameEl.appendChild(dot);
    }
    nameEl.appendChild(document.createTextNode(c.visitorName || "Guest"));

    const timeEl = document.createElement("span");
    timeEl.className = "conv-item-time";
    timeEl.textContent = formatListTime(c.updatedAt);

    top.appendChild(nameEl);
    top.appendChild(timeEl);

    const preview = document.createElement("p");
    preview.className = "conv-item-preview";
    preview.textContent = (c.lastSender === "owner" ? "You: " : "") + (c.lastMessage || "");

    btn.appendChild(top);
    btn.appendChild(preview);
    btn.addEventListener("click", function () {
      openConversation(c.id);
    });
    li.appendChild(btn);
    convList.appendChild(li);
  });
}

function renderRequestsPanel() {
  const pending = allConversations.filter(function (c) {
    return c.status === "pending";
  });

  requestsList.innerHTML = "";
  if (!pending.length) {
    const p = document.createElement("p");
    p.className = "conv-empty request-empty";
    p.textContent = "No pending message requests right now. New requests from verified visitors will appear here live.";
    requestsList.appendChild(p);
    return;
  }

  pending.forEach(function (req) {
    const card = document.createElement("article");
    card.className = "request-card";

    const head = document.createElement("div");
    head.className = "request-card-head";

    const info = document.createElement("div");
    const nameEl = document.createElement("h3");
    nameEl.className = "request-visitor-name";
    nameEl.textContent = req.visitorName || "Visitor";
    const emailEl = document.createElement("p");
    emailEl.className = "request-visitor-email";
    emailEl.textContent = req.visitorEmail || "";
    info.appendChild(nameEl);
    info.appendChild(emailEl);

    const dateEl = document.createElement("span");
    dateEl.className = "conv-item-time";
    dateEl.textContent = formatFullDateTime(req.createdAt);

    head.appendChild(info);
    head.appendChild(dateEl);

    const note = document.createElement("p");
    note.className = "request-note-text";
    note.textContent = req.requestNote || "";

    const actions = document.createElement("div");
    actions.className = "request-actions";

    const acceptBtn = document.createElement("button");
    acceptBtn.type = "button";
    acceptBtn.className = "btn-editorial btn-primary";
    acceptBtn.textContent = "Accept & Start Chat";
    acceptBtn.addEventListener("click", async function () {
      acceptBtn.disabled = true;
      declineBtn.disabled = true;
      try {
        await updateDoc(doc(db, "conversations", req.id), {
          status: "accepted",
          ownerAgreed: true,
          acceptedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          unreadByOwner: false,
          unreadByVisitor: true,
          ownerLastReadAt: serverTimestamp()
        });
        switchTab("chats");
        openConversation(req.id);
      } catch (err) {
        acceptBtn.disabled = false;
        declineBtn.disabled = false;
        window.alert((err && err.message) || "Could not accept request.");
      }
    });

    const declineBtn = document.createElement("button");
    declineBtn.type = "button";
    declineBtn.className = "btn-editorial btn-secondary";
    declineBtn.textContent = "Decline";
    declineBtn.addEventListener("click", async function () {
      if (!window.confirm("Decline this private chat request from " + (req.visitorName || "this visitor") + "?")) {
        return;
      }
      acceptBtn.disabled = true;
      declineBtn.disabled = true;
      try {
        await updateDoc(doc(db, "conversations", req.id), {
          status: "declined",
          ownerAgreed: false,
          updatedAt: serverTimestamp(),
          unreadByOwner: false,
          unreadByVisitor: true
        });
      } catch (err) {
        acceptBtn.disabled = false;
        declineBtn.disabled = false;
        window.alert((err && err.message) || "Could not decline request.");
      }
    });

    actions.appendChild(acceptBtn);
    actions.appendChild(declineBtn);

    card.appendChild(head);
    card.appendChild(note);
    card.appendChild(actions);
    requestsList.appendChild(card);
  });
}

function renderViewsTable() {
  viewsTableBody.innerHTML = "";
  if (!allViews.length) {
    const tr = document.createElement("tr");
    const td = document.createElement("td");
    td.colSpan = 5;
    td.className = "conv-empty";
    td.textContent = "No signed-in visitors have viewed your profile yet.";
    tr.appendChild(td);
    viewsTableBody.appendChild(tr);
    return;
  }

  const convById = {};
  allConversations.forEach(function (c) {
    convById[c.id] = c;
  });

  allViews.forEach(function (v) {
    const tr = document.createElement("tr");
    const conv = convById[v.id];

    const tdName = document.createElement("td");
    tdName.textContent = v.displayName || "Visitor";
    const tdEmail = document.createElement("td");
    tdEmail.textContent = v.email || "";
    const tdCount = document.createElement("td");
    tdCount.textContent = String(v.viewCount || 1);
    const tdLast = document.createElement("td");
    tdLast.textContent = formatFullDateTime(v.lastViewedAt);

    const tdStatus = document.createElement("td");
    const pill = document.createElement("span");
    pill.className = "status-pill";
    if (conv && conv.status === "accepted") {
      pill.classList.add("is-accepted");
      pill.textContent = "Chatting";
    } else if (conv && conv.status === "pending") {
      pill.classList.add("is-pending");
      pill.textContent = "Requested";
    } else if (conv && conv.status === "declined") {
      pill.classList.add("is-declined");
      pill.textContent = "Declined";
    } else {
      pill.textContent = "Viewed only";
    }
    tdStatus.appendChild(pill);

    tr.appendChild(tdName);
    tr.appendChild(tdEmail);
    tr.appendChild(tdCount);
    tr.appendChild(tdLast);
    tr.appendChild(tdStatus);
    viewsTableBody.appendChild(tr);
  });
}

function renderAdminMessages() {
  adminMessages.innerHTML = "";
  if (!latestMsgDocs.length) {
    const p = document.createElement("p");
    p.className = "wa-system-pill";
    p.textContent = "You accepted this private chat. Say hello below!";
    adminMessages.appendChild(p);
    return;
  }

  let prevTs = null;
  const visitorReadMs = toMillis(activeConvData && activeConvData.visitorLastReadAt);

  latestMsgDocs.forEach(function (snap) {
    const data = snap.data();
    if (!prevTs || !sameCalendarDay(prevTs, data.createdAt)) {
      const divider = document.createElement("div");
      divider.className = "wa-date-divider";
      const pill = document.createElement("span");
      pill.textContent = formatDateHeading(data.createdAt);
      divider.appendChild(pill);
      adminMessages.appendChild(divider);
    }
    prevTs = data.createdAt;

    const isMine = data.senderRole === "owner";
    const row = document.createElement("div");
    row.className = "wa-row " + (isMine ? "is-outgoing" : "is-incoming");

    const bubble = document.createElement("div");
    bubble.className = "wa-bubble";

    if (data.replyToText) {
      const quote = document.createElement("div");
      quote.className = "wa-quote";
      const qSender = document.createElement("span");
      qSender.className = "wa-quote-sender";
      qSender.textContent =
        data.replyToSender === "owner"
          ? "You"
          : (activeConvData && activeConvData.visitorName) || "Visitor";
      const qBody = document.createElement("p");
      qBody.textContent = data.replyToText;
      quote.appendChild(qSender);
      quote.appendChild(qBody);
      bubble.appendChild(quote);
    }

    const text = document.createElement("p");
    text.className = "wa-text";
    text.textContent = data.text || "";
    bubble.appendChild(text);

    const footer = document.createElement("div");
    footer.className = "wa-meta";

    const replyTrigger = document.createElement("button");
    replyTrigger.type = "button";
    replyTrigger.className = "wa-reply-trigger";
    replyTrigger.title = "Reply to this message";
    replyTrigger.textContent = "↩";
    replyTrigger.addEventListener("click", function () {
      replyTarget = {
        sender: isMine ? "owner" : "visitor",
        text: truncateText(data.text || "", 155)
      };
      if (adminQuoteSender) {
        adminQuoteSender.textContent =
          replyTarget.sender === "owner"
            ? "You"
            : (activeConvData && activeConvData.visitorName) || "Visitor";
      }
      if (adminQuoteText) adminQuoteText.textContent = replyTarget.text;
      if (adminQuoteBar) adminQuoteBar.hidden = false;
      if (adminReplyInput) adminReplyInput.focus();
    });
    footer.appendChild(replyTrigger);

    const time = document.createElement("span");
    time.textContent = formatClock(data.createdAt);
    footer.appendChild(time);

    if (isMine) {
      const msgMs = toMillis(data.createdAt);
      const isRead = msgMs > 0 && visitorReadMs >= msgMs;
      const tick = document.createElement("span");
      tick.className = "wa-tick" + (isRead ? " is-read" : "");
      tick.title = isRead ? "Read" : "Sent";
      tick.textContent = isRead ? "✓✓" : "✓";
      footer.appendChild(tick);
    }

    bubble.appendChild(footer);
    row.appendChild(bubble);
    adminMessages.appendChild(row);
  });

  adminMessages.scrollTop = adminMessages.scrollHeight;
}

function openConversation(convId) {
  const conv = allConversations.find(function (c) {
    return c.id === convId && c.status === "accepted";
  });
  if (!conv) return;

  activeConvId = convId;
  activeConvData = conv;
  clearQuote();
  renderActiveChatsList();

  inboxThreadEmpty.hidden = true;
  inboxThreadActive.hidden = false;
  if (inboxGrid) inboxGrid.classList.add("has-active-thread");

  if (activeAvatar) activeAvatar.textContent = initials(conv.visitorName);
  activeVisitorName.textContent = conv.visitorName || "Guest";
  activeVisitorEmail.textContent = conv.visitorEmail || "";
  if (copyVisitorEmailBtn) copyVisitorEmailBtn.hidden = !conv.visitorEmail;
  setStatus(adminReplyStatus, "", "");

  if (conv.unreadByOwner) {
    updateDoc(doc(db, "conversations", convId), {
      unreadByOwner: false,
      ownerLastReadAt: serverTimestamp()
    }).catch(function () {});
  }

  if (unsubActiveMsgs) unsubActiveMsgs();
  const msgsQuery = query(
    collection(db, "conversations", convId, "messages"),
    orderBy("createdAt", "asc")
  );
  unsubActiveMsgs = onSnapshot(
    msgsQuery,
    function (snapshot) {
      latestMsgDocs = snapshot.docs;
      renderAdminMessages();
    },
    function (err) {
      setStatus(adminReplyStatus, err.message || "Could not load messages.", "is-error");
    }
  );

  if (adminReplyInput) adminReplyInput.focus({ preventScroll: true });
}

function startDashboardListeners(user) {
  if (inboxOwnerEmail) inboxOwnerEmail.textContent = user.email || "";

  const convsQuery = query(collection(db, "conversations"), orderBy("updatedAt", "desc"));
  unsubConvs = onSnapshot(
    convsQuery,
    function (snapshot) {
      allConversations = snapshot.docs.map(function (d) {
        return Object.assign({ id: d.id }, d.data());
      });

      if (activeConvId) {
        const updated = allConversations.find(function (c) {
          return c.id === activeConvId && c.status === "accepted";
        });
        if (!updated) {
          activeConvId = null;
          activeConvData = null;
          latestMsgDocs = [];
          if (unsubActiveMsgs) {
            unsubActiveMsgs();
            unsubActiveMsgs = null;
          }
          inboxThreadEmpty.hidden = false;
          inboxThreadActive.hidden = true;
          if (inboxGrid) inboxGrid.classList.remove("has-active-thread");
        } else {
          activeConvData = updated;
          if (latestMsgDocs.length) renderAdminMessages();
        }
      }

      updateStatsAndTitle();
      renderActiveChatsList();
      renderRequestsPanel();
      renderViewsTable();
    },
    function (err) {
      convList.innerHTML = "";
      const li = document.createElement("li");
      li.className = "conv-empty";
      li.textContent =
        err && err.code === "permission-denied"
          ? "Security Rules denied access — publish the latest firestore.rules in Firebase Console."
          : "Could not load conversations.";
      convList.appendChild(li);
    }
  );

  const viewsQuery = query(collection(db, "profileViews"), orderBy("lastViewedAt", "desc"));
  unsubViews = onSnapshot(
    viewsQuery,
    function (snapshot) {
      allViews = snapshot.docs.map(function (d) {
        return Object.assign({ id: d.id }, d.data());
      });
      updateStatsAndTitle();
      renderViewsTable();
    },
    function () {
      // Quietly leave empty if rules aren't published yet
    }
  );
}

// Auth observer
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
    startDashboardListeners(user);
  });
});

// Sign in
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
      setStatus(loginStatus, "Please enter email and password.", "is-error");
      return;
    }
    emailSignInBtn.disabled = true;
    setStatus(loginStatus, "Signing in…", "");
    try {
      await persistenceReady;
      await signInWithEmailAndPassword(auth, email, password);
      adminPassword.value = "";
      setStatus(loginStatus, "", "");
    } catch (err) {
      setStatus(loginStatus, friendlyAuthError(err), "is-error");
    } finally {
      emailSignInBtn.disabled = false;
    }
  });
}

// Verification
if (sendVerifyBtn) {
  sendVerifyBtn.addEventListener("click", async function () {
    if (!auth.currentUser) return;
    sendVerifyBtn.disabled = true;
    try {
      await sendEmailVerification(auth.currentUser);
      setStatus(verifyStatus, "Verification email sent! Confirm it in Gmail, then click Refresh.", "is-success");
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
        startDashboardListeners(auth.currentUser);
      } else {
        setStatus(verifyStatus, "Not verified yet — click the link in Gmail first.", "is-error");
      }
    } catch (err) {
      setStatus(verifyStatus, (err && err.message) || "Could not refresh status.", "is-error");
    } finally {
      refreshVerifyBtn.disabled = false;
    }
  });
}

// Sign out
function handleSignOut() {
  cleanupListeners();
  signOut(auth).catch(function () {});
}
if (signOutBtn) signOutBtn.addEventListener("click", handleSignOut);
if (deniedSignOutBtn) deniedSignOutBtn.addEventListener("click", handleSignOut);

// Misc UI controls
if (convSearchInput) convSearchInput.addEventListener("input", renderActiveChatsList);
if (adminQuoteCancel) adminQuoteCancel.addEventListener("click", clearQuote);
if (mobileBackBtn) {
  mobileBackBtn.addEventListener("click", function () {
    if (inboxGrid) inboxGrid.classList.remove("has-active-thread");
  });
}
if (copyVisitorEmailBtn) {
  copyVisitorEmailBtn.addEventListener("click", function () {
    const email = activeConvData && activeConvData.visitorEmail;
    if (!email || !navigator.clipboard) return;
    navigator.clipboard.writeText(email).then(function () {
      const orig = copyVisitorEmailBtn.textContent;
      copyVisitorEmailBtn.textContent = "Copied";
      window.setTimeout(function () {
        copyVisitorEmailBtn.textContent = orig;
      }, 1400);
    });
  });
}

// End / Close chat (sets status back to declined so no more messages can be sent)
if (endChatBtn) {
  endChatBtn.addEventListener("click", async function () {
    if (!activeConvId) return;
    if (!window.confirm("End this private chat? Neither side will be able to send new messages unless you reopen it.")) return;
    endChatBtn.disabled = true;
    try {
      await updateDoc(doc(db, "conversations", activeConvId), {
        status: "declined",
        ownerAgreed: false,
        updatedAt: serverTimestamp(),
        unreadByOwner: false,
        unreadByVisitor: true
      });
    } catch (err) {
      setStatus(adminReplyStatus, (err && err.message) || "Could not end chat.", "is-error");
    } finally {
      endChatBtn.disabled = false;
    }
  });
}

// Delete thread permanently
if (deleteThreadBtn) {
  deleteThreadBtn.addEventListener("click", async function () {
    if (!activeConvId) return;
    if (!window.confirm("Permanently delete this chat and all its messages?")) return;
    deleteThreadBtn.disabled = true;
    try {
      const msgsSnap = await getDocs(collection(db, "conversations", activeConvId, "messages"));
      const batch = writeBatch(db);
      msgsSnap.docs.forEach(function (m) {
        batch.delete(m.ref);
      });
      batch.delete(doc(db, "conversations", activeConvId));
      await batch.commit();
    } catch (err) {
      await deleteDoc(doc(db, "conversations", activeConvId)).catch(function () {});
      setStatus(adminReplyStatus, (err && err.message) || "Could not delete chat.", "is-error");
    } finally {
      deleteThreadBtn.disabled = false;
    }
  });
}

// Send owner WhatsApp reply
if (adminReplyForm) {
  adminReplyForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!activeConvId || !auth.currentUser || !activeConvData || activeConvData.status !== "accepted") return;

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
        createdAt: serverTimestamp(),
        replyToText: replyTarget ? replyTarget.text : "",
        replyToSender: replyTarget ? replyTarget.sender : ""
      });
      batch.update(convRef, {
        lastMessage: text,
        lastSender: "owner",
        updatedAt: serverTimestamp(),
        unreadByOwner: false,
        unreadByVisitor: true,
        ownerLastReadAt: serverTimestamp()
      });
      await batch.commit();

      adminReplyInput.value = "";
      clearQuote();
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
