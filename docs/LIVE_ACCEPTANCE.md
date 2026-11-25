# Live acceptance: generate a world with real Gemini through the shared engine

Only you run this. The key is read with hidden input, lives only in that PowerShell window, and is never written to disk.

## Start

```powershell
Set-Location C:\Users\user\WORLDWEAVER-WORLDGEN-UX-1122
git branch --show-current                      # integration/quality-gate-1125
Remove-Item Env:GEMINI_MODEL, Env:DIRECTOR_MODE -ErrorAction SilentlyContinue
$secure = Read-Host -Prompt 'Gemini API key (input hidden)' -AsSecureString
$bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
try { $env:GEMINI_API_KEY = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr); Remove-Variable secure, bstr }
$env:DIRECTOR_MODE = 'live'
npm run dev
```

Open **http://127.0.0.1:5173**. The server log must say `mode=LIVE`. The command bar must show "Gemini is connected".

## Try

1. **Residential interior (two-row plan with a hall).** Type: `A bright three-bedroom family home with an open kitchen, a living room, two bathrooms and a hallway`. Press Create.
2. **A different layout (single row).** Type: `A small studio apartment with one open living and sleeping area and a kitchenette`. The plan has two or three rooms, so the engine lays them out side by side with an open archway between them instead of around a hall.
3. Look at the chip under the box. `Gemini plan · shared engine` means live Gemini made the plan. `Offline plan · not AI` means it did not (the box then offers Retry).
4. Press **Walk** (or `G`), then W A S D and drag to look. `Esc` leaves.
5. **Modify**: with a world open type `Remove the rug and add two plants` (needs Gemini). Or select any object in the hierarchy and edit it in the inspector. Undo with Ctrl+Z.
6. **Save and restore**: press Save, reload the page, press Restore.

## What to report back

The chip text, whether the rooms differ between prompts 1 and 2, anything blocked (door, furniture in a doorway), the Details panel warnings, and any error text. Do not paste the key.

## Not yet true

Furniture in bathrooms, kitchens and bedrooms is a cartoon-style placeholder (Kenney, CC0). The realistic versions wait for your reference images and the asset decision in docs/engine/README.md.
