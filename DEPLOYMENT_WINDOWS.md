# 🪟 Windows Deployment Guide — Intelligence Division MMS

A clear, step-by-step guide to run this system on a **Windows PC**.

There are two ways to deploy. Pick one:

- **Option A — Single PC (SQLite):** quickest. Everything on one computer. Good for testing or one-machine use.
- **Option B — Server for 2–3 PCs (PostgreSQL):** one Windows PC is the "server"; the other PCs just use a web browser. This is the shared-data setup. **Recommended for your real deployment.**

Do **PART 1** first (common to both), then jump to **PART 2A** or **PART 2B**.

---

## PART 1 — Prepare the Windows PC (do this once)

### Step 1.1 — Install Node.js
1. Go to **https://nodejs.org**
2. Download the **LTS** version (the big green button), e.g. "20.x.x LTS".
3. Run the installer. Click **Next** through it. Leave **"Add to PATH"** checked. Finish.
4. Verify: press **Windows key**, type `cmd`, open **Command Prompt**, and type:
   ```
   node --version
   npm --version
   ```
   You should see version numbers. If you do, Node is installed. ✅

### Step 1.2 — Copy the project onto this PC
1. Copy the project folder to a simple location, e.g. **`C:\mms`**.
2. ⚠️ **Do NOT copy these** (they are machine-specific and will be re-created):
   - the `node_modules` folder
   - the `prisma\dev.db` file (only skip if you want a fresh empty database)
3. Easiest way to copy: zip the folder on the old PC (right-click → Send to → Compressed folder),
   **excluding `node_modules`**, then unzip into `C:\mms` on the new PC.

### Step 1.3 — Open a Command Prompt inside the project folder
1. Open **File Explorer** and go to `C:\mms`.
2. Click the **address bar**, type `cmd`, and press **Enter**.
3. A black Command Prompt window opens, already in `C:\mms`. You'll run all commands here.

### Step 1.4 — Install the project's packages
In that Command Prompt, run:
```
npm install
```
Wait for it to finish (1–2 minutes).

➡️ Now go to **PART 2A** (single PC) **or** **PART 2B** (server for multiple PCs).

---

## PART 2A — Option A: Single PC (SQLite)

In the same Command Prompt (inside `C:\mms`):

```
npx prisma generate
npx prisma db push
npm run seed
npm start
```

You'll see a message like:
```
This PC (server):   http://localhost:3000
```

Open a browser and go to **http://localhost:3000**.
Log in with **admin / admin123**, then change the password (top-right → Change Password).

✅ Done. To stop the server, click the Command Prompt window and press **Ctrl + C**.
To start it again later, open cmd in `C:\mms` and run `npm start`.

---

## PART 2B — Option B: Server for 2–3 PCs (PostgreSQL)

Do this on the PC that will be the **server**. The other PCs need nothing but a browser.

### Step 2B.1 — Install PostgreSQL
1. Go to **https://www.postgresql.org/download/windows/** → "Download the installer".
2. Run it. Click **Next** through the steps.
3. When asked for a **password for the `postgres` user**, type one and **write it down** —
   you'll need it. (Example used below: `postgres123`.)
4. Leave the port as **5432**. Finish the install.

### Step 2B.2 — Create the database
1. Press **Windows key**, type **SQL Shell (psql)**, open it.
2. Press **Enter** to accept Server, Database, Port, Username defaults.
3. Type the **postgres password** you set during install.
4. At the `postgres=#` prompt, type this and press Enter:
   ```sql
   CREATE DATABASE intel_division;
   ```
   You should see `CREATE DATABASE`. Type `\q` and Enter to exit.

### Step 2B.3 — Point the app at PostgreSQL
1. In `C:\mms\prisma`, open **`schema.prisma`** with Notepad.
2. Find this block near the top:
   ```prisma
   datasource db {
     provider = "sqlite"
     url      = env("DATABASE_URL")
   }
   ```
   Change `"sqlite"` to `"postgresql"`:
   ```prisma
   datasource db {
     provider = "postgresql"
     url      = env("DATABASE_URL")
   }
   ```
   Save and close.

