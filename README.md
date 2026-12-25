# Somadula Lakshmi Sri Raja Rajeswari

Personal website and printable resume of **Somadula Lakshmi Sri Raja Rajeswari** — B.Tech Information Technology student at Vishnu Institute of Technology, Bhimavaram.

Designed in a **classic minimal** editorial style using a **Burgundy Red & Royal Blue** palette across light *Paper* and midnight-royal *Ink* reading modes, with a dedicated A4 print layout and a full-stack **Firebase** real-time 2-way private chat.

## Files

- `index.html` — Portfolio, resume, contact links, and visitor private 2-way chat panel
- `admin.html` & `admin.js` — Owner-only Private Inbox dashboard (protected by Firebase Auth + Firestore Security Rules)
- `chat.js` — Visitor real-time chat client using Firebase Anonymous Auth + Cloud Firestore
- `firebase-config.js` — Shared Firebase v11 modular Web SDK initialization (`lakshmisri-portfolio`)
- `firestore.rules` — Strict server-side Cloud Firestore Security Rules
- `firebase.json` & `.firebaserc` — Firebase CLI configuration
- `styles.css` — Classical Burgundy Red & Royal Blue design tokens, responsive layout, chat/inbox UI, light/dark themes, and print styles
- `script.js` — Theme switcher, scroll-spy navigation, scroll reveals, copy buttons, and print action
- `favicon.svg` — Royal blue & burgundy `L.S.` monogram tab icon
- `.nojekyll` — Ensures GitHub Pages serves static files cleanly

## Firebase One-Time Setup (`lakshmisri-portfolio`)

1. **Enable Authentication providers** (*Build → Authentication → Sign-in method*):
   - Enable **Anonymous** (for isolated private visitor threads)
   - Enable **Google** and/or **Email/Password** (for your owner login at `admin.html`)
2. **Authorized Domains** (*Authentication → Settings → Authorized domains*):
   - Add **`lakshmisri04.github.io`** (no `https://`)
3. **Create Cloud Firestore Database** (*Build → Firestore Database → Create database*):
   - Choose your closest location (e.g. `asia-south1` Mumbai) in **Production mode**
4. **Publish Security Rules** (*Firestore Database → Rules*):
   - Paste the contents of **`firestore.rules`** and click **Publish**
5. **Sign into your Private Inbox**:
   - Visit `https://lakshmisri04.github.io/admin.html` and sign in with **`lakshmisri.somadula@gmail.com`** (Google Sign-In is verified automatically; Email/Password sends a quick verification email).

## Edit & Preview in VS Code

1. Open this folder in VS Code.
2. Install the recommended **Live Server** extension (`ritwickdey.LiveServer`) if prompted.
3. Right-click `index.html` and select **Open with Live Server** to preview changes live.

## Publish Free on GitHub Pages (Always Active 24/7)

1. Go to [GitHub](https://github.com/new) and create a new **public** repository named **`lakshmisri04.github.io`**.
2. Upload all files from this folder (`index.html`, `styles.css`, `script.js`, `favicon.svg`, `.nojekyll`, `README.md`).
3. Open **Settings → Pages**.
4. Under **Build and deployment**, set **Source** to *Deploy from a branch*, select **`main`** and **`/ (root)`**, then click **Save**.
5. After about a minute, your website will be live permanently at:
   `https://lakshmisri04.github.io`
