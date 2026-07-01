# Intelligence Division — Material Management System

A login-protected portal for managing **Contracts, Inventory, and Delivery Challans**,
with Excel import/export and PDF reports. Backend: Node.js + Express + Prisma.
Runs on **SQLite** (single PC) or **PostgreSQL** (shared LAN server) with the same code.

---

## 1. Quick start (development / single PC)

```bash
npm install            # one time
npx prisma db push     # create the database tables (one time)
npm run seed           # create the first admin account (one time)
npm start              # start the server
```

Then open **http://localhost:3000** and log in.

**Default admin login** (from `.env`):
- Username: `admin`
- Password: `admin123`
- ⚠️ Log in and change this immediately (top-right → **Change Password**).

---

## 2. Roles

| Role | Can do |
|------|--------|
| **ADMIN** | Everything: add/edit/**delete** records, **manage users**, reset passwords |
| **OPERATOR** | View, add, and edit records. Cannot delete or manage users. |

- New accounts are created by an Admin (Users page). There is **no public sign-up**.
- **Forgot password?** An Admin opens the **Users** page → selects the user →
  **Edit / Reset Password** → sets a new password.

---

## 3. Deploy on the shared LAN (2–3 PCs)

> 🪟 **Deploying on Windows?** Follow the dedicated step-by-step guide:
> **[DEPLOYMENT_WINDOWS.md](DEPLOYMENT_WINDOWS.md)** — it has exact clicks, commands,
> firewall setup, and auto-start. The summary below is the short version.

One PC acts as the **server**; the others just use a browser. All offline (no internet).

### A) On the SERVER PC

1. Install **Node.js** (https://nodejs.org) and **PostgreSQL** (https://www.postgresql.org/download/).
2. In PostgreSQL, create a database and user, e.g. database `intel_division`.
3. Edit **`prisma/schema.prisma`** — change the datasource provider:
   ```prisma
   datasource db {
     provider = "postgresql"   // was "sqlite"
     url      = env("DATABASE_URL")
   }
   ```
4. Edit **`.env`**:
   ```
   DATABASE_URL="postgresql://USER:PASSWORD@localhost:5432/intel_division"
   JWT_SECRET="<put-a-long-random-string-here>"
   ```
5. Run once:
   ```bash
   npm install
   npx prisma db push
   npm run seed
   npm start
   ```
6. The console prints the address other PCs should use, e.g. `http://192.168.1.50:3000`.
   Find this PC's IP with `ipconfig` (Windows) / `ifconfig` (Mac/Linux).

> Tip: keep the server running automatically with a tool like **PM2**
> (`npm i -g pm2 && pm2 start src/server.js --name mms && pm2 save`).

### B) On the OTHER PCs

Nothing to install. Open a browser to the server's address (e.g. `http://192.168.1.50:3000`)
and log in. Allow the server's port `3000` through the **Windows Firewall** on the server PC.

---

## 4. Backups

- **SQLite:** copy `prisma/dev.db`. That single file is your whole database.
- **PostgreSQL:** use `pg_dump intel_division > backup.sql`.

---

## 5. Security notes

- Passwords are stored **hashed** (bcrypt) — never in plain text.
- Login uses an httpOnly session cookie that expires after 8 hours.
- Change `JWT_SECRET` in `.env` to a long random value before real use.
- This is for a trusted LAN. Do not expose port 3000 to the public internet
  without HTTPS and additional hardening.

---

## Project layout

```
src/            backend (Express API + auth)
prisma/         database schema + seed
public/         the portal (HTML/CSS/JS the browser loads)
sample_*.xlsx   example import files
```
