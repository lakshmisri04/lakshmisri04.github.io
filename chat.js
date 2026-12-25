// Visitor Interface: Verified Email Auth + Profile View Tracking + Mutual-Consent WhatsApp Chat
// Visitors can ONLY read her profile until they sign in with a verified email
// (Google Sign-In, Passwordless Email Link, or Email/Password + Verification Link).
// Private messaging unlocks ONLY after BOTH visitor agrees AND owner accepts!

import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  isSignInWithEmailLink,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
  signOut,
  updateProfile
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js";
import {
  EMAIL_LINK_STORAGE_KEY,
  OWNER_EMAIL,
  auth,
  db,
  formatClock,
  formatDateHeading,
  formatFullDateTime,
  isOwnerUser,
  isVerifiedVisitorUser,
  persistenceReady,
  sameCalendarDay,
  toMillis,
  truncateText
} from "./firebase-config.js";

// Views
const authGateView = document.getElementById("chatAuthGate");
const verifyView = document.getElementById("chatVerifyView");
const ownerNoticeView = document.getElementById("chatOwnerNotice");
const requestView = document.getElementById("chatRequestView");
const pendingView = document.getElementById("chatPendingView");
const declinedView = document.getElementById("chatDeclinedView");
const waThreadView = document.getElementById("chatThreadPanel");

// Auth tabs & forms
const authTabs = Array.from(document.querySelectorAll("[data-auth-tab]"));
const emailLinkPane = document.getElementById("authPaneEmailLink");
const passwordPane = document.getElementById("authPanePassword");
const googleBtn = document.getElementById("visitorGoogleBtn");
const emailLinkForm = document.getElementById("visitorEmailLinkForm");
const emailLinkInput = document.getElementById("visitorLinkEmail");
const emailLinkBtn = document.getElementById("visitorEmailLinkBtn");
const passwordForm = document.getElementById("visitorPasswordForm");
const pwdEmailInput = document.getElementById("visitorPwdEmail");
const pwdInput = document.getElementById("visitorPwd");
const pwdNameInput = document.getElementById("visitorPwdName");
const pwdSignInBtn = document.getElementById("visitorPwdSignInBtn");
const pwdSignUpBtn = document.getElementById("visitorPwdSignUpBtn");
const authStatus = document.getElementById("visitorAuthStatus");

// Verify view
const verifyEmailLabel = document.getElementById("visitorVerifyEmail");
const sendVerifyBtn = document.getElementById("visitorSendVerifyBtn");
const refreshVerifyBtn = document.getElementById("visitorRefreshVerifyBtn");
const verifySignOutBtn = document.getElementById("visitorVerifySignOutBtn");
const verifyStatus = document.getElementById("visitorVerifyStatus");

// Request view
const reqUserEmail = document.getElementById("reqUserEmail");
const reqForm = document.getElementById("chatRequestForm");
const reqName = document.getElementById("reqName");
const reqNote = document.getElementById("reqNote");
const reqNoteCount = document.getElementById("reqNoteCount");
const reqAgree = document.getElementById("reqAgree");
const reqSubmitBtn = document.getElementById("reqSubmitBtn");
const reqStatus = document.getElementById("reqStatus");
const reqSignOutBtn = document.getElementById("reqSignOutBtn");

// Pending & declined views
const pendingNoteText = document.getElementById("pendingNoteText");
const pendingSentTime = document.getElementById("pendingSentTime");
const withdrawReqBtn = document.getElementById("withdrawReqBtn");
const pendingSignOutBtn = document.getElementById("pendingSignOutBtn");
const pendingStatus = document.getElementById("pendingStatus");
const declinedSignOutBtn = document.getElementById("declinedSignOutBtn");

// WhatsApp thread view
const waOwnerStatus = document.getElementById("waOwnerStatus");
const waVisitorBadge = document.getElementById("chatThreadBadge");
const waMessages = document.getElementById("chatMessages");
const waQuoteBar = document.getElementById("waQuoteBar");
const waQuoteSender = document.getElementById("waQuoteSender");
const waQuoteText = document.getElementById("waQuoteText");
const waQuoteCancel = document.getElementById("waQuoteCancel");
const waReplyForm = document.getElementById("chatReplyForm");
const waReplyInput = document.getElementById("chatReplyInput");
const waReplyBtn = document.getElementById("chatReplyBtn");
const waReplyStatus = document.getElementById("chatReplyStatus");
const waSignOutBtn = document.getElementById("waSignOutBtn");

