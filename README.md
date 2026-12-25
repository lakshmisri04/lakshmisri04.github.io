# Somadula Lakshmi Sri Raja Rajeswari

Personal website and printable resume of **Somadula Lakshmi Sri Raja Rajeswari** — B.Tech Information Technology student at Vishnu Institute of Technology, Bhimavaram.

Designed in a **classic minimal** editorial style using a **Burgundy Red & Royal Blue** palette across light *Paper* and midnight-royal *Ink* reading modes, with a dedicated A4 print layout and a full-stack **Firebase** verified-email mutual-consent **WhatsApp-style private chat**.

## Separate Interfaces

- **Public Visitor Interface (`index.html`):** Visitors view your profile, interests, resume, and contact details. To message you, they must sign in with a **verified email** (Google Sign-In, passwordless one-time **Email Link**, or Email/Password + verification link), submit a chat request, and agree to private chat terms. **Only after you accept** does the WhatsApp-style private chat unlock.
- **Owner Workspace (`admin.html`):** Completely separate dashboard strictly locked to **`lakshmisri.somadula@gmail.com`** with 3 live tabs:
  1. **Private Chats** — Accepted WhatsApp-style 2-way conversations (date dividers, `✓`/`✓✓` read receipts, reply quotes, end/delete thread)
  2. **Message Requests** — Review verified visitors asking to chat and click **Accept & Start Chat** or **Decline**
  3. **Profile Views** — Verified visitors who signed in and viewed your profile (name, email, view count, last seen, status)

## Firebase One-Time Setup (`lakshmisri-portfolio`)

1. **Enable Authentication providers** (*Build → Authentication → Sign-in method*):
   - Enable **Google** *(instant verified login)*
   - Enable **Email/Password** AND toggle **Email link (passwordless sign-in)** *(for one-time email sign-in links + account verification)*
   - *(Anonymous sign-in is **not** needed and can stay disabled.)*
2. **Authorized Domains** (*Authentication → Settings → Authorized domains*):
   - Add **`lakshmisri04.github.io`** (no `https://`)
3. **Create Cloud Firestore Database** (*Build → Firestore Database → Create database*):
   - Choose your closest location (e.g. `asia-south1` Mumbai) in **Production mode**
4. **Publish Security Rules** (*Firestore Database → Rules*):
   - Paste the contents of **`firestore.rules`** and click **Publish**
5. **Open Your Owner Workspace**:
   - Visit `https://lakshmisri04.github.io/admin.html` and sign in with **`lakshmisri.somadula@gmail.com`**.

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
