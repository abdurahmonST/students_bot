## Course Management API (NestJS + Prisma)

### Setup

- Copy environment: create `.env` with

```
DATABASE_PROVIDER=postgresql
DATABASE_URL=postgresql://postgres:abdurahmon0088@localhost:5432/bot?schema=public
BOT_TOKEN=7750263010:AAG70ah0-c9Rg9HVhCI3proIfo2FmnixHgk
PORT=3000
```

- Install dependencies:

```
npm install
```

- Generate Prisma Client and apply migrations (create an initial migration interactively):

```
npx prisma migrate dev --name init
```

- Start dev server:

```
npm run start:dev
```

### API Endpoints

- Courses
  - POST `/courses`
  - GET `/courses?status=upcoming|ongoing|ended`
  - GET `/courses/:id`
  - PATCH `/courses/:id`
  - DELETE `/courses/:id` (blocked if enrollments exist)
  - GET `/courses/:id/roster`

- Instructors
  - POST `/instructors`
  - GET `/instructors`
  - GET `/instructors/:id/courses`

- Students
  - POST `/students`
  - GET `/students`
  - GET `/students/:id`
  - GET `/students/:id/history`

- Enrollments
  - POST `/enroll`
  - POST `/complete`
  - POST `/unenroll`
  - GET `/enrollments/active`

### Business Rules

- `seatsAvailable` initialized to `capacity`, decremented on enroll, incremented on unenroll (transactional).
- On capacity change, `seatsAvailable = max(0, capacity - currentEnrolledCount)`.

### Notes

- Validation enabled globally via `class-validator` / `class-transformer`.
- Key events are logged with NestJS `Logger` (course created/deleted, enroll, unenroll, completion).
- Next step: integrate a Telegram bot (grammy) that consumes these endpoints to drive user flows.

### Telegram Bot

- Bot avtomatik ishga tushadi (`BOT_TOKEN` mavjud bo'lsa).
- Buyruqlar:
  - `/start` — qisqa yordam
  - `/courses` — kurslar ro'yxati
  - `/enroll <courseId> <email>` — e-mail bo'yicha yozilish (talaba yo'q bo'lsa yaratiladi)
  - `/addcourse <title>|<description>|<startDate>|<endDate>|<capacity>[|<instructorId>]` — kurs qo'shish

- Menyu (inline tugmalar):
  - 📚 Kurslar: ro'yxat, kurs haqida ma'lumot, roster, o'chirish
  - 👩‍🏫 O'qituvchilar: (tayyorlash jarayonida, CRUDga tayyor arxitektura)
  - 👩‍🎓 Talabalar: ro'yxat, talaba profili va enrollments
  - 🧾 Enrollments: aktiv enrollmentlar ro'yxati
