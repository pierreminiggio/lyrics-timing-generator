# lyrics-timing-generator

Open `index.html` in a browser. No build step or dependencies.

Timing is per syllable. Separate syllables with `/` in the lyrics, or use “Split into syllables” and correct the result (the automatic split is approximate).

Run the tests (Node 18+): `node --test`

Timing logic lives in `timing.js` (tested). `app.js` is the DOM wiring (not covered by tests).
