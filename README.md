# aeripsen.github.io

## Interactive lab (preview)

Open `interactions.html` via a local static server (`python3 -m http.server 8000`). It uses the existing site styles and navigation, with only two scoped assets: `assets/interactions.css` and `assets/interactions.js`. No new package, CDN, analytics, API, backend, or server requirement. The ten studies use bounded Canvas 2D and CSS 3D as original lightweight approximations of the creative-coding references, not exact copies of their WebGL engines. Only the selected experiment mounts; switching disposes its animation and listeners. Motion preference, controls, and a pause option are provided. All network and workflow visuals are explicitly illustrative, with no testbed captures or private data. The project cards link to existing public pages.

### Adoption

Keep the portfolio's existing evidence-first home page and reject knob. Use the optional lab to review each effect. Reuse clip-path reveals for IMIC architecture/gallery photos (preserve bilingual content, prayer/donation controls and the deployment runbook), cylinder or product flips for a catalogue, and the research flythrough for approved public BCCC material. True fluid simulation, production GLB models, and GPU particles can be added later if needed after device testing. Do not deploy from the preview branch until reviewed.

### Verification

Run `node --check assets/interactions.js` (if Node is available), serve the site locally, select each of the ten studies, try each control and inspect the browser console. At a 390px viewport, repeat with reduced motion and check for horizontal overflow. Switch between studies and confirm the current URL hash, selection and descriptions track the study. The existing portfolio instrument and content are unchanged. Animation loops stop when an interaction settles, when the scene is out of view, or when the document is hidden.
