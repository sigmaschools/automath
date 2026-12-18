# Claude Instructions for Automath Project

The rules every agent follows here are in AGENTS.md and in the first-party rules it points to. Both are loaded below; this file adds the detail of this app.

@AGENTS.md

@.compass-kit/RULES.md

## ⚠️ IMPORTANT: Read This First

Before making **any changes** to this project, you MUST read these two documents:

1. **[PROJECT_CONTEXT.md](./PROJECT_CONTEXT.md)** - Technical documentation
   - Architecture decisions and reasoning
   - Technology stack
   - Implementation details
   - Current state and future considerations

2. **[DESIGN_RATIONALE.md](./DESIGN_RATIONALE.md)** - Design philosophy and decisions
   - Core educational principles
   - Research foundation (Math Academy principles)
   - Design decisions log with alternatives considered
   - Lessons learned and open questions

3. **How it looks**: the Compass design guidelines, `compass/docs/design/README.md` in the Compass repository (sigmaschools/compass-lab). `ui/` is a copy of Compass's `compass/design/`; update it by copying, and use `--c-*` tokens for any colour (Decision 36).

## Why This Matters

Automath is built on specific learning science principles and design constraints. Every feature, every UI choice, and every piece of code has intentional reasoning behind it. Making changes without understanding this context risks:

- Breaking the low-anxiety environment for K-5 students
- Adding cognitive load instead of reducing it
- Violating research-backed learning principles
- Introducing unnecessary complexity

## Quick Start

```bash
# 1. Read the documentation first
cat PROJECT_CONTEXT.md
cat DESIGN_RATIONALE.md

# 2. Test the current app locally
open automath.html

# 3. Make changes to automath.html

# 4. Copy to index.html (the page Vercel serves)
cp automath.html index.html

# 5. Run the tests
node --test

# 6. Commit on a branch and open a pull request to main
git add automath.html index.html
git commit -m "Description of changes"
git push -u origin <branch>
```

Vercel (project `automath`, Sigma School team) deploys `main` to https://sigma-automath.vercel.app/ in about a minute, including inside Compass (no Compass rebuild needed), and each pull request gets a preview link (Vercel sign-in needed). GitHub Pages is retired: its old address only redirects (Decision 27). Record each design change as a numbered Decision in DESIGN_RATIONALE.md in the same pull request.

## Design Principles Checklist

Before implementing any change, ask:

- ✅ Does this **reduce** cognitive load (or increase it)?
- ✅ Does this **reduce** anxiety (or create it)?
- ✅ Does this support **automaticity development**?
- ✅ Is this necessary for a **5-minute warmup tool**?
- ✅ Does this align with **learning science** research?
- ✅ Can a **kindergartener use it independently**?
- ✅ Does this maintain the **single-file architecture**?

**When in doubt, default to simplicity.** The best feature is often the one you don't add.

## Project Overview

**Automath** is a minimal, browser-based math practice app for K-5 students to develop automaticity in basic arithmetic through adaptive, low-pressure daily warmups.

**Key characteristics:**
- Single HTML file (zero dependencies)
- Adaptive progressive difficulty (4 levels)
- 10 problems per operation (Decision 21)
- Answers typed, tapped on the number pad, or said out loud and sent with Enter (Decisions 23, 24 and 31)
- No timers during practice (reduces anxiety)
- Clean, minimal UI (black text on white)
- ~2-4 minute sessions per operation

**Target: 5 minutes total daily practice across all operations**

## Current File Structure

```
/home/user/automath/
├── automath.html              # Main application (edit this)
├── index.html                 # The page Vercel serves (copy of automath.html)
├── CLAUDE.md                  # This file - start here every session
├── README.md                  # GitHub repository readme
├── PROJECT_CONTEXT.md         # Technical documentation - READ THIS
├── DESIGN_RATIONALE.md        # Design philosophy and the numbered Decisions - READ THIS
├── tests/                     # node --test suites and the learner simulators
└── .github/workflows/test.yml # runs the tests on every PR
```

## Common Tasks

