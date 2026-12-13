# PUSHUP LEGENDS — Deploy qo'llanmasi

## 1. Supabase sozlamalari

### 1.1 Project yaratish
- supabase.com da yangi project yarating
- Project Settings → API dan `Project URL` va `anon public` key ni oling

### 1.2 Schema ni qo'llash
Supabase Dashboard → **SQL Editor** da quyidagi fayllarni KETMA-KETLIKDA ishga tushiring (har birini to'liq paste → Run):
1. `supabase/schema.sql` — asosiy schema (jadvallar, RLS, funksiyalar)
2. `supabase/phase6_migration.sql` — duel get_duel_state, policy fix
3. `supabase/phase9_migration.sql` — 30 boss, boss_sessions, taymer
4. `supabase/phase10_migration.sql` — duel vaqt limiti, YADRO valyutasi, hamyon
5. `supabase/phase11_migration.sql` — do'kon, inventar, 10 skin
6. `supabase/phase12_migration.sql` — admin currency/item RPC, VIP bypass

Barchasi idempotent (qayta ishga tushsa ham xato bermaydi).

### 1.3 Edge Functionlarni deploy qilish
```powershell
npm.cmd install -g supabase
supabase login
supabase link --project-ref <sizning-ref>

supabase functions deploy username-login --no-verify-jwt
supabase functions deploy admin-list-users
supabase functions deploy admin-update-user
supabase functions deploy admin-ban
supabase functions deploy admin-delete-user
supabase functions deploy admin-reset-progress
supabase functions deploy admin-dashboard
```

### 1.4 Edge Function secrets
- Supabase Dashboard → Edge Functions → **Secrets**
- `SITE_URL` = `https://sizning-netlify-url.netlify.app` (deploy qilgandan keyin)
- `EXTRA_ORIGINS` = `http://localhost:5173` (dev uchun)
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY` avtomatik beriladi

### 1.5 Authentication sozlamalari
- Dashboard → **Authentication** → **URL Configuration**
  - **Site URL** = `https://sizning-netlify-url.netlify.app`
  - **Redirect URLs** ga qo'shing:
    - `http://localhost:5173`
    - `https://sizning-netlify-url.netlify.app`
- Dashboard → **Authentication** → **Sign In / Providers** → **Email**
  - **Email confirmations**: test uchun **OFF**, production uchun **ON**

### 1.6 Google OAuth (ixtiyoriy)
1. Google Cloud Console → APIs & Services → Credentials → **Create OAuth client ID** (Web application)
2. Authorized redirect URI: `https://<sizning-ref>.supabase.co/auth/v1/callback`
3. Client ID + Client Secret ni Supabase Dashboard → Authentication → Providers → **Google** ga kiriting
4. Enable qiling

### 1.7 Admin bo'lish
SQL Editor da (o'z emailingiz bilan):
```sql
update public.profiles set is_admin = true
where id = (select id from auth.users where email = 'SIZNING_EMAILINGIZ');
```
Qayta kiring — sidebar'da "Admin panel" paydo bo'ladi.

---

## 2. Local development

```powershell
# .env.local yarating (package.json yonida)
# VITE_SUPABASE_URL=https://<ref>.supabase.co
# VITE_SUPABASE_ANON_KEY=<anon-key>

npm.cmd install
npm.cmd run dev      # http://localhost:5173
```

---

## 3. Netlify deploy

### 3.1 GitHub ga push
```powershell
git init
git add .
git commit -m "PUSHUP LEGENDS"
git branch -M main
git remote add origin https://github.com/SIZNING_USERNAME/pushup-legends.git
git push -u origin main
```
`.env.local` git'ga bormaydi (.gitignore da) — to'g'ri shunday.

### 3.2 Netlify da ulash
- app.netlify.com → **Add new site** → **Import existing project** → GitHub repo tanlang
- Build settings (avtomatik `netlify.toml` dan olinadi):
  - Build command: `npm run build`
  - Publish directory: `dist`
- Environment variables (Netlify → Site settings → Environment):
  - `VITE_SUPABASE_URL` = `https://<ref>.supabase.co`
  - `VITE_SUPABASE_ANON_KEY` = `<anon-key>`
- **Deploy**

### 3.3 Deploy dan keyin
- Netlify URL ni oling (masalan `https://pushup-legends.netlify.app`)
- Supabase → Authentication → Site URL va Redirect URLs ga shu URL ni qo'shing
- Supabase → Edge Functions → Secrets → `SITE_URL` ni shu URL ga yangilang

---

## 4. MediaPipe fayllari (kamera uchun)

`public/mediapipe/` papkasi allaqachon tayyor:
- `pose_landmarker_full.task` (9 MB model)
- `wasm/vision_wasm_internal.js` + `.wasm`
- `wasm/vision_wasm_module_internal.js` + `.wasm`

Agar qayta yuklash kerak bo'lsa:
```powershell
# wasm fayllari node_modules dan:
copy node_modules\@mediapipe\tasks-vision\wasm\* public\mediapipe\wasm\

# model fayli:
curl -o public\mediapipe\pose_landmarker_full.task https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task
```

Kamera faqat **HTTPS yoki localhost** da ishlaydi. Netlify HTTPS beradi.

---

## 5. First-run checklist

- [ ] Supabase project yaratildi
- [ ] `schema.sql` ishga tushirildi
- [ ] `phase6_migration.sql` ishga tushirildi
- [ ] Edge Functionlar deploy qilindi (7 ta)
- [ ] Edge Function `SITE_URL` secret o'rnatildi
- [ ] `.env.local` to'ldirildi (URL + anon key)
- [ ] `npm run dev` ishladi, ro'yxatdan o'tildi
- [ ] Admin qilindi (SQL update)
- [ ] Google Cloud Console da OAuth client yaratildi (ixtiyoriy)
- [ ] GitHub ga push qilindi
- [ ] Netlify da site yaratildi, env vars o'rnatildi
- [ ] Deploy muvaffaqiyatli
- [ ] Supabase Site URL + Redirect URLs ga Netlify URL qo'shildi
- [ ] Production'da ro'yxatdan o'tish/kirish sinab ko'rildi
- [ ] Kamera ishladi (MediaPipe)
- [ ] PWA — telefonda "Bosh ekranga qo'shish" ishladi

---

## 6. Texnik xulosalar

- **TypeScript strict**, `noUnusedLocals`/`noUnusedParameters` — `npm run build` zero error
- **RLS** har bir jadvalda
- **Service-role kalit** faqat Edge Functionlarda
- **record_rep** server-side rate-limit (60/min, 500ms, 3000 XP/day) + anomaly flag
- **Offline** — IndexedDB navbat, internet qaytganda `sync_offline_reps`
- **PWA** — installable, oflayn ishlaydi (MediaPipe wasm + model precached)
- **Realtime** — duellar va jonli leaderboard
- **UI** — 100% o'zbek (lotin yozuvi), black/orange premium dizayn
