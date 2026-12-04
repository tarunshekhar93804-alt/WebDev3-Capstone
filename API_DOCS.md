# BookMyShow Capstone — API Documentation

Base URL (Local): `http://localhost:5000/api`

---

## 1. Health Check
- **GET** `/api/health`
- **Access:** Public
- **Response:** `200 OK` with service status and timestamp.

---

## 2. Authentication & GitHub OAuth (`/api/auth`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/auth/register` | Public | Register a new user (`name`, `email`, `password`, optional `role`) |
| `POST` | `/api/auth/login` | Public | Authenticate user and receive JWT (`email`, `password`) |
| `GET` | `/api/auth/me` | Private (JWT) | Return logged-in user profile |
| `GET` | `/api/auth/github` | Public | Redirect to GitHub OAuth 2.0 login |
| `GET` | `/api/auth/github/callback` | Public | GitHub OAuth callback; issues JWT and redirects to frontend |

**Header for Private Routes:**
```
Authorization: Bearer <JWT_TOKEN>
```

---

## 3. Shows / Events CRUD (`/api/shows`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/shows` | Public | List shows (supports `?category=Movie&city=Mumbai&search=IMAX`) |
| `GET` | `/api/shows/:id` | Public | Get single show details and `bookedSeats` |
| `POST` | `/api/shows` | Admin (RBAC) | Create a new show |
| `PUT` | `/api/shows/:id` | Admin (RBAC) | Update show fields |
| `DELETE` | `/api/shows/:id` | Admin (RBAC) | Delete a show |

**Sample `POST /api/shows` Body:**
```json
{
  "title": "Dune: Part Two (IMAX)",
  "description": "Sci-fi epic in IMAX.",
  "category": "Movie",
  "city": "Delhi NCR",
  "venue": "PVR Select Citywalk",
  "showTime": "2026-12-28T18:00:00.000Z",
  "price": 600,
  "totalSeats": 40
}
```

---

## 4. Ticket Bookings & Email Notifications (`/api/bookings`)

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/api/bookings` | Private (User/Admin) | Atomically book seats, send confirmation email, emit Socket.IO update |
| `GET` | `/api/bookings/my` | Private | Get bookings for the logged-in user |
| `GET` | `/api/bookings` | Admin (RBAC) | Get all bookings across all users |
| `PATCH` | `/api/bookings/:id/cancel` | Owner or Admin | Cancel booking, release seats, emit Socket.IO update |

**Sample `POST /api/bookings` Body:**
```json
{
  "showId": "<SHOW_OBJECT_ID>",
  "seats": ["A1", "A2"]
}
```

---

## 5. Real-Time Events (Socket.IO + EventEmitter)

| Event | Direction | Description |
| :--- | :--- | :--- |
| `onlineCount` | Server → Client | Active connected user count |
| `seatUpdate` | Server → Client | Real-time seat booking/cancellation payload (`showId`, `availableSeats`, `bookedSeats`) |
| `liveNotification` | Server → Client | Live toast/feed notification for bookings, cancellations, and new shows |
| `joinRoom` | Client → Server | Join a chat room (`{ room: "lobby", userName }`) |
| `chatMessage` | Bidirectional | Send/receive live chat messages in the room |
