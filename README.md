# Finding Meme-o

A webcam-powered meme catcher that uses hand gestures and facial cues to summon cursed memes. It started as a gesture-controlled meme site and became an under-the-sea, hand-drawn, notebook-looking chaos machine.

<p align="center">
  <img src="assets/demo.gif" alt="Finding Meme-o demo" width="720" />
</p>

## What It Does

Finding Meme-o opens your webcam, tracks your hands with MediaPipe Hands, tracks your face with MediaPipe Face Mesh, and swaps the meme on the right page when it recognizes a pose.

The left page is the camera and tracking overlay. The right page is the meme catch.

## Features

- Real-time webcam feed
- Hand landmark tracking with MediaPipe Hands
- Face landmark tracking with MediaPipe Face Mesh
- Canvas overlay for hand skeleton/landmarks
- Fixed camera and meme panels so the layout does not jump when memes change size
- Gesture confidence meter
- Last 3 detected gestures history
- Random meme button
- Hover tooltip for fingertip coordinates
- Subtle sound effect when the detected meme changes
- Responsive under-the-sea notebook design
- Gaegu handwritten font and cursed hand-drawn styling

## Gestures

Current supported catches:

| Gesture | Trigger | Meme |
| --- | --- | --- |
| Peace | Index + middle up | Monkey Puppet |
| Thumbs Up | Thumb up, fingers curled | Success Kid |
| Pointing | Index up, other fingers curled | Pointing Up Monkey |
| Chin Point | Pointing finger near chin | Thinking Monkey |
| Call Me | Thumb + pinky extended | Drake Hotline Bling |
| Fist | Fingers near palm | Success Kid |
| Open Palm | All fingers open | Bernie Asking |
| Rock | Index + pinky up | Two Buttons |
| Three | Index + middle + ring up | Is This A Pigeon |
| Four | Four fingers up | Oprah You Get A |
| Pinch | Thumb near index | Roll Safe |
| Heart | Bent index touching thumb | Finger Heart Panda |
| L Shape | Thumb + index extended | Look At Me |
| Nose Scrunch | Squinty/puckered face expression | Nose Scrunch Face |
| Hands on Head | Both hands near top/sides of head | Hands on Head Panda |

## Project Files

```text
.
├── index.html
├── styles.css
├── app.js
└── assets/
    ├── demo.gif
    ├── finger-heart-panda.jpg
    ├── hands-on-head-panda.jpeg
    ├── pointing-up-monkey.gif
    ├── scrunch-face.jpg
    └── thinking-monkey.jpeg
```

## How To Run

Because webcam access usually requires `localhost` or HTTPS, run a local static server instead of opening the HTML file directly.

```bash
python3 -m http.server 8000
```

Then open:

```text
http://localhost:8000/index.html
```

Allow camera access when the browser asks.

## Dependencies

The app is plain HTML, CSS, and JavaScript. No build step is needed.

External CDN dependencies:

- Google Fonts: Gaegu
- MediaPipe Camera Utils
- MediaPipe Drawing Utils
- MediaPipe Hands
- MediaPipe Face Mesh

Some meme images are stored locally in `assets/`, and some are loaded from hosted image URLs.

## Notes

- Gesture detection is heuristic, so lighting, camera angle, distance, and hand rotation can affect results.
- The webcam view is mirrored like a selfie camera so the overlay follows the hand as users expect.
- Face detection is intentionally conservative because glasses and normal resting expressions can otherwise trigger nose scrunch too often.
