# Working on this repository (all AI agents)

Before any work, open and read [.compass-kit/RULES.md](.compass-kit/RULES.md) in full. Your tool may not load it for you. It holds the rules shared by every first-party Compass repository; this file holds what is particular to this one.

Five rules from it hold whatever the task says:

- Test only as a test learner. Never sign in as a real student. Never change a real student's data unless the founder asks you for that change in a message of the founder's own, and then only on every condition in `.compass-kit/RULES.md` section 2, among them: make exactly that change, save what was there first, and keep the student's name and data out of every file, commit, issue and pull request. Never do a student's work or change what a student earned. Automath keeps no student data of its own, so such a change is made in Compass.
- No release between 15:00 and 17:00 UTC on a weekday unless the founder says "do it now". A merge that deploys by itself is a release.
- No file names a real person, a competitor or internal research. Use roles.
- No password, key or token goes into any file, log or message.
- Ask the founder first for anything hard to undo.

## What this is and who uses it

Automath is the daily math warm-up: a few minutes of basic arithmetic facts for students in kindergarten to grade 5, until the answers come without working them out. It is one page, `automath.html`, with no build step and no dependencies, and it runs inside Compass on a phone, a tablet or a computer. A pilot student uses it on school days, so what is on `main` is what a real student sees.

## How to run and test it

Open `automath.html` in a browser to play it. Run `node --test` before every pull request; `node tests/simulate.js` and `node tests/simulate-days.js` show what a change does to simulated learners. After changing `automath.html`, copy it to `index.html`, the page that is served. [CLAUDE.md](CLAUDE.md) has the detail, and it applies to every agent, whatever tool it runs in.

Before pushing, run the first-party checks with the names list from a read-only checkout of the Compass repository:

```bash
COMPASS_FORBIDDEN_TERMS_FILE=<compass checkout>/internal/forbidden-terms.txt bash .compass-kit/run-checks.sh
```

## Read before changing things

[PROJECT_CONTEXT.md](PROJECT_CONTEXT.md) for how it is built and [DESIGN_RATIONALE.md](DESIGN_RATIONALE.md) for why each part of the practice is the way it is. Every choice in the practice has a reason written there; read it before changing one.

`DESIGN_RATIONALE.md` is also this repository's one decision log (`.compass-kit/config` names it). A new decision keeps the numbering used there and says what the founder decided, what the agent inferred, and what the agent chose by default.

## How it is released

Vercel hosts it. A merge to `main` is live in about a minute, inside Compass too, so a merge is a release and waits until school hours are over (above).

## Exceptions to the common rules

None yet. An exception names the rule in `.compass-kit/RULES.md`, the reason, and who allowed it.
