# One-time go-live helper for shomerr.site. Run from the repo root:  powershell -ExecutionPolicy Bypass -File scripts\go-live.ps1
# It logs in to Vercel (browser), sets the production variables, adds the domains and prints the DNS records.
# It never prints secret values. The emailed admin 2FA is switched on last, and only if you paste a Resend key.
$ErrorActionPreference = "Stop"
$secret = (Select-String -Path "apps\web\.env.local" -Pattern '^ADMIN_SECRET_PATH=(.+)$').Matches[0].Groups[1].Value.Trim()
$v = "npx --yes vercel@latest"
Set-Location "apps\web"

Write-Host "`n1/5  Log in to Vercel (a browser window opens)" -ForegroundColor Cyan
Invoke-Expression "$v login"
Write-Host "`n2/5  Link this folder to your Vercel project (choose your account and the existing project)" -ForegroundColor Cyan
Invoke-Expression "$v link"

function Set-Var($name, $value) {
  $value | Invoke-Expression "$v env add $name production --force" | Out-Null
  Write-Host "   set $name"
}
Write-Host "`n3/5  Production variables" -ForegroundColor Cyan
Set-Var "NEXT_PUBLIC_APP_URL" "https://shomerr.site"
Set-Var "ADMIN_SECRET_PATH" $secret

Write-Host "`n4/5  Domains" -ForegroundColor Cyan
foreach ($d in "shomerr.site", "www.shomerr.site") { Invoke-Expression "$v domains add $d" }
Write-Host "Add the DNS records shown above at the company where you bought shomerr.site, then Vercel shows the domain as valid."

Write-Host "`n5/5  Emailed admin code (do this last)" -ForegroundColor Cyan
$sec = Read-Host "Paste your Resend API key (starts with re_), or press Enter to skip" -AsSecureString
$key = [Runtime.InteropServices.Marshal]::PtrToStringAuto([Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec))
if ($key) {
  Set-Var "RESEND_API_KEY" $key
  Set-Var "ADMIN_EMAIL_2FA" "true"
  Write-Host "Emailed admin code is ON."
} else { Write-Host "Skipped: admin 2FA stays off until you add the key." }
Write-Host "`nDone. Tell Claude 'script finished' and the site will be redeployed." -ForegroundColor Green