const floatingMsgBtn = document.getElementById("floatingMsgBtn");
const privateMessageSection = document.getElementById("privateMessage");

let activeUser = null;
let currentConvData = null;
let unsubConv = null;
let unsubMsgs = null;
let loggedViewUid = null;
let replyTarget = null;
let latestMsgDocs = [];

function showView(name) {
  if (authGateView) authGateView.hidden = name !== "auth";
  if (verifyView) verifyView.hidden = name !== "verify";
  if (ownerNoticeView) ownerNoticeView.hidden = name !== "owner";
  if (requestView) requestView.hidden = name !== "request";
  if (pendingView) pendingView.hidden = name !== "pending";
  if (declinedView) declinedView.hidden = name !== "declined";
  if (waThreadView) waThreadView.hidden = name !== "thread";
}

function setStatus(el, html, kind) {
  if (!el) return;
  el.className = "form-status" + (kind ? " " + kind : "");
  el.innerHTML = html;
}

function setPlainStatus(el, text, kind) {
  if (!el) return;
  el.className = "form-status" + (kind ? " " + kind : "");
  el.textContent = text;
}

function stopListeners() {
  if (unsubConv) {
    unsubConv();
    unsubConv = null;
  }
  if (unsubMsgs) {
    unsubMsgs();
    unsubMsgs = null;
  }
  latestMsgDocs = [];
}

function clearQuote() {
  replyTarget = null;
  if (waQuoteBar) waQuoteBar.hidden = true;
}

function friendlyError(err) {
  const code = err && err.code ? err.code : "";
  if (code === "auth/unauthorized-domain") {
    return "This domain needs to be added under Firebase Console → Authentication → Settings → Authorized domains.";
  }
  if (code === "auth/operation-not-allowed") {
    return "This sign-in method isn't enabled yet in Firebase Console → Authentication → Sign-in method.";
  }
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Incorrect email or password. New here? Click Create Account.";
  }
  if (code === "auth/email-already-in-use") {
    return "An account with this email already exists — click Sign In instead.";
  }
  if (code === "auth/weak-password") {
    return "Please choose a password with at least 6 characters.";
  }
  if (code === "auth/popup-closed-by-user") {
    return "Sign-in window was closed before finishing.";
  }
  if (code === "auth/invalid-email") {
    return "Please enter a valid email address.";
  }
  if (code === "permission-denied") {
    return "Access denied by security rules. Make sure your email is verified and the chat request is accepted.";
  }
  return (err && err.message) || "Something went wrong. Please try again.";
}

// Record verified visitor profile view (so owner sees who viewed her profile!)
async function recordProfileView(user) {
  if (!isVerifiedVisitorUser(user) || loggedViewUid === user.uid) return;
  loggedViewUid = user.uid;

  const viewRef = doc(db, "profileViews", user.uid);
  const displayName = (user.displayName || user.email.split("@")[0] || "Visitor").slice(0, 100);

  try {
    const snap = await getDoc(viewRef);
    if (!snap.exists()) {
      await setDoc(viewRef, {
        viewerUid: user.uid,
        displayName: displayName,
        email: user.email,
        firstViewedAt: serverTimestamp(),
        lastViewedAt: serverTimestamp(),
        viewCount: 1
      });
    } else {
      const prevCount = Number(snap.data().viewCount) || 1;
      await updateDoc(viewRef, {
        displayName: displayName,
        lastViewedAt: serverTimestamp(),
        viewCount: prevCount + 1
      });
    }
  } catch (err) {
    // Non-blocking (profile viewing never breaks the site)
    loggedViewUid = null;
  }
}

