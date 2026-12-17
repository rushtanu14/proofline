# Devpost text for Proofline

Title: Proofline

Tagline: Grammarly for math. Draw or type rough working, and it finds the line that went wrong.

Track: AI in Education. Also opt in to Best Design and Accessible Education if the form allows more than one.

Ryze Submission ID: RYZE-______ (fill in)

Links: https://rushtanu14.github.io/proofline/ and https://github.com/rushtanu14/proofline. Video: fill in after the YouTube upload.

Gallery, in order: public/thumbnail.png, docs/slip.png, docs/write.png, docs/beam.png, docs/practice.png, docs/docs.png

---

## Inspiration

You can understand a problem and still lose the marks because one line went wrong. An answer key says the final answer is wrong. A solver app gives you its own solution. Neither one tells you which of your lines broke, or why.

## What it does

Proofline reads your working line by line. Draw it with a pencil, finger or mouse, or type it in shorthand. It turns the line into clean math and checks it against the one above.

Open the first example and look at line two. Someone expanded 3(x - 4) and wrote 3x - 4. Proofline rings the line in red, says that the 3 multiplies everything in the bracket, and offers to repair only that line.

- Typing "sqaure root of 144 + 5" works. It shows what it tidied, and Tab fills in the answer.
- For an equation, Tab fills in the next step, and the side panel explains the reason.
- Practice mode hides answers and gives one hint at a time. Steps can be read aloud.
- For engineering, a rough rectangle becomes a clean drawing. Add sizes and a bending moment, and it works out the stress in MPa with the units attached. If you add a length to an area, it stops you.
- A sheet can be copied into Google Docs as equation pictures with text descriptions. There is also a sidebar script for checking math typed in a Doc.

## How I built it

The AI has one job: reading handwriting. A 31 MB model runs inside the browser with ONNX Runtime, so there is no account and no API key, and your writing is never uploaded. After the first load it works offline.

Everything after that is ordinary code. A rule-based engine in JavaScript parses each line, solves it and writes the steps. It checks equation answers by putting them back into the equation. To explain a mistake, it tries common slips on the line before until one produces exactly what you wrote.

## Challenges I ran into

Handwriting was the hard part. On 161 difficult samples from Google's MathWriting set, the model alone read 52% exactly right. I added a ranking step that asks which reading makes sense as math, and that raised it to 59%, or 58% at the faster setting the app uses. The right line was in the top three 73% of the time, so the app shows "Did you mean" choices. I tuned the ranking on the same samples, so new writing may do a little worse.

The ranking had a trap. If it preferred readings that were mathematically correct, it would silently fix the student's mistakes before anyone saw them. So it never looks at whether a step is right.

## Accomplishments that I'm proud of

It explains your line instead of replacing it. The browser tests cover 17 steps, including handwriting, offline use and small screens, and automated accessibility checks found no WCAG A or AA problems on the screens scanned.

## What I learned

A smaller job makes AI easier to trust. Because the model only reads, a misread shows up as a line you can see and correct, not as a confident wrong answer.

## What's next for Proofline

Testing with students on real iPads, trying the Docs sidebar in real classrooms, and covering inequalities, limits and more calculus.

## Built with

javascript, html5, css3, vite, onnx-runtime, mathjax, math.js, playwright, google-apps-script, claude-code

## AI use disclosure

Claude Code, an AI coding assistant, wrote most of the code, the tests, this write-up and the demo video script, working from my idea and direction. The video uses a computer voice, and its pen strokes are replayed by a script. In the app, the pix2text-mfr model (MIT license) reads handwriting on the device. No AI model solves the math or writes the explanations. All work was done during the hackathon.
