# Proofline

Draw it rough. Get it right. [Try it](https://rushtanu14.github.io/proofline/)

Proofline is like Grammarly for math. Write a line by hand, type it in shorthand, or sketch a shape. It cleans the line up, checks it against the one before, names the slip and shows how to fix it.

![A homework sheet where Proofline circles a wrong line and explains the mistake](docs/slip.png)

## What it does

- **Write:** draw math with a pencil, finger or mouse. A small model in your browser reads it. Nothing is uploaded.
- **Type:** `sqaure root of 144 + 5`, `2x2 - 7x + 3 = 0` and `60 mph to m/s` all work. Typos are tidied and you can see what changed. Press Tab to accept an answer or the next step.
- **Sketch:** rough rectangles, circles, triangles, beams and arrows snap into a clean drawing. Add sizes and the matching formulas go on the sheet.
- **Check:** each line is compared with the one above. A wrong step gets a red ring, a reason and a one-tap repair. Mixed-up units are caught too.
- **Practice mode:** hides answers and gives one hint at a time.
- **Google Docs:** copy a whole sheet as equation pictures with text descriptions, or add a sidebar that checks the math typed in a Doc.

## How it works

1. `src/ink` turns pen strokes into an image. A handwriting model reads it into several possible lines. A ranker picks the one that makes sense as math. It never prefers a reading for being the *correct* answer, so your mistakes stay yours.
2. `src/engine` parses the line and solves it with ordinary rules: algebra, units and early calculus. Equation answers are checked by substituting them back in. No language model does any of the math.
3. The engine compares each line with the one before. If the answer changed, it tries common slips, such as a half-multiplied bracket or a lost minus sign, until one explains the difference.
4. `src/ui` draws the sheet and exports it.

## Run it

Needs Node 22 or newer.

```sh
npm install
npm run build
npm run preview
```

`npm test` checks the engine. With the preview running, `URL=http://localhost:4173/ node e2e/app.mjs` walks through the app in a browser. Set `CHROME` to your Chrome or Chromium path first.

## How well it works

- The engine has 15 test groups and the browser walk has 17 steps, including offline use and automated accessibility checks.
- Handwriting: on 161 difficult samples from Google's MathWriting set, the model alone got 52% exactly right. The ranker raised that to 59%, or 58% with the faster settings the app uses. The right line was in the top three 73% of the time, which is why the app shows "Did you mean". The ranker was tuned on these same samples, so expect a little less on new ones.
- The Docs script is tested against a stand-in document, not yet a live Google Doc. The app has not been tested on a physical iPad.

It does not handle limits, inequalities such as `x^2 > 4`, or integration by parts.

## Credits

Built for Ryze Hacks 2026 with Claude Code, an AI coding assistant. See [THIRD_PARTY.md](THIRD_PARTY.md) for the model, font and libraries. Code is under the [MIT License](LICENSE).
