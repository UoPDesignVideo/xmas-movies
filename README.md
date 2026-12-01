# XmasMovies 🎄

A simple family scoreboard. Watch a Christmas film, tick who watched it, and get points. Whoever has the most points on Christmas Day wins the **Golden Remote** and picks the Boxing Day film.

## How it works

Tap **How it works** at the top of the Home or Scores screen to see the rules:

- 🎬 **10 points** for every film you watch (shorts are 3).
- 🎩 **+5 bonus** for old-time classics made before 1970.
- 👪 **Double points** when all four of you watch together. A classic watched by all four is worth 30 points each.
- 👫 **1½ × points** when two or three of you watch together (15 for a film, 23 for a classic, 5 for a short).
- ⭐ **Reviews:** after a film, each person gives it 1–5 stars and can add a comment. Posters show the family's average, and there's a "Family's top rated" row.
- 🏆 **Prizes:** on Christmas Day, **1st place** wins a £20 gift card and the Golden Remote, and picks the Boxing Day film. **2nd place** wins a £10 gift card. People on the same points share a place.
- 📺 **Where to watch:** each film shows whether it's on **Netflix, Prime Video or Disney+** in the UK, and the Home screen has a row for each service. Tapping a service opens its search for that film. If a film isn't on any of them, you'll see an option to rent it on Amazon if that's available, plus a link to all the other options.

Streaming catalogues change. The list was checked on 30 Nov 2026. Ask Claude to refresh it if it drifts.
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
3. On the **Rules** tab, paste in the contents of `firestore.rules` (re-paste it if you set Firebase up before reviews were added) and click **Publish**.
4. Go to **Project settings**, then **Your apps**, then the **Web `</>`** button. Copy the values into `js/config.js` and upload that file to GitHub again.
5. The app now asks for a **family code** the first time it's opened. Everyone types the same code.

## Add it to your home screen

- **iPhone:** in Safari, tap **Share**, then **Add to Home Screen**.
- **Android:** in Chrome, tap **⋮**, then **Install app**.
