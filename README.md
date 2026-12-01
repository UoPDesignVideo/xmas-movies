# XmasMovies 🎄

A simple family scoreboard. Watch a Christmas film, tick who watched it, and get points. Whoever has the most points on Christmas Day wins the **Golden Remote** and picks the Boxing Day film.

## How it works

Tap **How it works** at the top of the Home or Scores screen to see the rules:

- 🎬 **10 points** for every film you watch (shorts are 3).
- 🎩 **+5 bonus** for old-time classics made before 1970.
- 👪 **Double points** when all four of you watch together. A classic watched by all four is worth 30 points each.
- 👫 **1½ × points** when two or three of you watch together (15 for a film, 23 for a classic, 5 for a short).
- ⭐ **Ratings:** after a film, each person gives it 1–5 stars. Posters show the family's average, and there's a "Family's top rated" row.
- 🛋️ **On the sofa:** open a film, tick who's watching and tap **We're watching it now**. It shows on everyone's phone until you finish and add the points. Each person can only score a film once.
- 🏆 **Prizes:** on Christmas Day, **1st place** wins a £20 gift card and the Golden Remote, and picks the Boxing Day film. **2nd place** wins a £10 gift card. People on the same points share a place.
- 📺 **Where to watch:** each film shows whether it's on **Netflix, Prime Video or Disney+** in the UK, and the Home screen has a row for each service. Tapping a service opens its search for that film. If a film isn't on any of them, you'll see an option to rent it on Amazon if that's available, plus a link to all the other options.

Streaming catalogues change. The list was checked on 30 Nov 2026. Ask Claude to refresh it if it drifts.
- 🎟️ **Certificates and running times:** every film shows its UK certificate (U, PG, 12A, 12, 15, 18) and length, from TMDB.
- 🔎 **Filters:** Search has quick filters for Not seen yet, On Netflix/Prime/Disney+, Under 90 min, U & PG only, and Animated / Family / Classic / Comedy / Romance / Shorts.
- 🛋️ **Who's on the sofa?** On Home, tick who's watching and it picks a film none of you have seen (no grown-up films if Rosie or Meredith are watching).
- 🎉 **Christmas Day reveal:** on Christmas Day the app shows a drumroll-and-confetti winner screen once on each phone. Replay it from Scores.
- ↩️ **Undo:** after logging a film, tap Undo on the message. Whoever logged a film can also undo it from Watch history for 10 minutes. Mum and Dad can delete anything.
- ⚑ **Can't find this film:** tick it on any film and it's flagged at the top of Home.
- 🔒 **Grown-up films:** these are hidden from Rosie and Meredith. Mum and Dad have a PIN, and they can tag or untag any film.

## Put it online (GitHub Pages)

1. Create a new **public** repository on github.com, e.g. `christmas-scores`.
2. Click **uploading an existing file** and drag in everything in this folder. On a Mac, press **Cmd + Shift + .** first to show the hidden `.nojekyll` file. Click **Commit changes**.
3. Go to **Settings → Pages**. Choose **Deploy from a branch**, then **main** and **/ (root)**, and click **Save**.
4. After a minute or two it's live at `https://YOUR-USERNAME.github.io/christmas-scores/`

At this point scores are saved on the device you use. That's fine if the family shares one phone or tablet.

## Optional: everyone on their own phone

To share scores live between phones, connect a free Firebase database:

1. At <https://console.firebase.google.com>, create a project.
2. Go to **Build → Firestore Database → Create database** and choose London and production mode.
3. On the **Rules** tab, paste in the contents of `firestore.rules` (re-paste it if you set Firebase up before 1 December 2026; the app now only uses watches and reviews) and click **Publish**.
4. Go to **Project settings**, then **Your apps**, then the **Web `</>`** button. Copy the values into `js/config.js` and upload that file to GitHub again.
5. The app now asks for a **family code** the first time it's opened. Everyone types the same code.

## Add it to your home screen

- **iPhone:** in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** in Chrome, tap **⋮**, then **Install app**.
