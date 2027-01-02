# Regression suite

Opens the real site in a real Chrome and uses it like a player and a coach would. Run it before a push that changes a page, a script or the server.

    npm run regression

It takes about a minute and needs Chrome, or Edge on Windows. Everything is made up and local: each test gets its own copy of the site, its own storage in memory and its own clean phone. It never touches the live site.

## What it covers

| File | What it checks |
| --- | --- |
| `pages.check.mjs` | Every page opens, fits four screen sizes, has buttons of 44px or more, holds still while it loads, opens with no signal, works with scripts off, and has a skip link. Help for putting the site on a phone. |
| `player.check.mjs` | A whole workout, pause, skip, back and resume. Player codes, the week's drills and a shared phone. Practice saved with no signal. Watched videos, favorites, the recording, unlocking levels, and homework with and without permission for video. |
| `coach.check.mjs` | Signing in and out, the leaderboard, marking drills, levels, clips from upload to lock to takedown, homework, and deleting a player. |

A script error on any page also fails the test that was using it. New pages are picked up by `pages.check.mjs` the day they're built.

`npm test` covers the rest: the server's rules, clean-up, storage and content.

## When one fails

1. Read the message. It says what it waited for, and what it saw.
2. Open the screenshot it names, in `regression/failed/`. Git ignores that folder.
3. Run just that one: `node build.mjs`, then `node --test --test-name-pattern="share a phone" "regression/*.check.mjs"`

If Chrome isn't found, put its full path in `CHROME`.

## Adding a test

When you fix a bug someone could see, add a test here that fails without the fix. Use `app(t)` for a site and `phone(t, site)` for a person. Wait with `see`, `gone`, `says` or `until`, never for a set time. `skip(95)` moves the page's clock ahead 95 seconds. A wait of 4 seconds or more in the page ends only that way.

## Check these by hand

Chrome on a computer can't tell you about these. Try them on a real iPhone and a real Android phone after a big change.

- [ ] Pages don't jump when the site's own fonts arrive, on a first visit with a weak signal
- [ ] The workout's voice and beeps play, with the iPhone's silent switch on too
- [ ] The screen stays on through a drill
- [ ] Add the site to the home screen, turn on airplane mode, and open it
- [ ] A YouTube video plays inside the page
- [ ] On `/coach`, pick a clip from the camera roll, upload it, and watch it on another phone
- [ ] The live site opens, and Railway's log says what's on
