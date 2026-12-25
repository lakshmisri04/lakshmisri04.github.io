// Visitor-side real-time 2-way Private Chat (Cloud Firestore + Anonymous Auth)
// Each visitor receives a private conversation keyed by their own Auth UID.
// Security rules prevent any visitor from listing or reading another conversation.

import {
  onAuthStateChanged,
  signInAnonymously
} from "https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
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
  OWNER_EMAIL,
  formatTime,
  isOwnerUser,
  persistenceReady
} from "./firebase-config.js";

const startForm = document.getElementById("privateChatStartForm");
const startName = document.getElementById("chatName");
const startEmail = document.getElementById("chatEmail");
const startBody = document.getElementById("chatMessage");
const startHoney = document.getElementById("chatHoney");
const startCharCount = document.getElementById("chatCharCount");
const startSubmitBtn = document.getElementById("chatStartBtn");
const startStatus = document.getElementById("chatStartStatus");

const ownerNotice = document.getElementById("chatOwnerNotice");
const threadPanel = document.getElementById("chatThreadPanel");
const threadVisitorLabel = document.getElementById("chatThreadVisitor");
const threadBadge = document.getElementById("chatThreadBadge");
const messagesContainer = document.getElementById("chatMessages");
const replyForm = document.getElementById("chatReplyForm");
const replyInput = document.getElementById("chatReplyInput");
const replyBtn = document.getElementById("chatReplyBtn");
const replyStatus = document.getElementById("chatReplyStatus");
const floatingMsgBtn = document.getElementById("floatingMsgBtn");
const privateMessageSection = document.getElementById("privateMessage");

let activeUid = null;
let unsubConv = null;
let unsubMsgs = null;
let currentConvData = null;

function setStatus(el, html, kind) {
  if (!el) return;
  el.className = "form-status" + (kind ? " " + kind : "");
  el.innerHTML = html;
}

function showView(view) {
  if (startForm) startForm.hidden = view !== "start";
  if (ownerNotice) ownerNotice.hidden = view !== "owner";
  if (threadPanel) threadPanel.hidden = view !== "thread";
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
}

function friendlyFirebaseError(err) {
  const code = err && err.code ? err.code : "";
  if (code === "auth/operation-not-allowed") {
    return (
      "Private chat is almost ready — Anonymous sign-in needs to be enabled in Firebase Console (Authentication → Sign-in method). Meanwhile, email me directly at " +
      '<a href="mailto:' + OWNER_EMAIL + '">' + OWNER_EMAIL + "</a>."
    );
  }
  if (code === "permission-denied") {
    return (
      "Private chat database rules are still being finalized. Please email me directly at " +
      '<a href="mailto:' + OWNER_EMAIL + '">' + OWNER_EMAIL + "</a>."
    );
  }
  if (code === "unavailable" || code === "failed-precondition") {
    return (
      "Could not reach the private chat database right now. Please try again shortly or email " +
      '<a href="mailto:' + OWNER_EMAIL + '">' + OWNER_EMAIL + "</a>."
    );
  }
  return (
    "Could not send your message right now. You can also email me privately at " +
    '<a href="mailto:' + OWNER_EMAIL + '">' + OWNER_EMAIL + "</a>."
  );
}

function renderMessages(docs) {
  if (!messagesContainer) return;
  messagesContainer.innerHTML = "";

  if (!docs.length) {
    const empty = document.createElement("p");
    empty.className = "chat-empty-note";
    empty.textContent = "No messages yet. Say hello below.";
    messagesContainer.appendChild(empty);
    return;
  }

  docs.forEach(function (snap) {
    const data = snap.data();
    const isOwner = data.senderRole === "owner";

    const row = document.createElement("div");
    row.className = "chat-bubble-row " + (isOwner ? "is-owner" : "is-visitor");

    const bubble = document.createElement("div");
    bubble.className = "chat-bubble";

    const meta = document.createElement("div");
    meta.className = "chat-bubble-meta";
    meta.textContent = (isOwner ? "Lakshmi Sri" : "You") + " · " + formatTime(data.createdAt);

    const text = document.createElement("p");
    text.className = "chat-bubble-text";
    text.textContent = data.text || "";

    bubble.appendChild(meta);
    bubble.appendChild(text);
    row.appendChild(bubble);
    messagesContainer.appendChild(row);
  });

  messagesContainer.scrollTop = messagesContainer.scrollHeight;
}