### Testing Changes
```bash
# Just open in browser
open automath.html
```

### Deploying (Vercel)
```bash
# Copy, test, commit on a branch, open a PR; merging to main publishes
cp automath.html index.html
node --test
# After the merge, about a minute later, check: https://sigma-automath.vercel.app/
```

### Modifying Difficulty Levels
Edit the `problemsAt()` function in automath.html (each level lists every problem it can give)

### Changing Session Length
Edit `SESSION` (practice day) or `CHECKIN` at the top of the `automath-facts` script block; `totalProblems` in the page code follows `SESSION`. Run `node --test` and `node tests/simulate-days.js` and compare (Decision 21)

### Adjusting Progression Speed
Edit the streak requirement (`needed`) in `recordAnswer()` in the `automath-core` script block, then run `node --test` and `node tests/simulate.js`

### Changing Fact Mastery, Review or Graduation
The constants at the top of the `automath-facts` script block (intervals, the graduation share, the session mix). Run `node --test` and `node tests/simulate-days.js` and compare. Changing any level's problems changes the fact table: bump `FORMAT` (Decision 19)

## Never Write a Password or Credential Into Any File

No password, API key, token, private key or database URL with a password goes into any file: code, docs, comments, tests or logs. Docs name accounts by username and role only; credentials live in the team's password manager or the hosting platform's settings. CI runs `.compass-kit/check-no-credentials.sh` (the kit's copy) on every pull request and fails on anything that looks like a credential (run it yourself before pushing); a deliberate fake in a test ends its line with `credential-check: allow`. A credential that reaches the repository must be changed, not just deleted, because git history and clones keep it.

## Key Implementation Details

**Adaptive Difficulty:**
- 4 levels (1-4), start at Level 1
- Advance: 2 fluent correct answers in a row, fluent = within 3 s (3 to re-enter a level slipped out of this exercise)
- Regress: Immediately on wrong answer
- Session: 10 problems per operation (Decision 21); with a fact record from Compass the problems are chosen from it instead of the staircase (Decision 19)

**Difficulty Ranges:**
- Level 1: Facts within 5 (addition/subtraction), 0-2× tables (mult/div)
- Level 2: Facts within 10, 0-5× tables
- Level 3: Facts within 20, 0-10× tables
- Level 4: Addition/subtraction facts crossing ten (8 + 7, 13 − 6), 0-12× tables

**UX Flow:**
1. Compass opens the page with the operations for today; the first starts at once
2. 10 problems per operation with adaptive difficulty (vertical layout, on a card colored by operation)
3. View results: summary stats + review table with all problems/answers; Compass moves on

**Problem Format:**
```
   47
+  28
────
[box]  ← In-box feedback (✓/✗) with colored border/background
Problem 5 of 10
```

**In Compass:** `?compass_parts=` runs a list of operations (grouped or mixed by local day), reports each as `kind: "part"`, and keeps the per-fact record in Compass through the `state` report and `compass_state` (Decisions 12 to 22).

## Research Foundation

Based on **The Math Academy Way** principles:
- Mastery learning (demonstrate proficiency before advancing)
- Developing automaticity (instant recall, not calculation)
- Minimizing cognitive load (one problem at a time, minimal UI)
- Adaptive pacing (slower for struggling, faster for excelling)
- Zone of proximal development (appropriate challenge level)

## Future Enhancements (Not Yet Implemented)

**High Priority:**
1. Visual progress indicator (subtle dots showing 10 problems)

**Medium Priority:**
2. Accessibility (ARIA labels, screen reader support)
3. Optional sound feedback (off by default)

**See DESIGN_RATIONALE.md for full list and open questions**

## Remember

This is a **warmup tool**, not a teaching tool:
- No explanations during practice
- No worked examples or hints
- Focus on retrieval, not instruction
- Assumes students learned operations elsewhere

The goal is **automaticity through low-pressure, adaptive practice**.

---

**Human collaborator: When starting a new session, please ask Claude to read this file first.**

Example: "Read CLAUDE.md, then [your task]"
