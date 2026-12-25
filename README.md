# Vanish

[![CI](https://github.com/Veditsharma/vanish/actions/workflows/ci.yml/badge.svg)](https://github.com/Veditsharma/vanish/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Erase yourself from your webcam, or snap and vanish into dust, on OmeTV, Chatroulette, Umingle and Emerald Chat. It's a browser extension, and everything runs on your device.

**[Download vanish.zip](https://github.com/Veditsharma/vanish/releases/latest/download/vanish.zip)** (Chrome, Brave and Edge on desktop)

## Install
1. Download **vanish.zip** and unzip it. Keep the folder somewhere permanent (don't delete it).
2. Open `chrome://extensions` (Brave: `brave://extensions`).
3. Turn on **Developer mode** (top-right).
4. Click **Load unpacked** and pick the unzipped folder.
5. Open a supported site and allow the camera. A small Vanish panel appears top-right.

## Use it
1. Click **Take room photo**, then step fully out of frame until the countdown finishes.
2. Step back in. Press **Snap** (or `Alt+Shift+V`) to vanish in dust. Press again to come back.
3. **Erase me** keeps you hidden live. **Cover** shows a "camera paused" screen.

Tips: don't move the camera after the room photo, keep lighting steady, and retake the photo if the room changes.

## Privacy
No video, audio or photo is uploaded anywhere. Person detection runs in your browser with a bundled model. If a frame fails, Vanish shows the "camera paused" cover instead of your raw camera.

## How it works
- `src/hook.js` runs in the page and swaps the site's camera track for a canvas Vanish draws on.
- `src/engine/session.js` opens the real camera and decides what each frame shows.
- `src/engine/segmenter.js` and `mask.js` find the person using MediaPipe's selfie segmenter.
- `src/engine/plate.js` builds the clean room photo from the median of 15 frames.
- `src/engine/compositor.js` draws the erase and dust effects in WebGL2.
- `src/engine/panel.js` is the on-page control panel.

## Build from source
Needs Node 20 or newer.

```sh
git clone https://github.com/Veditsharma/vanish.git
cd vanish
npm install
npm run build
```

Then load the `dist` folder with **Load unpacked**. To run the browser test:

```sh
npx playwright install chromium
npm test
```

## Contributing
Bug reports and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License
[MIT](LICENSE). Bundled Google components are Apache 2.0, see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