// Render WhatsApp-style bubbles with date dividers, reply quotes & ✓ / ✓✓ ticks
function renderMessages() {
  if (!waMessages) return;
  waMessages.innerHTML = "";

  if (!latestMsgDocs.length) {
    const empty = document.createElement("p");
    empty.className = "wa-system-pill";
    empty.textContent = "Chat accepted! Only you and Lakshmi Sri can see messages here.";
    waMessages.appendChild(empty);
    return;
  }

  let prevTs = null;
  const ownerReadMs = toMillis(currentConvData && currentConvData.ownerLastReadAt);

  latestMsgDocs.forEach(function (snap) {
    const data = snap.data();
    if (!prevTs || !sameCalendarDay(prevTs, data.createdAt)) {
      const divider = document.createElement("div");
      divider.className = "wa-date-divider";
      const pill = document.createElement("span");
      pill.textContent = formatDateHeading(data.createdAt);
      divider.appendChild(pill);
      waMessages.appendChild(divider);
    }
    prevTs = data.createdAt;

    const isMine = data.senderRole === "visitor";
    const row = document.createElement("div");
    row.className = "wa-row " + (isMine ? "is-outgoing" : "is-incoming");

    const bubble = document.createElement("div");
    bubble.className = "wa-bubble";

    if (data.replyToText) {
      const quote = document.createElement("div");
      quote.className = "wa-quote";
      const qSender = document.createElement("span");
      qSender.className = "wa-quote-sender";
      qSender.textContent = data.replyToSender === "owner" ? "Lakshmi Sri" : "You";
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

    const replyIconBtn = document.createElement("button");
    replyIconBtn.type = "button";
    replyIconBtn.className = "wa-reply-trigger";
    replyIconBtn.title = "Reply to this message";
    replyIconBtn.textContent = "↩";
    replyIconBtn.addEventListener("click", function () {
      replyTarget = {
        sender: isMine ? "visitor" : "owner",
        text: truncateText(data.text || "", 155)
      };
      if (waQuoteSender) {
        waQuoteSender.textContent = replyTarget.sender === "owner" ? "Lakshmi Sri" : "You";
      }
      if (waQuoteText) waQuoteText.textContent = replyTarget.text;
      if (waQuoteBar) waQuoteBar.hidden = false;
      if (waReplyInput) waReplyInput.focus();
    });
    footer.appendChild(replyIconBtn);

    const time = document.createElement("span");
    time.textContent = formatClock(data.createdAt);
    footer.appendChild(time);

    if (isMine) {
      const msgMs = toMillis(data.createdAt);
      const isRead = msgMs > 0 && ownerReadMs >= msgMs;
      const tick = document.createElement("span");
      tick.className = "wa-tick" + (isRead ? " is-read" : "");
      tick.title = isRead ? "Read" : "Sent";
      tick.textContent = isRead ? "✓✓" : "✓";
      footer.appendChild(tick);
    }

    bubble.appendChild(footer);
    row.appendChild(bubble);
    waMessages.appendChild(row);
  });

  waMessages.scrollTop = waMessages.scrollHeight;
}

function attachMessagesListener(uid) {
  if (unsubMsgs) {
    unsubMsgs();
    unsubMsgs = null;
  }
  const msgsQuery = query(
    collection(db, "conversations", uid, "messages"),
    orderBy("createdAt", "asc")
  );
  unsubMsgs = onSnapshot(
    msgsQuery,
    function (snapshot) {
      latestMsgDocs = snapshot.docs;
      renderMessages();
    },
    function (err) {
      setPlainStatus(waReplyStatus, friendlyError(err), "is-error");
    }
  );
}

function markVisitorReadIfVisible(uid) {
  if (!currentConvData || !currentConvData.unreadByVisitor || !privateMessageSection) return;
  const rect = privateMessageSection.getBoundingClientRect();
  if (rect.top < window.innerHeight && rect.bottom > 0) {
    updateDoc(doc(db, "conversations", uid), {
      unreadByVisitor: false,
      visitorLastReadAt: serverTimestamp()
    }).catch(function () {});
  }
}

function attachConversationListener(uid) {
  stopListeners();
  const convRef = doc(db, "conversations", uid);

  unsubConv = onSnapshot(
    convRef,
    function (snap) {
      if (!snap.exists()) {
        currentConvData = null;
        if (unsubMsgs) {
          unsubMsgs();
          unsubMsgs = null;
        }
        if (reqUserEmail && activeUser) reqUserEmail.textContent = activeUser.email || "";
        if (reqName && activeUser && !reqName.value) {
          reqName.value = activeUser.displayName || "";
        }
        showView("request");
        return;
      }

      currentConvData = snap.data();

      if (currentConvData.status === "pending") {
        if (unsubMsgs) {
          unsubMsgs();
          unsubMsgs = null;
        }
        if (pendingNoteText) pendingNoteText.textContent = currentConvData.requestNote || "";
        if (pendingSentTime) pendingSentTime.textContent = formatFullDateTime(currentConvData.createdAt);
        showView("pending");
        return;
      }

      if (currentConvData.status === "declined") {
        if (unsubMsgs) {
          unsubMsgs();
          unsubMsgs = null;
        }
        showView("declined");
        return;
      }

      // Mutually accepted — unlock WhatsApp-style private chat!
      showView("thread");
      if (waOwnerStatus) waOwnerStatus.textContent = "Private · Both agreed";
      if (waVisitorBadge) {
        waVisitorBadge.textContent = currentConvData.unreadByVisitor ? "New reply" : "Active";
        waVisitorBadge.hidden = !currentConvData.unreadByVisitor;
      }

      if (!unsubMsgs) {
        attachMessagesListener(uid);
      } else {
        // Re-render ticks whenever ownerLastReadAt updates
        renderMessages();
      }
      markVisitorReadIfVisible(uid);
    },
    function (err) {
      setPlainStatus(reqStatus, friendlyError(err), "is-error");
    }
  );
}

// Complete Email Link (passwordless one-time inbox link) sign-in if returning from email
async function handleIncomingEmailLink() {
  if (!isSignInWithEmailLink(auth, window.location.href)) return;
  let email = window.localStorage.getItem(EMAIL_LINK_STORAGE_KEY);
  if (!email) {
    email = window.prompt("Confirm your email address to complete sign-in:");
  }
  if (!email) return;

  try {
    await persistenceReady;
    await signInWithEmailLink(auth, email.trim(), window.location.href);
    window.localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
    // Clean sign-in query params out of the address bar
    const cleanUrl = window.location.origin + window.location.pathname + "#privateMessage";
    window.history.replaceState({}, document.title, cleanUrl);
    if (privateMessageSection) {
      privateMessageSection.scrollIntoView({ behavior: "smooth" });
    }
  } catch (err) {
    setPlainStatus(authStatus, friendlyError(err), "is-error");
  }
}

// Auth Tabs (Email Link vs Email & Password)
authTabs.forEach(function (tab) {
  tab.addEventListener("click", function () {
    const mode = tab.getAttribute("data-auth-tab");
    authTabs.forEach(function (t) {
      t.classList.toggle("is-active", t === tab);
    });
    if (emailLinkPane) emailLinkPane.hidden = mode !== "email-link";
    if (passwordPane) passwordPane.hidden = mode !== "password";
    setPlainStatus(authStatus, "", "");
  });
});

// Character counter for request intro note
if (reqNote && reqNoteCount) {
  const syncCount = function () {
    reqNoteCount.textContent = reqNote.value.length + " / 500";
  };
  reqNote.addEventListener("input", syncCount);
  syncCount();
}

// Floating button visibility + auto-mark read on scroll
if (privateMessageSection && "IntersectionObserver" in window) {
  const obs = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (floatingMsgBtn) {
          floatingMsgBtn.classList.toggle("is-hidden", entry.isIntersecting);
        }
        if (entry.isIntersecting && activeUser && currentConvData && currentConvData.status === "accepted") {
          markVisitorReadIfVisible(activeUser.uid);
        }
      });
    },
    { threshold: 0.1 }
  );
  obs.observe(privateMessageSection);
}

