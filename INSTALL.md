# Put Lull on your iPhone

You need a Mac with Xcode 16 or newer, your iPhone and a cable (Wi-Fi works after the first time).

1. On the iPhone: Settings > Privacy & Security > Developer Mode, turn it on and restart.
2. On the Mac: open Xcode once, then Xcode > Settings > Accounts and add your Apple ID.
3. Plug in the iPhone, unlock it and tap Trust.
4. In Terminal, from this repo:

   ```
   git checkout main && git pull
   ios/install.sh
   ```

The script installs XcodeGen if needed, builds the same pages the website shows,
makes the Xcode project, signs with your Apple ID, installs on the iPhone and
opens the app. Run the same two lines again whenever you want the newest Lull.

The first time, iOS may block the app until you go to Settings > General >
VPN & Device Management, tap your Apple ID and tap Trust.

## Good to know

- With a free Apple ID the app works for 7 days, then run `ios/install.sh` again.
  A paid developer account lasts a year.
- If the app id is taken: `ios/install.sh --id com.yourname.lull`
- If signing fails on HealthKit, the script retries without it on its own
  (heart rate and step pace stay off, everything else works). To skip it from the
  start: `ios/install.sh --no-health`
- More than one iPhone or team: `ios/install.sh --team ABCDE12345 --device <udid>`
  (`xcrun devicectl list devices` shows the udid).
- The Apple Watch app and the widgets are optional. The widgets come along with
  the app; the watch app builds from Xcode (scheme LullWatch).

## For a Claude Code session on the Mac

Clone `prtkmhn/Sleeper`, stay on `main`, and run `ios/install.sh`.
If it stops, it prints one plain line saying what to fix (Xcode account, Developer
Mode, Trust, app id); fix that and run it again.