function attachConversationListeners(uid) {
  stopListeners();
  activeUid = uid;
  const convRef = doc(db, "conversations", uid);
  const msgsQuery = query(
    collection(db, "conversations", uid, "messages"),
    orderBy("createdAt", "asc")
  );

  unsubConv = onSnapshot(
    convRef,
    function (snap) {
      if (!snap.exists()) {
        currentConvData = null;
        stopListeners();
        showView("start");
        return;
      }

      currentConvData = snap.data();
      showView("thread");

      if (threadVisitorLabel) {
        threadVisitorLabel.textContent = currentConvData.visitorName || "Guest";
      }

      if (threadBadge) {
        if (currentConvData.unreadByVisitor) {
          threadBadge.textContent = "New reply";
          threadBadge.hidden = false;
        } else if (currentConvData.lastSender === "visitor") {
          threadBadge.textContent = "Awaiting reply";
          threadBadge.hidden = false;
        } else {
          threadBadge.hidden = true;
        }
      }

      // Mark owner reply as read once visitor opens/sees the thread
      if (currentConvData.unreadByVisitor && privateMessageSection) {
        const rect = privateMessageSection.getBoundingClientRect();
        const isVisible = rect.top < window.innerHeight && rect.bottom > 0;
        if (isVisible) {
          updateDoc(convRef, { unreadByVisitor: false }).catch(function () {
            // Non-blocking
          });
        }
      }
    },
    function (err) {
      setStatus(replyStatus, friendlyFirebaseError(err), "is-error");
    }
  );

  unsubMsgs = onSnapshot(
    msgsQuery,
    function (snapshot) {
      renderMessages(snapshot.docs);
    },
    function (err) {
      setStatus(replyStatus, friendlyFirebaseError(err), "is-error");
    }
  );
}

// Clear unread badge when visitor scrolls the chat thread into view
if (privateMessageSection && "IntersectionObserver" in window) {
  const readObserver = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (floatingMsgBtn) {
          floatingMsgBtn.classList.toggle("is-hidden", entry.isIntersecting);
        }
        if (
          entry.isIntersecting &&
          activeUid &&
          currentConvData &&
          currentConvData.unreadByVisitor
        ) {
          updateDoc(doc(db, "conversations", activeUid), {
            unreadByVisitor: false
          }).catch(function () {
            // Non-blocking
          });
        }
      });
    },
    { threshold: 0.1 }
  );
  readObserver.observe(privateMessageSection);

  if (floatingMsgBtn) {
    floatingMsgBtn.addEventListener("click", function () {
      window.setTimeout(function () {
        const target =
          threadPanel && !threadPanel.hidden ? replyInput : startName;
        if (target) target.focus({ preventScroll: true });
      }, 450);
    });
  }
}

// Live character count on initial message
if (startBody && startCharCount) {
  const updateCount = function () {
    startCharCount.textContent = startBody.value.length + " / 2000";
  };
  startBody.addEventListener("input", updateCount);
  updateCount();
}

// Restore existing visitor session (or detect signed-in owner)
persistenceReady.then(function () {
  onAuthStateChanged(auth, async function (user) {
    if (!user) {
      stopListeners();
      activeUid = null;
      currentConvData = null;
      showView("start");
      return;
    }

    if (isOwnerUser(user)) {
      stopListeners();
      activeUid = null;
      showView("owner");
      return;
    }

    // Check whether this returning anonymous visitor already has a private thread
    try {
      const snap = await getDoc(doc(db, "conversations", user.uid));
      if (snap.exists()) {
        attachConversationListeners(user.uid);
      } else {
        showView("start");
      }
    } catch (err) {
      // Quietly fall back to start form until Firestore is configured/online
      showView("start");
    }
  });
});

