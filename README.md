# Pig Locator Demo

This project now includes a static version that does not depend on `localhost`.

## Open the site

Open either of these directly in a browser:

- [index.html](</C:/Users/wangy/Documents/number image/index.html>)
- [static/index.html](</C:/Users/wangy/Documents/number image/static/index.html>)

## How it works

The page runs a browser-side demo detector:

- Upload an image
- Detect pig-colored candidate regions
- Draw boxes and show coordinates

No server process is required for this version.

## Deploy for other people

This repo is now ready for static hosting.

- Vercel: import the project folder and deploy as-is
- Netlify: deploy the folder as-is
- GitHub Pages: publish the repository root

The public homepage should use [index.html](</C:/Users/wangy/Documents/number image/index.html>) at the project root, which loads assets from `static/`.

For step-by-step instructions, see [DEPLOY.md](</C:/Users/wangy/Documents/number image/DEPLOY.md>).

## Optional local server

The Python files are still here if you want a local API later:

- [app.py](</C:/Users/wangy/Documents/number image/app.py>)
- [detector.py](</C:/Users/wangy/Documents/number image/detector.py>)

## Next step for real recognition

Replace the demo color detector with a trained YOLO pig detection model and keep the same UI flow.