// Quote cancel
if (waQuoteCancel) waQuoteCancel.addEventListener("click", clearQuote);

// Google Sign-In
if (googleBtn) {
  googleBtn.addEventListener("click", async function () {
    setPlainStatus(authStatus, "Opening Google sign-in…", "");
    try {
      await persistenceReady;
      await signInWithPopup(auth, new GoogleAuthProvider());
      setPlainStatus(authStatus, "", "");
    } catch (err) {
      setPlainStatus(authStatus, friendlyError(err), "is-error");
    }
  });
}

// Passwordless Email Link Sign-In (one-time link sent to inbox!)
if (emailLinkForm) {
  emailLinkForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    const email = emailLinkInput ? emailLinkInput.value.trim() : "";
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setPlainStatus(authStatus, "Please enter a valid email address.", "is-error");
      return;
    }

    emailLinkBtn.disabled = true;
    setPlainStatus(authStatus, "Sending your one-time sign-in link…", "");

    try {
      await persistenceReady;
      const returnUrl = window.location.origin + window.location.pathname;
      await sendSignInLinkToEmail(auth, email, {
        url: returnUrl,
        handleCodeInApp: true
      });
      window.localStorage.setItem(EMAIL_LINK_STORAGE_KEY, email);
      setStatus(
        authStatus,
        "One-time sign-in link sent to <strong>" +
          email.replace(/</g, "&lt;") +
          "</strong>. Open your inbox and click the link to verify and unlock private messaging.",
        "is-success"
      );
      emailLinkForm.reset();
    } catch (err) {
      setPlainStatus(authStatus, friendlyError(err), "is-error");
    } finally {
      emailLinkBtn.disabled = false;
    }
  });
}

