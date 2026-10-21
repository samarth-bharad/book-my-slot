# Book My Slot – PlayMapJS

A full-stack sports turf booking platform featuring interactive OpenStreetMap (Leaflet) exploration, real-time slot locking, Razorpay payment gateway integration, and automated Resend email confirmations.

---

## 🏗️ Project Architecture

```text
book_my_slot/
├── client/          # Frontend: React 19 + Vite 8 + Tailwind CSS 4
├── server/          # Backend: Node.js + Express + MySQL2 (ES Modules)
├── .gitignore       # Git exclusion rules for node_modules, .env, and uploads
├── package.json     # Root convenience scripts
└── README.md        # Setup & running guide
```

---

## 🚀 Quick Start Guide (For Beginners)

### 1. Prerequisites
Make sure you have:
- **Node.js** (v18 or newer)
- **npm** (v9 or newer)
- **Git**

> **Windows PowerShell Tip:** If PowerShell shows a script execution error when running `npm`, use `npm.cmd` instead of `npm`.

---

### 2. Dependency Installation

If cloning for the first time, install dependencies for both the frontend and backend:

**Option A (Using Root Script):**
```bash
npm.cmd run install:all
```

**Option B (Installing Separately):**
```bash
# In the client folder:
cd client
npm.cmd install

# In the server folder:
cd ../server
npm.cmd install
```

---

### 3. Starting the Applications

Open two terminal windows:

#### Terminal 1 — Start Backend Server (Express)
```bash
cd server
npm.cmd run dev
```
* **Server URL:** [http://localhost:5000](http://localhost:5000)
* **Health Check Endpoint:** [http://localhost:5000/api/health](http://localhost:5000/api/health)

#### Terminal 2 — Start Frontend Client (Vite + React)
```bash
cd client
npm.cmd run dev
```
* **Frontend App:** [http://localhost:5173](http://localhost:5173)

---

### 4. Health Check Verification

1. Open your browser and navigate to:
   ```text
   http://localhost:5000/api/health
   ```
2. You will see a JSON response confirming the server is online:
   ```json
   {
     "status": "ok",
     "service": "Book My Slot API",
     "uptimeSeconds": 12,
     "timestamp": "2026-10-22T...",
     "environment": "development",
     "database": {
       "status": "unconfigured",
       "message": "Database credentials not yet configured in .env file."
     }
   }
   ```
   *(Note: The server health check does not require a database connection to pass successfully).*

3. Open the frontend at [http://localhost:5173](http://localhost:5173) to see the live status indicator connected to your backend API.

---

## ⚙️ Configuration (.env)

The server configuration template is located at [`server/.env.example`](file:///C:/Users/samar/Desktop/Projects/book_my_slot/server/.env.example). 

In Phase 2, create a `.env` file inside `server/` with your local database credentials:
```env
PORT=5000
CLIENT_URL=http://localhost:5173
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=book_my_slot_db
```

---

## 🗺️ Development Roadmap

- [x] **Phase 1**: Project scaffolding, Vite + React, Tailwind CSS, Express API, safe health check, Git tracking.
- [ ] **Phase 2**: Database schema migration, JWT authentication & roles (Customer, Owner, Admin).
- [ ] **Phase 3**: Turf creation, Leaflet pin picker, multiple image uploads.
- [ ] **Phase 4**: Interactive turf exploration map, filters, and turf details.
- [ ] **Phase 5**: Real-time slot engine, concurrency locking, and Razorpay test payments.
- [ ] **Phase 6**: Admin approval dashboard & Resend transactional emails.
- [ ] **Phase 7**: GitHub backup and cloud deployment.
