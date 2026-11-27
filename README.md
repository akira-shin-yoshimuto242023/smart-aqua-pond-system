# Smart Aqua Pond Monitoring Prototype

A local demonstration application using Next.js, Tailwind CSS, Express, and MySQL.

## Included functionality
- Login using a hashed password and JWT.
- Dashboard showing the latest saved sensor reading and recent readings.
- Sensor reading API and demo-reading generator.
- AI alert listing, creation, and resolution. AI alerts are observations, not diagnoses.
- Fish inventory listing and status updates.
- Feed inventory listing and feed consumption with stock checks.
- Combined records view.
- Pond profile and operator account views.
- Responsive navigation and status indicators.

## Important limitations
This is a software prototype. It does not connect to physical sensors, cameras, feeders, or aerators. Demo readings and AI alerts are simulated and must be labeled as such during presentation. The current approved database schema does not include dissolved oxygen, camera-detection events, farm/pond tables, or a separate feeding-history table. Those features are therefore not represented as live data.

## Requirements
- Node.js 22 or compatible LTS
- MySQL Server and MySQL Workbench
- VS Code

## 1. Database
In MySQL Workbench, execute `backend/database/schema.sql` if you are creating the database from scratch.

If you already created the database using the approved schema, do not run the schema again unnecessarily. Verify:
```sql
USE aquapond_db;
SHOW TABLES;
```

## 2. Backend
Open a terminal:
```powershell
cd backend
npm install
```
Create `.env` based on `.env.example`. Set your own MySQL username and password. Do not commit `.env`.

Create or reset the demo admin password:
```powershell
npm run set-admin
```
The script reads `ADMIN_USERNAME` and `ADMIN_PASSWORD` from `.env` and stores a bcrypt hash. Default username in the example is `admin`; choose a strong local demo password.

Start the API:
```powershell
npm run dev
```
Test:
- http://localhost:5000/api/health
- http://localhost:5000/api/db-health

## 3. Frontend
Open another terminal:
```powershell
cd frontend
npm install
```
Create `.env.local` from `.env.example` if needed. Then:
```powershell
npm run dev
```
Open http://localhost:3000.

## 4. Login
Use the username and password configured in `backend/.env` when running `npm run set-admin`.

## 5. Demo workflow
1. Sign in.
2. Open Overview and use the clearly labeled demo-reading action to add a simulated reading.
3. Open AI Analysis and create a sample simulated observation.
4. Open Response & Feeding to consume feed from the current stock record.
5. Open Records to inspect saved database records.
6. Open Fish Inventory through the pond profile/records area or the API.

## API overview
All endpoints are prefixed with `/api`.
- `GET /health`
- `GET /db-health`
- `POST /auth/login`
- `GET /auth/me`
- `GET /sensors/latest`
- `GET /sensors/readings?limit=30`
- `GET /alerts`
- `POST /alerts` (authenticated)
- `PATCH /alerts/:id/resolve` (authenticated)
- `GET /fish`
- `POST /fish` (authenticated)
- `PATCH /fish/:id` (authenticated)
- `DELETE /fish/:id` (authenticated)
- `GET /feed`
- `POST /feed/add` (authenticated)
- `POST /feed/consume` (authenticated)
- `GET /records`
- `GET /operators/me`
- `GET /camera`

## Security notes
- Passwords are stored as bcrypt hashes.
- JWT secret must be changed from the example value.
- The frontend stores the JWT in localStorage for this local prototype. For a public deployment, prefer secure, HTTP-only cookies and add CSRF protections, rate limiting, HTTPS, backups, and stricter role authorization.
- Do not expose MySQL directly to the browser.
