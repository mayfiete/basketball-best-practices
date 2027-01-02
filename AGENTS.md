# Rules for AI tools: Basketball best practices

A simple public site for a youth basketball team. Read `README.md` for how each part works.

Before changing anything, read the general rules in `../app-best-practices/PRACTICES.md`. If that folder isn't there, say so, then carry on with this file. If the two disagree, this file wins.

## Never

- Put players' names, photos, rosters, practice places or schedules in this repo or on the site. A player is only a code, and the list of who has which code stays out of the repo.
- Put passwords, keys or real player codes in this repo. They go in Railway's variables.
- Push to `main` without being asked. Every push updates the live site.
- Add video files to the repo. Use the coach page, or a link in `content/videos.json`.

## Commands

- Run it locally: `node dev.mjs`, then open `http://localhost:3000`
- Build and test: `npm test`. Run this before calling work done.
- Use the site in a real Chrome: `npm run regression`. Run this too when a page, a script or the server changed. See `regression/README.md`.

## Rules for this app

- It needs Node 22 or newer (24 is the one it is built for) and no packages. Keep it that way.
- Words, drills and rules go in `content/`. Colors, type and spacing go in `src/tokens.css`. The README has a table of what to edit.
- A new drill also needs a line in `content/videos.json`.
- Orange is only for the ball and for buttons that start something. Each pair of moves keeps its color.
- No em-dashes on any page. A test checks this.
- Each advanced drill credits its source, or says it's our own step.
- The coach page and the homework form stay off until their settings are there.