// Email & Password Sign-In / Sign-Up
if (passwordForm) {
  passwordForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    const email = pwdEmailInput ? pwdEmailInput.value.trim() : "";
    const password = pwdInput ? pwdInput.value : "";
    if (!email || !password) {
      setPlainStatus(authStatus, "Please enter your email and password.", "is-error");
      return;
    }

    pwdSignInBtn.disabled = true;
    setPlainStatus(authStatus, "Signing in…", "");
    try {
      await persistenceReady;
      await signInWithEmailAndPassword(auth, email, password);
      passwordForm.reset();
      setPlainStatus(authStatus, "", "");
    } catch (err) {
      setPlainStatus(authStatus, friendlyError(err), "is-error");
    } finally {
      pwdSignInBtn.disabled = false;
    }
  });
}

if (pwdSignUpBtn) {
  pwdSignUpBtn.addEventListener("click", async function () {
    const email = pwdEmailInput ? pwdEmailInput.value.trim() : "";
    const password = pwdInput ? pwdInput.value : "";
    const name = pwdNameInput ? pwdNameInput.value.trim() : "";
    if (!email || !password) {
      setPlainStatus(authStatus, "Enter your email and a password (6+ chars) to create an account.", "is-error");
      return;
    }

    pwdSignUpBtn.disabled = true;
    setPlainStatus(authStatus, "Creating account and sending verification email…", "");
    try {
      await persistenceReady;
      const cred = await createUserWithEmailAndPassword(auth, email, password);
      if (name) {
        await updateProfile(cred.user, { displayName: name.slice(0, 100) }).catch(function () {});
      }
      await sendEmailVerification(cred.user);
      passwordForm.reset();
      setPlainStatus(authStatus, "", "");
    } catch (err) {
      setPlainStatus(authStatus, friendlyError(err), "is-error");
    } finally {
      pwdSignUpBtn.disabled = false;
    }
  });
}

// Email verification actions
if (sendVerifyBtn) {
  sendVerifyBtn.addEventListener("click", async function () {
    if (!auth.currentUser) return;
    sendVerifyBtn.disabled = true;
    try {
      await sendEmailVerification(auth.currentUser);
      setPlainStatus(verifyStatus, "Verification email sent! Check your inbox (and spam folder), click the link, then hit Refresh.", "is-success");
    } catch (err) {
      setPlainStatus(verifyStatus, friendlyError(err), "is-error");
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
        activeUser = auth.currentUser;
        if (isOwnerUser(activeUser)) {
          showView("owner");
        } else {
          await recordProfileView(activeUser);
          attachConversationListener(activeUser.uid);
        }
      } else {
        setPlainStatus(verifyStatus, "Not verified yet — click the link in your email first, then tap Refresh.", "is-error");
      }
    } catch (err) {
      setPlainStatus(verifyStatus, friendlyError(err), "is-error");
    } finally {
      refreshVerifyBtn.disabled = false;
    }
  });
}

// Sign out handlers
function doSignOut() {
  stopListeners();
  clearQuote();
  currentConvData = null;
  activeUser = null;
  loggedViewUid = null;
  signOut(auth).catch(function () {});
}
[verifySignOutBtn, reqSignOutBtn, pendingSignOutBtn, declinedSignOutBtn, waSignOutBtn].forEach(
  function (btn) {
    if (btn) btn.addEventListener("click", doSignOut);
  }
);