3. In `C:\mms`, open the **`.env`** file with Notepad. Change the `DATABASE_URL` line to
   (use YOUR postgres password instead of `postgres123`):
   ```
   DATABASE_URL="postgresql://postgres:postgres123@localhost:5432/intel_division"
   ```
   Also change `JWT_SECRET` to any long random text, e.g.:
   ```
   JWT_SECRET="my-very-long-random-secret-9f8a7b6c5d4e3f2a1b"
   ```
   Save and close.

   > If `.env` is hidden: in File Explorer click **View → Show → Hidden items**.

### Step 2B.4 — Create tables and the admin account
In the Command Prompt (inside `C:\mms`):
```
npx prisma generate
npx prisma db push
npm run seed
```

### Step 2B.5 — Start the server
```
npm start
```
You'll see lines like:
```
This PC (server):   http://localhost:3000
Other PCs (LAN):    http://192.168.1.50:3000
```
**Write down that `192.168.x.x` address** — that's what the other PCs will use.
(You can also find it any time by running `ipconfig` and reading **IPv4 Address**.)

### Step 2B.6 — Allow other PCs through the Windows Firewall
On the server PC:
1. Press **Windows key**, type **Windows Defender Firewall with Advanced Security**, open it.
2. Click **Inbound Rules** → **New Rule…**
3. Rule type: **Port** → Next.
4. **TCP**, Specific local ports: **3000** → Next.
5. **Allow the connection** → Next → keep all checkboxes → Next.
6. Name it **MMS Port 3000** → Finish.

### Step 2B.7 — Connect from the other PCs
On each other PC, open a browser and go to (using the server's address):
```
http://192.168.1.50:3000
```
Log in with **admin / admin123** (or an account the admin created). ✅

---

## PART 3 — Keep the server running automatically (recommended for Option B)

So you don't have to keep a Command Prompt open, install **PM2**:

```
npm install -g pm2
npm install -g pm2-windows-startup
pm2-startup install
pm2 start src/server.js --name mms
pm2 save
```

Now the server starts on its own when Windows boots.
Useful commands: `pm2 status`, `pm2 restart mms`, `pm2 logs mms`, `pm2 stop mms`.

---

## PART 4 — Backups

- **SQLite (Option A):** copy the file `C:\mms\prisma\dev.db`. That one file is your whole database.
- **PostgreSQL (Option B):** open Command Prompt and run:
  ```
  "C:\Program Files\PostgreSQL\16\bin\pg_dump" -U postgres intel_division > C:\mms-backup.sql
  ```
  (adjust the version number `16` to match your install). Keep these backups somewhere safe.

---

## PART 5 — Common problems

| Problem | Fix |
|--------|-----|
| `'node' is not recognized` | Node.js not installed or PATH not set. Reinstall Node, reboot. |
| `'npx' is not recognized` | Same as above — Node didn't install correctly. |
| Other PCs can't open the page | Firewall rule missing (Step 2B.6), or wrong IP. Re-check `ipconfig`. Make sure both PCs are on the same network/WiFi. |
| `password authentication failed` | The password in `.env` doesn't match the PostgreSQL password. Fix the `DATABASE_URL` line. |
| Port 3000 already in use | Something else is using it. Change `PORT=3000` in `.env` to e.g. `PORT=4000` (and the firewall rule + the URL to match). |
| Forgot the admin password | On the server, edit `.env` ADMIN_PASSWORD, then run `npm run seed` — but seed only creates if missing. Instead, ask another admin to reset it, or tell me and I'll add a reset command. |
| Login says "Excel library / data" errors | Make sure you ran `npx prisma db push` and `npm run seed`, and that the server console shows it started. |

---

Need help with any step? Tell me which PART number you're on and what you see on screen.
