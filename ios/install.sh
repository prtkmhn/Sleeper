#!/usr/bin/env bash
# Build Lull and put it on a plugged-in iPhone. Run on a Mac with Xcode.
#
#   ios/install.sh                 # finds your team and your iPhone
#   ios/install.sh --team ABCDE12345 --device <udid>
#   ios/install.sh --id com.yourname.lull   # if com.prtkmhn.lull is taken
#   ios/install.sh --no-health     # skip HealthKit (some free accounts can't sign it)
#   ios/install.sh --check         # build for iPhone without signing (what CI runs)
#
# Needs: Xcode 16+ signed in to your Apple ID (Xcode > Settings > Accounts),
# Node 20+, and the iPhone unlocked, trusted and in Developer Mode.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
root="$(cd "$here/.." && pwd)"

team="${LULL_TEAM:-}"
device="${LULL_DEVICE:-}"
bundle="${LULL_BUNDLE_ID:-}"
health=1
check=0

while [ $# -gt 0 ]; do
  case "$1" in
    --team) team="$2"; shift 2 ;;
    --device) device="$2"; shift 2 ;;
    --id) bundle="$2"; shift 2 ;;
    --no-health) health=0; shift ;;
    --check) check=1; shift ;;
    -h|--help) sed -n 2,12p "$0"; exit 0 ;;
    *) echo "Unknown option: $1 (try --help)"; exit 2 ;;
  esac
done

say() { printf '\n\033[1m%s\033[0m\n' "$*"; }
die() { printf '\n\033[31m%s\033[0m\n' "$*" >&2; exit 1; }

[ "$(uname)" = "Darwin" ] || die "This needs a Mac with Xcode."
command -v xcodebuild >/dev/null || die "Xcode isn't installed. Get it from the App Store, open it once, then run this again."
command -v node >/dev/null || die "Node isn't installed. Run: brew install node"

if ! command -v xcodegen >/dev/null; then
  command -v brew >/dev/null || die "XcodeGen is missing and Homebrew isn't installed. Install Homebrew from https://brew.sh, then run this again."
  say "Installing XcodeGen"
  brew install xcodegen
fi

say "Building the pages the app shows"
( cd "$root/web" && { [ node_modules/.package-lock.json -nt package-lock.json ] || npm ci; } && npm run build:garden && npm run build:app )
test -s "$here/Lull/GardenWeb/build/garden.js" || die "The garden page didn't build."
test -s "$here/Lull/GardenWeb/app/index.html" || die "The app page didn't build."

say "Generating the Xcode project"
( cd "$here" && xcodegen generate --quiet )

extra=()
[ -n "$bundle" ] && extra+=("LULL_ID=$bundle")
[ "$health" = 0 ] && extra+=("CODE_SIGN_ENTITLEMENTS=Lull/Lull-NoHealth.entitlements")

if [ "$check" = 1 ]; then
  say "Building for iPhone without signing"
  set -o pipefail
  xcodebuild -project "$here/Lull.xcodeproj" -scheme Lull -configuration Release \
    -destination 'generic/platform=iOS' -derivedDataPath "$here/dd-device" \
    CODE_SIGNING_ALLOWED=NO ${extra[@]+"${extra[@]}"} build > "$here/dd-device.log" 2>&1 \
    || { grep -E "error:" "$here/dd-device.log" | sort -u | head -80; tail -n 25 "$here/dd-device.log"; die "iPhone build failed."; }
  app="$here/dd-device/Build/Products/Release-iphoneos/Lull.app"
  test -s "$app/GardenWeb/build/garden.js" || die "Built, but the garden page is missing from the app."
  # The same page as the website, its recorded music and its instruments all travel inside the app.
  for f in GardenWeb/app/index.html GardenWeb/app/beds/beds.json samples/bank.json; do
    test -s "$app/$f" || die "Built, but $f is missing from the app."
  done
  want="$(ls "$root/web/public/beds"/*.m4a | wc -l)" have="$(ls "$app/GardenWeb/app/beds"/*.m4a | wc -l)"
  [ "$want" -eq "$have" ] || die "Built, but the app has $have of $want music files."
  say "OK: $app"
  exit 0
