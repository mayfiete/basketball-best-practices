# Basketball best practices

A simple site for our youth basketball team. The home page has the game rules in short and links to five pages: Dribbling, Shooting, Passing, Defense and Cardio. A Videos page has every example video in one place. A Workout page walks one player with a ball and a hoop through 30 minutes of drills, one at a time. Dribbling has the six numbered moves, the Build Your Bag recording with the sequences on screen, drills, and an advanced section players unlock. There's also a private coach page for uploading example videos, and a homework form that stays off until you set it up. No database, nothing to install.

## Try it on your own computer

You need [Node](https://nodejs.org) 22 or newer, and nothing else. 24 is the one this site is built for. In PowerShell, from the folder this repo is in:

    git pull
    node dev.mjs

Then open `http://localhost:3000`. It's the whole site, recording included, with no settings.

The coach page works there too, at `http://localhost:3000/coach`. The window prints a practice password and three made-up player codes. Clips you add go to a made-up bucket in your computer's memory. They show on your copy of the site, and they're gone when you press Ctrl+C. Nothing leaves your computer, and only your computer can open it.

To run the checks: `node build.mjs`, then `node --test`.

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
| The homework form's words, weeks and choices | `content/homework.json` |
| The advanced section: what unlocks it, its levels, drills and sources | `content/advanced.json` |
| The other words on the pages | `src/home.html`, `src/dribbling.html`, `src/skill.html`, `src/videos.html` |
| The look: colors, type and spacing | `src/tokens.css`, as below |

`timings` holds the second each set starts, so the page can follow the recording. Without it the recording still plays, but the page doesn't follow along.

## The look, and how to reuse it

Open `/style` on the site to see every color, size and piece, with a section to copy.

- **`src/tokens.css`** holds the colors, type sizes, spacing and corners. Change a value there and every page follows.
- **`src/style.css`** holds the pieces built from them: bands, rows, buttons, numbers, video spots and the board.
- **A new section:** copy the one at the end of `/style` into one of the pages in `src/`.
- **A new page:** add a file to `src/pages/`, with its title on the first line like `<!-- Parents -->`, then its sections. `parents.html` becomes `/parents`, with the same bar, footer and look.

Three things keep it ours. Orange is only for the ball and for buttons that start something. Each pair of moves keeps its color: 1 and 2 blue, 3 and 4 wood, 5 and 6 ink. Text always has a contrast of 4.5 or more, and no color carries meaning alone.

## Example videos

Every skill has its own spot, and the library at `/videos` lists them all by itself. There are two ways to fill it, and an uploaded clip wins over a pasted link.

**Upload a clip.** Open `/coach`, sign in, pick the skill and choose a clip from your phone. It goes straight to your private bucket and shows on the site, with no code change. Replace or remove it there too. It stays until you do.

- It takes an `.mp4` or `.mov` with H.264 video, which plays on iPhone, Android and computers. The page looks inside each clip first. If it's HEVC, the iPhone's High Efficiency format, the page doesn't upload it, and says how to pick it again as Most Compatible.
- 30 seconds or less is easiest to follow, but longer is fine, up to 400 MB.
- The place, phone and date saved in a clip are blanked before it leaves your phone.
- The bucket stays private. The site gives each viewer a link that lasts an hour. Anyone with the site's address can still watch, so no other players on camera without the league's approval.

**Paste a link.** Put a YouTube link, or an https link to an `.mp4` or `.webm`, in `content/videos.json` and push to `main`:

    "move-3": "https://youtu.be/XXXXXXXXXXX",

Don't put video files in this repo. A file stays in its history after you delete it.

## The advanced section

It starts locked. A player ticks the basics in `gate`, then each level opens when the `ready` checks of the level before it are ticked. Playing the recording to the end ticks the workout by itself. Ticks are saved only on the player's own device. "Coach: open every level" opens everything on that device, and "Start over" clears it. It's there to motivate, not to keep anyone out.

Each drill credits where Stephen Curry has shown or described it, or says that it's our own step. Keep that up when you add one.

The site is public once it's deployed, even if this repo is private. Keep players' names, photos, rosters, practice places and schedules off it.

## Put it on Railway

There are no build settings or variables to fill in. Railway reads `package.json`.

1. In Railway, create a **New project**, choose **GitHub Repo**, and pick `mayfiete/basketball-best-practices`. If it isn't listed, which is likely when the repo is private, choose **Configure GitHub App** and give Railway access to this repo.
2. When it has deployed, open the service's **Settings**, then **Networking**, and choose **Generate Domain**.

That's the whole site. Every push to `main` deploys again. Uploading example videos comes later, below.

## Turn on the coach page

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

## Who practiced what

The table at the top of `/coach` shows which drills each player has practiced and which videos they've watched. Pick a player to see every drill, or the whole team. Mark drills yourself after practice, for one player or everyone, and undo a mark if you slip.

It fills in by itself when a player types their code on the Workout or Videos page. The Videos page also puts a check under each video that player has watched. A drill counts when its clock runs out, not when it's skipped. A video counts once it's been open for 15 seconds, on any page. With no signal, it waits on the phone and goes later.

It needs the coach page and `PLAYER_CODES`, below. That turns on the homework form too. Players are only codes here as well. Records are deleted after 150 days, and you can delete one player's any time.

## Drills for the week

Each player gets six drills a week, one from each skill, on the Workout page once their code is in. They're picked at random from the player's level, they stay the same from Monday to Sunday, and a player goes through every drill at their level before one repeats.

Set levels in the table on `/coach`. Everyone starts at level 1. After 3 full weeks at a level, with all six drills practiced, the table says they're ready and gives you a button to move them up. Nobody moves up until you press it. Changing a level changes that player's drills right away, and the count of full weeks starts over from that week.

`levels` on each drill in `content/workout.json` says which levels can get it. `weeksToMoveUp` is the 3. Editing a level's drills can change the current week's picks, so do it on a Sunday night. Drills with `"extra": true` only come up in the weekly lists, not in the four 30-minute workouts.

The menu at the top has the same five links on every page: Home, Workout, Skills, Videos and Rules. It's `MENU` in `build.mjs`. Keep it at five so it fits on one line on a phone.

## The homework form

It's hidden, and stays hidden until you add `PLAYER_CODES`. The coach page works without it. Players type a code, pick the week, tick what they did and tick that they did it. Players with a parent's permission can add a video of 30 seconds or less. You see it all at `/coach`, behind a password.

What keeps it private:

- A player is only a code. There's no name field and no free text. Keep the list of who has which code on paper or somewhere private, never in this repo.
- Videos go straight from the phone to a private bucket, by a link that works for 20 minutes, for one file, of one video type, at the size the phone declared. The cap is 200 MB, which fits 30 seconds of 4K. You watch through a link that works for 10 minutes.
- The page checks the 30 seconds. Someone determined could skip that check, but not the size cap.
- Videos are deleted after 30 days and entries after 150.

To turn it on, set up the coach page above, then:

1. Make the codes: `npm run codes -- 16` prints 16.
2. In the site's service, open **Variables**, add these, and deploy:

       PLAYER_CODES=the codes, with commas between them
       VIDEO_CODES=the codes whose parents said yes to video

Leave `VIDEO_CODES` out and nobody can send a video. `VIDEO_DAYS` changes how long videos are kept, up to 90. Taking a code out of `PLAYER_CODES` stops that player's entries.

The fonts are Big Shoulders Display and Barlow, under the SIL Open Font License, in `src/fonts/`.