// Start a new private conversation atomically
if (startForm) {
  startForm.addEventListener("submit", async function (event) {
    event.preventDefault();

    if (startHoney && startHoney.value.trim() !== "") {
      startForm.reset();
      setStatus(startStatus, "Thank you — your message was received.", "is-success");
      return;
    }

    const name = startName ? startName.value.trim() : "";
    const email = startEmail ? startEmail.value.trim() : "";
    const text = startBody ? startBody.value.trim() : "";

    if (!name || !text) {
      setStatus(startStatus, "Please enter your name and a message to start.", "is-error");
      return;
    }
    if (name.length > 100) {
      setStatus(startStatus, "Name must be 100 characters or fewer.", "is-error");
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setStatus(startStatus, "Please enter a valid email address, or leave it blank.", "is-error");
      return;
    }
    if (text.length > 2000) {
      setStatus(startStatus, "Message must be 2000 characters or fewer.", "is-error");
      return;
    }

    const origLabel = startSubmitBtn.textContent;
    startSubmitBtn.disabled = true;
    startSubmitBtn.textContent = "Starting…";
    setStatus(startStatus, "Opening your private conversation…", "");

    try {
      await persistenceReady;
      let user = auth.currentUser;
      if (!user) {
        const cred = await signInAnonymously(auth);
        user = cred.user;
      }

      const convRef = doc(db, "conversations", user.uid);
      const firstMsgRef = doc(collection(db, "conversations", user.uid, "messages"));

      const batch = writeBatch(db);
      batch.set(convRef, {
        visitorUid: user.uid,
        visitorName: name,
        visitorEmail: email,
        lastMessage: text,
        lastSender: "visitor",
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        unreadByOwner: true,
        unreadByVisitor: false
      });
      batch.set(firstMsgRef, {
        senderRole: "visitor",
        senderUid: user.uid,
        text: text,
        createdAt: serverTimestamp()
      });
      await batch.commit();

      startForm.reset();
      if (startCharCount) startCharCount.textContent = "0 / 2000";
      setStatus(startStatus, "", "");
      attachConversationListeners(user.uid);
    } catch (err) {
      setStatus(startStatus, friendlyFirebaseError(err), "is-error");
    } finally {
      startSubmitBtn.disabled = false;
      startSubmitBtn.textContent = origLabel;
    }
  });
}

// Send follow-up message inside active private thread
if (replyForm) {
  replyForm.addEventListener("submit", async function (event) {
    event.preventDefault();
    if (!activeUid) return;

    const text = replyInput ? replyInput.value.trim() : "";
    if (!text) return;
    if (text.length > 2000) {
      setStatus(replyStatus, "Message must be 2000 characters or fewer.", "is-error");
      return;
    }

    replyBtn.disabled = true;
    setStatus(replyStatus, "", "");

    try {
      const convRef = doc(db, "conversations", activeUid);
      const msgRef = doc(collection(db, "conversations", activeUid, "messages"));

      const batch = writeBatch(db);
      batch.set(msgRef, {
        senderRole: "visitor",
        senderUid: activeUid,
        text: text,
        createdAt: serverTimestamp()
      });
      batch.update(convRef, {
        lastMessage: text,
        lastSender: "visitor",
        updatedAt: serverTimestamp(),
        unreadByOwner: true
      });
      await batch.commit();

      replyInput.value = "";
      replyInput.focus();
    } catch (err) {
      setStatus(replyStatus, friendlyFirebaseError(err), "is-error");
    } finally {
      replyBtn.disabled = false;
    }
  });

  if (replyInput) {
    replyInput.addEventListener("keydown", function (event) {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        replyForm.requestSubmit();
      }
    });
  }
}
