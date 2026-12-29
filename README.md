# Maths Class Tracker (Attendance & Fees PWA)

A mobile-first Progressive Web App (PWA) designed for iPhone to track weekly student attendance (1-tap checklist + QR Code scanning) and monthly class fees (Full / Half / Free cards) with 1-tap Sinhala WhatsApp notifications.

## Classes Included
- **Ja-Ela:** Grades 6–11 Mathematics & Grades 12–13 Combined Mathematics (8 classes)
- **Welipillewa:** Grades 6–11 Mathematics (6 classes)

## Sections
- **SIP College (Ja-Ela)** and **Bright Way (Welipillewa)**: grade-based classes with a monthly fee. Tap **New class** under an institute to add another one (e.g. `Grade 11 Geometry`); it is charged per month and the institute's share is taken as for its other classes
- **Individual & Group**: your own classes, named like your calendar events (e.g. `GROUP CS - CM27`), charged per class day (agreed fee, can be changed for a single day)

> **Upgrading an existing Supabase project?** Run [`supabase/upgrade-private-classes.sql`](supabase/upgrade-private-classes.sql) once in the SQL Editor to enable Individual & Group classes. It keeps all existing data.
>
> To save each class's **WhatsApp group link** (sent to new students in one tap), also run [`supabase/upgrade-whatsapp-group-link.sql`](supabase/upgrade-whatsapp-group-link.sql) once.
>
> To save the **student's own phone number** next to the parent's, also run [`supabase/upgrade-student-phone.sql`](supabase/upgrade-student-phone.sql) once. Numbers already saved stay as the parent's.
>
> To put **one student in several classes** with one QR code, also run [`supabase/upgrade-multiple-classes.sql`](supabase/upgrade-multiple-classes.sql) once. QR codes already sent keep working.
>
> To put part of each institute's income into **Savings**, also run [`supabase/upgrade-savings.sql`](supabase/upgrade-savings.sql) once. It only adds a new table.

## Features
- **1-Tap Attendance Checklist** + **Live Camera QR Code Scanner**
- **Student QR ID Cards** (auto-generated, downloadable PNG & iPhone Share Sheet to WhatsApp)
- **One Student, Several Classes:** add a student once, then put them in any other class. One QR code works in all of them, with attendance and fees kept separately per class
- **Monthly Fee Tracking** (Full Fee, Half Card, Free Card + editable monthly fee per class)
- **No Fee for a Month:** a student who didn't attend can be marked "No fee this month" in Fees. The month stops counting as pending everywhere, adds nothing to income, and can be undone
- **Inline Fee Status** while taking attendance & scanning QR codes
- **Fee Receipt Images:** a designed PNG receipt for each payment. The app copies it and opens the parent's WhatsApp chat to paste it, or shares it with the iPhone Share Sheet
- **1-Tap Sinhala WhatsApp Messages:** Absent Alerts and Fee Reminders to the parent; the QR card to the student; the class group link to both. If only one number is saved, everything goes to that one
- **Cloud Sync + Teacher Login** via Supabase (Free Tier), with automatic Local Mode fallback

---

## Setup & Free Deployment Guide

### 1. Local Development
```bash
npm install
npm run dev
```

### 2. Connect Supabase (Free Cloud Database & Teacher Login)
1. Go to [supabase.com](https://supabase.com) and create a free project.
2. Open **SQL Editor** → paste and run the entire script from [`supabase/schema.sql`](supabase/schema.sql).
3. Go to **Authentication → Users → Add User** and create your Teacher email & password.
4. Go to **Project Settings → API** and copy your **Project URL** and **anon public key**.
5. Copy `.env.example` to `.env` and fill in your values:
   ```env
   VITE_SUPABASE_URL=https://your-project-id.supabase.co
   VITE_SUPABASE_ANON_KEY=your-anon-key
   ```

### 3. Push to GitHub & Deploy Free on Vercel
1. Create a new repository on GitHub (e.g. `maths-class-tracker`).
2. Push this project:
   ```bash
   git remote add origin https://github.com/YOUR_USERNAME/maths-class-tracker.git
   git branch -M main
   git push -u origin main
   ```
3. Go to [vercel.com](https://vercel.com), sign in with GitHub, and click **Add New → Project** → import your repo.
4. Under **Environment Variables**, add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
5. Click **Deploy**!

### 4. Install on iPhone
1. Open your Vercel URL in **Safari** on your iPhone.
2. Tap the **Share** button (square with arrow pointing up).
3. Tap **Add to Home Screen** → **Add**.
4. Open the app from your Home Screen — it runs full-screen with camera QR scanning enabled!
