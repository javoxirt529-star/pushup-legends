# PUSHUP LEGENDS - avtomatik deploy (admin qadamisiz)
# Ishga tushirish: loyiha papkasida (package.json yonida)  ->  .\deploy.ps1
$ErrorActionPreference = "Stop"

function Step($t) { Write-Host "`n=== $t ===" -ForegroundColor Cyan }

# ---------- Kerakli ma'lumotlar ----------
$ref      = Read-Host "Supabase project ref (masalan abcdxyz123)"
$anon     = Read-Host "Supabase anon public key"
$ghUser   = Read-Host "GitHub username"
$siteName = Read-Host "Netlify sayt nomi (masalan pushup-legends)"
$siteUrl  = "https://$siteName.netlify.app"
$supaUrl  = "https://$ref.supabase.co"

# ---------- 1. Asboblar ----------
Step "Asboblarni o'rnatish"
npm.cmd install -g supabase netlify-cli
npm.cmd install

# ---------- 2. .env.local ----------
Step ".env.local yaratish"
@"
VITE_SUPABASE_URL=$supaUrl
VITE_SUPABASE_ANON_KEY=$anon
"@ | Set-Content -Encoding utf8 .env.local

# ---------- 3. Supabase: link + schema ----------
Step "Supabase login va link"
supabase login
supabase link --project-ref $ref

Step "Schema (schema.sql, keyin phase6_migration.sql)"
try {
    supabase db query --linked -f supabase/schema.sql
    supabase db query --linked -f supabase/phase6_migration.sql
} catch {
    Write-Host "CLI orqali schema ishlamadi. Qo'lda bajaring:" -ForegroundColor Yellow
    Write-Host "Supabase Dashboard -> SQL Editor -> schema.sql, keyin phase6_migration.sql -> Run"
    Read-Host "Tugagach Enter bosing"
}

# ---------- 4. Edge Functionlar ----------
Step "Edge Functionlarni deploy qilish (7 ta)"
supabase functions deploy username-login --no-verify-jwt
foreach ($f in "admin-list-users","admin-update-user","admin-ban","admin-delete-user","admin-reset-progress","admin-dashboard") {
    supabase functions deploy $f
}

# ---------- 5. Secrets ----------
Step "Edge Function secrets"
supabase secrets set "SITE_URL=$siteUrl" "EXTRA_ORIGINS=http://localhost:5173"

# ---------- 6. Build tekshiruvi ----------
Step "Build tekshiruvi"
npm.cmd run build

# ---------- 7. GitHub ----------
Step "GitHub ga push"
if (-not (Test-Path .git)) { git init }
git add .
git commit -m "PUSHUP LEGENDS" 2>$null
git branch -M main
$remote = git remote 2>$null
if ($remote -notcontains "origin") {
    git remote add origin "https://github.com/$ghUser/pushup-legends.git"
}
Write-Host "Eslatma: github.com da 'pushup-legends' nomli bo'sh repo oldindan yaratilgan bo'lishi kerak." -ForegroundColor Yellow
git push -u origin main

# ---------- 8. Netlify ----------
Step "Netlify deploy"
netlify login
netlify sites:create --name $siteName
netlify env:set VITE_SUPABASE_URL $supaUrl
netlify env:set VITE_SUPABASE_ANON_KEY $anon
netlify deploy --build --prod

# ---------- 9. Qo'lda qoladigan qadamlar ----------
Step "TAYYOR. Endi faqat shularni qo'lda qiling"
Write-Host "Supabase Dashboard -> Authentication -> URL Configuration:"
Write-Host "  Site URL = $siteUrl"
Write-Host "  Redirect URLs ga qo'shing: http://localhost:5173  va  $siteUrl"
Write-Host "Authentication -> Providers -> Email: confirmations test uchun OFF"
Write-Host "(Ixtiyoriy) Google OAuth: redirect URI = $supaUrl/auth/v1/callback"
Write-Host "`nSayt: $siteUrl" -ForegroundColor Green
