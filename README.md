# Basketball best practices

A simple, phone-first website for a youth basketball team. Players learn the moves, follow a workout and watch example videos. The coach can add videos and see who's putting in the work.

It runs on [Node](https://nodejs.org) alone: no packages to install, no framework and no database.

**Contents**

- [What's on the site](#whats-on-the-site)
- [Quick start](#quick-start)
- [Architecture](#architecture)
- [What's in each folder](#whats-in-each-folder)
- [Change what's on the page](#change-whats-on-the-page)
- [The look, and how to reuse it](#the-look-and-how-to-reuse-it)
- [On a phone](#on-a-phone)
- [Using the features](#using-the-features): videos and favorites, advanced section, leaderboard, practice table, weekly drills, homework
- [Put it on Railway](#put-it-on-railway)
- [Settings](#settings)
- [Tests](#tests)
- [Fix common problems](#fix-common-problems)
- [Rules for this repo](#rules-for-this-repo)

## What's on the site

| Page | What it does | Needs setup? |
| --- | --- | --- |
| `/` | The game rules in short, the team rules, and links to each skill | No |
| `/dribbling` | The six numbered moves, the Build Your Bag recording with the sequences on screen, drills, and an advanced section players unlock | No |
| `/shooting`, `/passing`, `/defense`, `/cardio` | Cues, rules and drills for each skill | No |
| `/workout` | Walks one player with a ball and a hoop through 30 minutes of drills, one at a time | No |
| `/videos` | Every example video in one place, with a star to save favorites | No |
| `/inspiration` | Short videos of great players working hard, led by Kobe Bryant and Steph Curry | No |
| `/style` | Every color, size and piece of the design, ready to copy | No |
| `/coach` | Private: a leaderboard of who's practicing, example videos, and practice to see and mark | Storage and a password |
| Homework form, on `/dribbling` | Players send in what they did | The coach page, plus player codes |
| Weekly drills and watched checks, on `/workout` and `/videos` | Follow one player by code | The coach page, plus player codes |

The public pages also open with no signal after one visit, and the site can go on a phone's home screen. See [On a phone](#on-a-phone).

## Quick start

You need Node 22 or newer, and nothing else. 24 is the one this site is built for.

**Run it.** From the folder this repo is in:

    node dev.mjs

Then open `http://localhost:3000`. It's the whole site, recording included, with no settings.

**Build and test it:**

    npm test

If PowerShell blocks `npm`, run `node build.mjs`, then `node --test`. It's the same thing.

The coach page works locally too, at `http://localhost:3000/coach`. The window prints a practice password and three made-up player codes. Clips and records go to a made-up bucket in your computer's memory, and they're gone when you press Ctrl+C. Only your computer can open this copy. The one thing that reaches the internet is a pasted video link, when you play it.

`node dev.mjs` builds once, when it starts. After an edit, stop it and run it again.

| Command | What it does |
| --- | --- |
| `node dev.mjs` | Builds, then runs everything locally with a made-up bucket |
| `npm test` | Builds, then runs every test |
| `npm run build` | Turns `content/` and `src/` into `dist/` |
| `npm start` | Serves `dist/` with the real settings. This is what runs live. |
| `npm run codes -- 16` | Prints 16 random player codes |

## Architecture

For pictures, see the diagrams in [architecture/](architecture/README.md): the system, the data model and the data life cycle.

There are two halves. A **build** turns content files into finished pages. A **small server** hands out those pages and answers a short list of API calls. Anything that has to be remembered goes in one private storage bucket.

```mermaid
flowchart LR
  subgraph build["Build: build.mjs"]
    content["content/*.json<br/>words, drills, rules"] --> b["Check, then fill<br/>in the pages"]
    src["src/<br/>HTML, CSS, browser scripts"] --> b
    media["media/<br/>recording, drill sheet"] --> b
    b --> dist["dist/<br/>finished pages"]
  end
  subgraph node["One Node process: server.mjs"]
    files["Pages and files"]
    api["/api/ routes<br/>homework.mjs"]
  end
  dist --> files
  files --> phone["Player's or coach's browser"]
  phone <--> api
  api <-->|"signed requests, s3.mjs"| bucket[("Private S3 bucket")]
  phone <-->|"videos only, by short-lived links"| bucket
```

### Why it's built this way

- **Nothing to install.** The server, the tests and the storage signing all use what Node already has, so there are no packages to update.
- **Content is apart from code.** Most changes are a one-file edit in `content/`.
- **Mistakes stop the build.** A missing video line, an impossible dribble sequence or a workout that isn't 30:00 fails with a clear message.
- **No database.** The few records there are fit in file names in the bucket.
- **Pages don't jump while they load.** A short script in the head sets `js`, and `coded` when a player's code is saved, before anything is drawn. Parts that wait on the server hold their place.
- **Extras are off until they're set up.** With no settings at all, the public pages still work.
- **Videos skip the server.** They go straight between the phone and the bucket.

### The build

`build.mjs` reads everything in `content/`, checks it, fills the `{{placeholders}}` in the `src/` templates and writes `dist/`. `dist/` is made fresh each time and isn't in git, so never edit it.

Styles and scripts are placed inside each page, which means fewer trips on a weak signal. The coach page is the exception: its script is a separate file, `coach.js`, so its security policy can refuse inline scripts.

| Page | Browser scripts from `src/` |
| --- | --- |
| Home | `install` |
| Dribbling | `player`, `track`, `favorites`, `video`, `unlock`, `homework` |
| Shooting, Passing, Defense, Cardio | `track`, `favorites`, `video` |
| Workout | `track`, `favorites`, `video`, `code`, `workout` |
| Videos | `track`, `favorites`, `video`, `code`, `library` |
| Inspiration | `video` |
| Coach | `clip`, `board`, `coach` |

The build also writes `site.webmanifest`, which lets a phone install the site, and `sw.js`, the service worker that keeps a copy of the pages on the phone. The copy's name comes from what's in the pages, so a changed page means a new copy.

### The server

Each server file has one job:

| File | Job |
| --- | --- |
| `server.mjs` | Serves `dist/`, with gzip, caching, and byte ranges so phones can skip around in the recording. Sends `/api/` calls on. Starts the clean-up. |
| `homework.mjs` | The center of the API. Reads the settings, decides what's on, handles sign-in and homework, and joins the three files below. |
| `examples.mjs` | The coach's example videos, and the lock on ones players have started |
| `practice.mjs` | What each player practiced and watched |
| `assign.mjs` | Levels, and each player's six drills for the week |
| `s3.mjs` | Talks to the bucket, and signs upload forms and viewing links |

For local work and tests, `dev.mjs` starts the same server against `fake-bucket.mjs`, a stand-in bucket that lives in memory.

### The API

Everything is JSON. A route that's turned off answers 404, except the three status checks, which say that it's off.

| Route | Who | What it does |
| --- | --- | --- |
| `GET /api/examples` | Anyone | Lists the uploaded clips |
| `GET /api/examples/SKILL/CLIP` | Anyone | Sends the viewer to a one-hour link for that clip |
| `GET /api/homework` | Anyone | Says if the form is on, and its limits |
| `GET /api/practice` | Anyone | Says if practice tracking is on |
| `POST /api/homework` | Player code | Saves an entry, and can return a video upload form |
| `POST /api/practice` | Player code | Saves drills done, videos watched and clips started. With no items, it just checks the code. |
| `POST /api/watched` | Player code | Lists the videos that player has watched |
| `POST /api/assigned` | Player code | Gives that player's drills for the week |
| `POST /api/coach/sign-in`, `/sign-out` | Coach password to sign in | Starts or ends a session |
| `GET /api/coach` | Coach | Everything the coach page shows |
| `POST /api/coach/example`, `/example/done`, `/example/remove` | Coach | Starts an upload, finishes it, or removes a clip. A locked clip answers 409, unless the removal says it's for privacy. |
| `POST /api/coach/practice`, `/practice/clear` | Coach | Marks or unmarks a drill, or deletes everything for one player: practice, level, homework and videos |
| `POST /api/coach/level` | Coach | Sets a player's level |
| `POST /api/coach/video`, `/delete` | Coach | Gives a link to a homework video, or deletes a video or entry |

### What's stored, and where

The bucket is the only lasting store on the server side. For everything but videos, the file is empty and **its name is the record**.

| Kept in the bucket | File name | Kept for |
| --- | --- | --- |
| Example clips | `examples/SKILL/TIME-RANDOM.mp4` | Until the coach replaces it, removes it or takes it down |
| Clip locks | `locked/SKILL/TIME-RANDOM`. No player's code in it. | As long as the clip |
| Clips started | `started/SKILL/TIME-RANDOM/CODE-DATE` | 150 days, or until the clip goes or the player is cleared |
| Homework entries | `homework/wWEEK/CODE/TIME-RANDOM-WHAT.THEY.DID` | 150 days, or until the player is cleared |
| Homework videos | `videos/wWEEK/CODE/TIME-RANDOM.mp4` (or `mov`, `webm`, `3gp`) | 30 days, or `VIDEO_DAYS`, or until the player is cleared |
| Practice | `practice/CODE/SKILL/KIND-DATE`. The kind is `d` for done, `v` for video watched, `c` for marked by the coach. | 150 days |
| Levels | `level/CODE/LEVEL-DATE` | Until it changes or the player is cleared. Once the code is off `PLAYER_CODES`, it goes when it's over 150 days old and no practice is left. |

The weekly drills aren't stored. They're worked out from the code, the level and the week, so they're the same on every phone.

The clean-up runs when the server starts and every 6 hours after that. It needs only the storage settings, so old records still go after you take away `PLAYER_CODES` or the coach password. Before you remove the storage settings themselves, empty the bucket, because nothing cleans it after that.

These stay on the player's own device, in the browser's `localStorage`:

| Key | What it holds |
| --- | --- |
| `player-code` | The code typed on the Workout or Videos page |
| `to-send` | Practice waiting for a signal, each with its player's code |
| `favorites` | Starred videos |
| `workout` | How many workouts are finished, and the place in the current one |
| `bag-progress-1` | Ticks in the advanced section |
| `bag-code`, `bag-week` | The last code and week used on the homework form |

The browser also keeps a copy of the public pages, fonts and icons, for when there's no signal. It never keeps the coach page, anything from `/api/`, the recording or videos.

### How a video gets uploaded

```mermaid
sequenceDiagram
  participant C as Coach's phone
  participant S as Server
  participant B as Private bucket
  C->>C: Check the format, blank the location
  C->>S: Ask to upload (skill and size)
  S-->>C: Signed form for one file, good for an hour
  C->>B: Send the clip straight to the bucket
  C->>S: Say it's done
  S->>B: Check it arrived, then remove the old clip
```

A homework video works much the same way, with a form that lasts 20 minutes and no last step. The old example clip goes only after the new one arrives, so a failed upload never leaves a skill empty.

### How practice gets recorded

1. A drill's clock runs out, or a video has been open for 15 seconds.
2. The phone adds it to `to-send`, then tries to send it.
3. With no signal it waits. The phone tries again after 5 seconds, then 15, then 30, then every minute, and right away when the signal or the player comes back. "Not you?" keeps what's waiting, and it still goes to the right player.
4. The server saves one record for each drill, kind and day. Sending the same thing twice changes nothing.

### Security and privacy

- **Players are only codes.** There are no names and no free text, and codes stay out of the logs.
- **The coach's session** is a signed cookie that lasts 12 hours and that page scripts can't read. A new password signs everyone out.
- **Guessing is slowed.** After 10 wrong codes or passwords, a visitor waits 15 minutes. After 100 from everyone together, everyone waits out the rest of the 15 minutes, in case someone is faking a new address each time. Codes and the password are counted separately for that, and a coach who's already signed in isn't affected.
- **Input is checked on the server.** It takes only small JSON requests, and refuses ones a browser sends from another site.
- **The bucket stays private.** Uploads are limited to one file, type and size. Viewing links expire.
- **Other sites can't frame the pages,** and nothing loads from another site until someone plays a video.
- **The advanced section's lock isn't security.** It's only there to motivate.

### Limits to know about

- The count of wrong tries and the one-minute list of clips live in the server's memory. Run one copy of the server. With more than one, each would keep its own.
- A player's code isn't a password. Anyone who has one can see and add to that player's practice.

## What's in each folder

    content/        Words, drills, rules, workouts and video links (JSON)
    src/            Page templates, styles and browser scripts
      pages/        Extra pages. Each file becomes its own address.
      fonts/        The two fonts and their licenses
      icons/        The home screen icon, in three sizes
      sw.js         Opens the site with no signal
      tokens.css    Colors, type sizes, spacing and corners
    media/          The recording and the printable drill sheet
    architecture/   Diagrams of the system and its data
    tools/          Makes the recording (Python, only needed to change it)
    dist/           The finished site. Made by the build, not in git.

    build.mjs       Makes dist/
    server.mjs      Serves the site
    homework.mjs, examples.mjs, practice.mjs, assign.mjs, s3.mjs
                    The API and storage, described above
    dev.mjs, fake-bucket.mjs
                    Running it locally
    codes.mjs       Makes player codes
    *.test.mjs      Tests
    AGENTS.md       Rules for AI tools. CLAUDE.md points to it.

## Change what's on the page

Everything is in `content/`. Edit a file, push to `main`, and the site updates.

| To change | Edit |
| --- | --- |
| The team rules, the game rules and what to bring, on the home page | `content/rules.json` |
| A skill page: its cues, rules and drills | `content/shooting.json`, `passing.json`, `defense.json`, `cardio.json`. `where` is `home` or `practice`. A new drill also needs a line in `content/videos.json`. `steps`, `misses` and `sources` fill the how-to, the fixes and the links. |
| The cues, rules and move how-tos on the dribbling page | `content/dribbling.json` |
| Dribbling drills and the home plan | `content/practice.json` |
| The recording: its pace, words and reminders | Edit `content/drills.json`, then run `tools/make-recording.py`. It makes the mp3, the drill sheet and the `timings` in `content/recording.json`. Setup is at the top of that file. `every` is the seconds between calls, and `slot` is the seconds for a trip through the cones. Delete the old mp3 if the name changes. |
| The 30-minute workout: its drills, its four mixes and its clock | `content/workout.json`. Each mix has 12 drill names, in the same skill order twice. The build stops if one is out of place or the clock doesn't come to 30:00. |
| Example videos | `content/videos.json`, as below |
| The inspiration videos | `content/inspiration.json`. Each has a `name`, a `why`, a `length` and a YouTube `link`. `start` is optional, in seconds. They don't count toward a player's drills, and they have no star. |
| The homework form's words, weeks and choices | `content/homework.json` |
| The advanced section: what unlocks it, its levels, drills and sources | `content/advanced.json` |
| The other words on the pages | `src/home.html`, `src/dribbling.html`, `src/skill.html`, `src/videos.html`, `src/inspiration.html` |
| The look: colors, type and spacing | `src/tokens.css`, as below |

`timings` holds the second each set starts, so the page can follow the recording. Without it the recording still plays, but the page doesn't follow along.

The menu at the top has the same five links on every page: Home, Workout, Skills, Videos and Rules. It's `MENU` in `build.mjs`. Keep it at five so it fits on one line on a phone.

## The look, and how to reuse it

Open `/style` on the site to see every color, size and piece, with a section to copy.

- **`src/tokens.css`** holds the colors, type sizes, spacing and corners. Change a value there and every page follows.
- **`src/style.css`** holds the pieces built from them: bands, rows, buttons, numbers, video spots and the board.
- **A new section:** copy the one at the end of `/style` into one of the pages in `src/`.
- **A new page:** add a file to `src/pages/`, with its title on the first line like `<!-- Parents -->`, then its sections. `parents.html` becomes `/parents`, with the same bar, footer and look.

Three things keep it ours. Orange is only for the ball and for buttons that start something. Each pair of moves keeps its color: 1 and 2 blue, 3 and 4 wood, 5 and 6 ink. Text always has a contrast of 4.5 or more, and no color carries meaning alone.

The fonts are Big Shoulders Display and Barlow, under the SIL Open Font License, in `src/fonts/`.

## On a phone

**With no signal.** After one visit with a signal, every public page opens without one, and the workout runs. Finished drills wait on the phone and go to Coach later. The recording, the videos and the week's drill list still need a signal. When there is a signal, the newest page always wins. If the site takes more than 3 seconds to answer, the phone shows its own copy.

**Sound.** The voice and beeps ask an iPhone to play with the silent switch on, from iOS 17. Music playing on the same phone may stop while they're on. "Voice and beeps: off" lets it play again. The code is in `src/sound.js`.

**On the home screen.** The site can be saved on a phone like an app, with its own icon and no browser bars. The home page has a "Put this on your phone" section: a button on Android in Chrome, and the steps on an iPhone. It hides once the site is open from the home screen. An iPhone keeps the home screen app's saved data apart from Safari's, so a player types their code once more there.

To change the icon, replace the three files in `src/icons/` and keep their names and sizes. Keep the picture inside the middle 80%, because Android trims the edges.

## Using the features

### Example videos

Every skill has its own spot, and the library at `/videos` lists them all by itself. There are two ways to fill it, and an uploaded clip wins over a pasted link.

**Upload a clip.** Open `/coach`, sign in, pick the skill and choose a clip from your phone. It goes straight to your private bucket and shows on the site, with no code change. Replace or remove it there too, until a player starts watching it.

- It takes an `.mp4` or `.mov` with H.264 video, which plays on iPhone, Android and computers. The page looks inside each clip first. If it's HEVC, the iPhone's High Efficiency format, the page doesn't upload it, and says how to pick it again as Most Compatible.
- 30 seconds or less is easiest to follow, but longer is fine, up to 400 MB.
- The place, phone and date saved in a clip are blanked before it leaves your phone.
- The bucket stays private. The site gives each viewer a link that lasts an hour. Anyone with the site's address can still watch, so no other players on camera without the league's approval.

**Locked clips.** Once a player presses play on your clip, Replace and Remove go away, and the page says how many players have started it. It can still go with **Take down for privacy**, which asks you to type the skill's name. Use that when someone in the clip shouldn't be, or a parent asks.

- Only players who have put their code in can lock a clip.
- Clips from before this was added lock if a player watched them on a later day than the upload.
- Pasted links don't lock.

**Favorites.** The star beside each video, and on the video itself, saves it to "My favorites" at the top of the Videos page. Favorites stay on that phone, and need no code.

**Paste a link.** Put a YouTube link, or an https link to an `.mp4` or `.webm`, in `content/videos.json` and push to `main`:

    "move-3": "https://youtu.be/XXXXXXXXXXX",

Don't put video files in this repo. A file stays in its history after you delete it.

### The advanced section

It starts locked. A player ticks the basics in `gate`, then each level opens when the `ready` checks of the level before it are ticked. Playing the recording to the end ticks the workout by itself. Ticks are saved only on the player's own device. "Coach: open every level" opens everything on that device, and "Start over" clears it. It's there to motivate, not to keep anyone out.

Each drill credits where Stephen Curry has shown or described it, or says that it's our own step. Keep that up when you add one.

### Who's committing

The leaderboard at the top of `/coach` is only for you. Players never see it. It puts players in order of how many different days they practiced on their own, in the last 4 weeks (this one and the three before it) or all season.

- Ten drills in one day is one day, so showing up beats cramming.
- Ties go to the player active in more weeks, then the one with more days you marked.
- Watching videos doesn't count. Days you marked yourself have their own column.
- "All season" goes back 150 days at most, because older records are deleted.

It shows what each phone reported. A drill counts when its clock runs out, which doesn't prove anyone did it.

### Who practiced what

The tables under that show which drills each player has practiced and which videos they've watched. Pick a player to see every drill, or the whole team. Mark drills yourself after practice, for one player or everyone, and undo a mark if you slip.

It fills in by itself when a player types their code on the Workout or Videos page. The Videos page also puts a check under each video that player has watched. A drill counts when its clock runs out, not when it's skipped. A video counts once it's been open for 15 seconds, on any page. With no signal, it waits on the phone and goes later.

It needs the [coach page](#turn-on-the-coach-page) and [`PLAYER_CODES`](#the-homework-form). That turns on the homework form too. Players are only codes here as well. Practice records are deleted after 150 days. Pick a player and **Delete everything** removes their practice, level, homework and videos for good. Do it before you take their code out of `PLAYER_CODES`. A video still uploading at that moment can land afterward, and the clean-up deletes it with the other old videos. You can also delete homework one entry at a time.

### Drills for the week

Each player gets six drills a week, one from each skill, on the Workout page once their code is in. They're picked at random from the player's level, they stay the same from Monday to Sunday, and a player goes through every drill at their level before one repeats.

Set levels in the table on `/coach`. Everyone starts at level 1. After 3 full weeks at a level, with all six drills practiced, the table says they're ready and gives you a button to move them up. Nobody moves up until you press it. Changing a level changes that player's drills right away, and the count of full weeks starts over from that week.

`levels` on each drill in `content/workout.json` says which levels can get it. `weeksToMoveUp` is the 3. Editing a level's drills can change the current week's picks, so do it on a Sunday night. Drills with `"extra": true` only come up in the weekly lists, not in the four 30-minute workouts.

### The homework form

It's hidden, and stays hidden until you add `PLAYER_CODES`. The coach page works without it. Players type a code, pick the week, tick what they did and tick that they did it. Players with a parent's permission can add a video of 30 seconds or less. You see it all at `/coach`, behind a password.

What keeps it private:

- A player is only a code. There's no name field and no free text. Keep the list of who has which code on paper or somewhere private, never in this repo.
- Videos go straight from the phone to a private bucket, by a link that works for 20 minutes, for one file, of one video type, at the size the phone declared. The cap is 200 MB, which fits 30 seconds of 4K. You watch through a link that works for 10 minutes.
- The page checks the 30 seconds. Someone determined could skip that check, but not the size cap.
- Videos are deleted after 30 days and entries after 150.

To turn it on, [set up the coach page](#turn-on-the-coach-page), then:

1. Make the codes: `npm run codes -- 16` prints 16.
2. In the site's service, open **Variables**, add these, and deploy:

       PLAYER_CODES=the codes, with commas between them
       VIDEO_CODES=the codes whose parents said yes to video

Leave `VIDEO_CODES` out and nobody can send a video. `VIDEO_DAYS` changes how long videos are kept, up to 90. Taking a code out of `PLAYER_CODES` stops that player's entries.

## Put it on Railway

There are no build settings or variables to fill in. Railway reads `package.json`.

1. In Railway, create a **New project**, choose **GitHub Repo**, and pick `mayfiete/basketball-best-practices`. If it isn't listed, which is likely when the repo is private, choose **Configure GitHub App** and give Railway access to this repo.
2. When it has deployed, open the service's **Settings**, then **Networking**, and choose **Generate Domain**.

That's the whole site. Every push to `main` deploys again. Uploading example videos comes later, below.

**Keep a broken update from going live.** GitHub runs every test on each push to `main` (`.github/workflows/test.yml`). Railway doesn't wait for that until you tell it to: open the service's **Settings**, find the GitHub source, and turn on **Wait for CI**. If the switch isn't there, accept Railway's updated permissions on GitHub first. After that, a push whose tests fail stays off the live site.

The site is public once it's deployed, even if this repo is private. Keep players' names, photos, rosters, practice places and schedules off it.

### Turn on the coach page

It needs a private bucket and a password. Until both are there, `/coach` doesn't exist.

With Railway's own storage, in the same project:

1. Press **Create**, then **Bucket**, pick a US region, name it `Bucket`, and deploy.
2. In the bucket's **Settings**, under **Browser access (CORS)**, add the site's address, like `https://your-site.up.railway.app`, and deploy.
3. In the site's service, open **Variables**, add these, and deploy. Type the password there, never in the repo or a chat.

       S3_ENDPOINT=${{Bucket.ENDPOINT}}
       S3_REGION=${{Bucket.REGION}}
       S3_BUCKET=${{Bucket.BUCKET}}
       S3_ACCESS_KEY_ID=${{Bucket.ACCESS_KEY_ID}}
       S3_SECRET_ACCESS_KEY=${{Bucket.SECRET_ACCESS_KEY}}
       COACH_PASSWORD=14 characters or more

The log says `Coach page and example videos: on`, or lists what's missing.

With Amazon S3 instead, make a bucket with public access blocked, and use `S3_ENDPOINT=https://s3.us-east-1.amazonaws.com` and `S3_REGION=us-east-1`, with your own region in both. Its key needs only `s3:PutObject`, `s3:GetObject` and `s3:DeleteObject` on the bucket's files and `s3:ListBucket` on the bucket. Its CORS rule:

    [{ "AllowedOrigins": ["https://your-site.up.railway.app"], "AllowedMethods": ["POST"], "AllowedHeaders": ["*"] }]

Changing `COACH_PASSWORD` signs everyone out. Spaces before or after it don't count.

## Settings

These are environment variables. On Railway, they go in the service's **Variables**. None are needed for the public pages, and `node dev.mjs` fills in its own.

| Setting | Needed for | What it is |
| --- | --- | --- |
| `S3_ENDPOINT` | Coach page | The storage address |
| `S3_BUCKET` | Coach page | The bucket's name |
| `S3_ACCESS_KEY_ID` | Coach page | The storage key's ID |
| `S3_SECRET_ACCESS_KEY` | Coach page | The storage key's secret |
| `COACH_PASSWORD` | Coach page | 14 characters or more |
| `S3_REGION` | Amazon S3 | The bucket's region. `auto` if left out. |
| `S3_PATH_STYLE` | Some other storage | `yes` puts the bucket's name in the path instead of the host name |
| `PLAYER_CODES` | Homework, practice and weekly drills | The codes, with commas between them. Each has 6 to 12 letters and numbers. |
| `VIDEO_CODES` | Homework videos | The codes whose parents said yes to video |
| `VIDEO_DAYS` | Optional | Days to keep homework videos, 1 to 90. 30 if left out. |
| `PORT` | Optional | 3000 if left out |

The usual `AWS_` names for the storage settings work too, such as `AWS_ACCESS_KEY_ID`.

## Tests

`npm test` builds the site, then runs every `*.test.mjs` file with Node's own test runner. Nothing touches the live site or real storage. GitHub runs the same tests on every push to `main` and every pull request.

| File | What it checks |
| --- | --- |
| `site.test.mjs` | The content, links, menu, keyboard use and labels, page size, file serving, use with no signal, the home screen files, and no em-dashes |
| `homework.test.mjs` | The form, sign-in, refusals, clean-up, and storage signatures against Amazon's own examples |
| `examples.test.mjs` | Adding, replacing, removing and locking clips, and the check of each clip's format |
| `board.test.mjs` | The order of the leaderboard |
| `practice.test.mjs` | Saving practice, who can see it, and deleting it |
| `assign.test.mjs` | The weekly picks, full weeks and levels |

`npm run regression` opens the site in Chrome and uses it like a player and a coach would. It takes about a minute. [Its own page](regression/README.md) lists what it covers and what still needs a real phone. GitHub runs it too, next to `npm test`.

## Fix common problems

| What you see | What to do |
| --- | --- |
| `Something else is using port 3000` | Close the other program, or use another port. In PowerShell: `$env:PORT = 3001; node dev.mjs` |
| The build stops with a message | It names the problem, and usually the file. Fix that and build again. |
| `content/videos.json needs a line for "..."` | Add that drill's id there. Use `""` if there's no video yet. |
| An edit doesn't show locally | Stop `node dev.mjs` and run it again |
| `/coach` says not found on the live site | Read the service's log. It lists the settings still needed. |
| The homework form doesn't show | The log says `Homework form: off`. Check the coach page is on, `PLAYER_CODES` is set, and every code has 6 to 12 characters. |
| `localhost:3000` shows this site after you've stopped it | That's the copy your browser kept. Clear the site data for `localhost`, or ignore it. |
| A clip has no Replace or Remove | A player has started watching it, so it's locked. Use **Take down for privacy** if it has to go. |
| A clip won't upload, but the coach page works | Check that the bucket's CORS setting has the site's exact address |
| A clip is refused as High Efficiency (HEVC) | Pick it again as Most Compatible. The page shows how. |
| `Too many tries` | Wait 15 minutes. If it happens to everyone at once, someone may be guessing codes. |

## Rules for this repo

- **No player information.** No names, photos, rosters, practice places or schedules. Keep the list of who has which code somewhere private.
- **No secrets.** Passwords, keys and real codes go in Railway's variables.
- **No video files.** Use the coach page, or a link in `content/videos.json`.
- **Every push to `main` updates the live site.** Run `npm test` and `npm run regression` first.

[AGENTS.md](AGENTS.md) has the full list, including the rules for AI tools.