// Submit chat request (visitor agrees!)
if (reqForm) {
  reqForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!activeUser || !isVerifiedVisitorUser(activeUser)) return;

    const name = reqName ? reqName.value.trim() : "";
    const note = reqNote ? reqNote.value.trim() : "";
    const agreed = reqAgree ? reqAgree.checked : false;

    if (!name || !note) {
      setPlainStatus(reqStatus, "Please enter your name and a short intro note.", "is-error");
      return;
    }
    if (!agreed) {
      setPlainStatus(reqStatus, "Please tick the agreement checkbox to request a private chat.", "is-error");
      return;
    }

    reqSubmitBtn.disabled = true;
    setPlainStatus(reqStatus, "Sending your private chat request…", "");

    try {
      await setDoc(doc(db, "conversations", activeUser.uid), {
        visitorUid: activeUser.uid,
        visitorName: name.slice(0, 100),
        visitorEmail: activeUser.email,
        requestNote: note.slice(0, 500),
        status: "pending",
        visitorAgreed: true,
        ownerAgreed: false,
        lastMessage: note.slice(0, 500),
        lastSender: "visitor",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        acceptedAt: null,
        unreadByOwner: true,
        unreadByVisitor: false,
        visitorLastReadAt: serverTimestamp(),
        ownerLastReadAt: null
      });
      reqForm.reset();
      if (reqNoteCount) reqNoteCount.textContent = "0 / 500";
      setPlainStatus(reqStatus, "", "");
    } catch (err) {
      setPlainStatus(reqStatus, friendlyError(err), "is-error");
    } finally {
      reqSubmitBtn.disabled = false;
    }
  });
}

// Withdraw pending request
if (withdrawReqBtn) {
  withdrawReqBtn.addEventListener("click", async function () {
    if (!activeUser) return;
    if (!window.confirm("Withdraw your pending chat request?")) return;
    withdrawReqBtn.disabled = true;
    try {
      await deleteDoc(doc(db, "conversations", activeUser.uid));
    } catch (err) {
      setPlainStatus(pendingStatus, friendlyError(err), "is-error");
    } finally {
      withdrawReqBtn.disabled = false;
    }
  });
}

// Send WhatsApp message (ONLY active when mutually accepted!)
if (waReplyForm) {
  waReplyForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!activeUser || !currentConvData || currentConvData.status !== "accepted") return;

    const text = waReplyInput ? waReplyInput.value.trim() : "";
    if (!text) return;
    if (text.length > 2000) {
      setPlainStatus(waReplyStatus, "Message must be 2000 characters or fewer.", "is-error");
      return;
    }

    waReplyBtn.disabled = true;
    setPlainStatus(waReplyStatus, "", "");

    try {
      const convRef = doc(db, "conversations", activeUser.uid);
      const msgRef = doc(collection(db, "conversations", activeUser.uid, "messages"));

      const batch = writeBatch(db);
      batch.set(msgRef, {
        senderRole: "visitor",
        senderUid: activeUser.uid,
        text: text,
        createdAt: serverTimestamp(),
        replyToText: replyTarget ? replyTarget.text : "",
        replyToSender: replyTarget ? replyTarget.sender : ""
      });
      batch.update(convRef, {
        lastMessage: text,
        lastSender: "visitor",
        updatedAt: serverTimestamp(),
        unreadByOwner: true,
        visitorLastReadAt: serverTimestamp()
      });
      await batch.commit();

      waReplyInput.value = "";
      clearQuote();
      waReplyInput.focus();
    } catch (err) {
      setPlainStatus(waReplyStatus, friendlyError(err), "is-error");
    } finally {
      waReplyBtn.disabled = false;
    }
  });

  if (waReplyInput) {
    waReplyInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        waReplyForm.requestSubmit();
      }
    });
  }
}

// Boot
persistenceReady.then(async function () {
  await handleIncomingEmailLink();

  onAuthStateChanged(auth, function (user) {
    stopListeners();
    clearQuote();
    activeUser = user;

    if (!user || user.isAnonymous) {
      showView("auth");
      return;
    }

    if (isOwnerUser(user)) {
      showView("owner");
      return;
    }

    if (!user.emailVerified) {
      if (verifyEmailLabel) verifyEmailLabel.textContent = user.email || "your email";
      showView("verify");
      return;
    }

    // Verified visitor! Log profile view and watch their conversation/request state.
    recordProfileView(user);
    attachConversationListener(user.uid);
  });
});
