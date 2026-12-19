# 🏠 RoomieMatch - Smart Roommate Matching Platform

Full-stack app jo lifestyle, budget aur habits ke basis par compatible roommates match karta hai.

**Stack:** Node.js + Express · PostgreSQL · Vanilla JS frontend (same server se serve hota hai)

## Features
- Register / Login (JWT + bcrypt)
- Detailed profile: city, budget, sleep schedule, cleanliness, smoking, drinking, pets, guests, noise, interests
- **Compatibility score (0-100%)** with per-category breakdown
- Filters: city, max budget, has room / looking
- Connection requests (accept / decline). Mutual request = instant match
- Chat (sirf accepted connections ke beech)
- Rate limiting, helmet, input validation

## Local run

```bash
npm install
cp .env.example .env     # DATABASE_URL aur JWT_SECRET set karo
npm start                # http://localhost:3000
npm test                 # matching algorithm tests
```

PostgreSQL chahiye. Tables app start hone par automatically ban jaati hain.

## GitHub pe daalna

```bash
git init
git add .
git commit -m "Initial commit: RoomieMatch"
git branch -M main
git remote add origin https://github.com/<your-username>/roommate-match.git
git push -u origin main
```

## Live karna (Render - free)

1. Code GitHub pe push karo (upar ke steps).
2. [render.com](https://render.com) pe login karo (GitHub se).
3. **New → Blueprint** → apna `roommate-match` repo select karo.
4. Render `render.yaml` padh kar web service + PostgreSQL database dono bana dega, `JWT_SECRET` aur `DATABASE_URL` khud set ho jayenge.
5. Deploy complete hone par aapko live URL milega (e.g. `https://roommate-match.onrender.com`).

> Note: Render free plan ka web service kuch der inactive rehne par sleep ho jata hai (pehli request 30-50 sec lega). Free Postgres limited time ke liye hota hai, serious use ke liye paid plan lo.

### Alternate: Railway / Neon
- Railway: repo connect karo, PostgreSQL plugin add karo, env vars: `DATABASE_URL`, `JWT_SECRET`, `DATABASE_SSL=true`.
- Koi bhi Node host + Neon/Supabase Postgres bhi chalega (`DATABASE_SSL=true` rakho).

## Environment variables

| Name | Meaning |
|------|---------|
| `DATABASE_URL` | PostgreSQL connection string |
| `JWT_SECRET` | Long random string (token signing) |
| `DATABASE_SSL` | `true` for hosted DBs |
| `PORT` | Auto-set by hosts, default 3000 |

## Project structure

```
server/
  index.js      Express app, static hosting
  routes.js     API: auth, profile, matches, connections, messages
  matching.js   Compatibility algorithm
  db.js         Postgres pool + schema
  auth.js       JWT middleware
public/         Frontend (index.html, style.css, app.js)
tests/          Unit tests
render.yaml     One-click deploy config
```

## Matching kaise kaam karta hai
Weights: Budget 25 · Sleep 15 · Cleanliness 15 · Smoking 10 · Noise 10 · Interests 10 · Drinking 5 · Pets 5 · Guests 5.
`server/matching.js` me change karke apni pasand ke hisaab se tune kar sakte ho.