fi

# Your team: from --team, or the first one Xcode knows (a paid team wins over a free one).
if [ -z "$team" ]; then
  team="$(defaults export com.apple.dt.Xcode - 2>/dev/null | /usr/bin/python3 -c '
import plistlib, sys
try:
    d = plistlib.loads(sys.stdin.buffer.read())
except Exception:
    sys.exit(0)
teams = []
for v in (d.get("IDEProvisioningTeams") or {}).values():
    teams += v
for v in (d.get("IDEProvisioningTeamByIdentifier") or {}).values():
    teams += v if isinstance(v, list) else [v]
teams = [t for t in teams if isinstance(t, dict) and t.get("teamID")]
teams.sort(key=lambda t: bool(t.get("isFreeProvisioningTeam")))
print(teams[0]["teamID"] if teams else "")
' || true)"
fi
[ -n "$team" ] || die "I couldn't find your Apple team. Open Xcode > Settings > Accounts, add your Apple ID, then run this again (or pass --team YOURTEAMID)."

# Your iPhone: from --device, or the first one plugged in or on Wi-Fi.
if [ -z "$device" ]; then
  tmp="$(mktemp)"
  xcrun devicectl list devices --json-output "$tmp" >/dev/null 2>&1 || true
  device="$(/usr/bin/python3 -c '
import json, sys
try:
    d = json.load(open(sys.argv[1]))
except Exception:
    sys.exit(0)
for x in d.get("result", {}).get("devices", []):
    hw = x.get("hardwareProperties", {})
    if hw.get("platform") == "iOS" and hw.get("reality") == "physical" and hw.get("udid"):
        print(hw["udid"]); break
' "$tmp")"
  rm -f "$tmp"
fi
[ -n "$device" ] || die "No iPhone found. Plug it in, unlock it, tap Trust, and turn on Settings > Privacy & Security > Developer Mode."

build() {
  xcodebuild -project "$here/Lull.xcodeproj" -scheme Lull -configuration Release \
    -destination "id=$device" -derivedDataPath "$here/dd-device" \
    -allowProvisioningUpdates DEVELOPMENT_TEAM="$team" ${extra[@]+"${extra[@]}"} build
}

say "Building and signing for your iPhone (team $team)"
log="$(mktemp)"
if ! build 2>&1 | tee "$log" | grep -E "error:|BUILD (SUCCEEDED|FAILED)"; then :; fi
if ! grep -q "BUILD SUCCEEDED" "$log"; then
  if [ "$health" = 1 ] && grep -qiE "healthkit|entitlement" "$log"; then
    say "Your account can't sign HealthKit, so building without it (heart rate and steps stay off)"
    extra+=("CODE_SIGN_ENTITLEMENTS=Lull/Lull-NoHealth.entitlements")
    build 2>&1 | tee "$log" | grep -E "error:|BUILD (SUCCEEDED|FAILED)" || true
  fi
  if grep -qiE "bundle identifier .* (is not available|cannot be registered)|failed to register bundle identifier" "$log"; then
    die "The app id is taken. Run again with: ios/install.sh --id com.<yourname>.lull"
  fi
  grep -q "BUILD SUCCEEDED" "$log" || die "Build failed. The full log is in $log"
fi

app="$here/dd-device/Build/Products/Release-iphoneos/Lull.app"
say "Installing on your iPhone"
xcrun devicectl device install app --device "$device" "$app"

id="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$app/Info.plist")"
if ! xcrun devicectl device process launch --device "$device" "$id" >/dev/null 2>&1; then
  say "Installed. Before the first open, on the iPhone go to Settings > General > VPN & Device Management, tap your Apple ID and tap Trust."
else
  say "Installed and opened Lull on your iPhone."
fi
echo "With a free Apple ID the app runs for 7 days; run this script again to renew it."
