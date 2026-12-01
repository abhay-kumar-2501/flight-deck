# Flight Deck - ground systems simulator

Pick an aircraft, sit in a cold, dark cockpit and bring it to life. Every switch is wired into a live model of the electrical, pneumatic, hydraulic, fuel and engine systems, with a 3D aircraft outside that moves with them. Then take on missions: timed checkrides, engine fires, hot starts and a find-the-switch game.

Live: https://abhay-kumar-2501.github.io/flight-deck/

> **A learning toy, not a training device.** Engine and systems behaviour is a simplified model tuned by hand against publicly available figures. Procedures are simplified flows written for this simulator, not any manufacturer's checklist. Not for real-world use.
>
> Not affiliated with or endorsed by Airbus, Boeing, Lockheed Martin or Boeing/McDonnell Douglas.

## Aircraft

Airbus A380, Airbus A350-900, Boeing 747-400, Boeing 787-9, F-16 and F/A-18. Each has its own panel layout, systems and procedures.

## Features

- Cold and dark start: batteries, APU, generators, bleed, hydraulics, fuel and engine starts, with hot starts and failures possible.
- 138 to 229 described controls per aircraft; every switch drives the shared systems model.
- Engine and system displays that follow the model.
- FlightGear 3D exterior with moving fans, flaps, spoilers, thrust reversers and nozzles, in a painted and a blueprint view, with day, dusk and night lighting.
- Guided procedures you can follow, locate on the panel or run for you.
- Missions: timed checkrides, engine fire, hot start, hydraulic and generator failures and more, with par times and ranks.

## Controls

- Click a switch to operate it; guarded switches need their cover lifted first.
- 3D view: drag to orbit. Click in the view first, then scroll to zoom (until then scrolling moves the page as normal). Use the view buttons for preset camera angles.
- Keyboard shortcuts are listed in the in-app help overlay (press `?`).

## Run locally

It is a static site with no build step:

```
python3 -m http.server 8000
```

Then open http://localhost:8000/.

## Embedding

Add `?embed=1` to the URL for the compact layout used when the page is shown inside another site (the layout also switches on automatically when the page runs inside an iframe). Embedded, sound stays off until the user turns it on, and navigation does not add browser-history entries.

```html
<iframe src="https://abhay-kumar-2501.github.io/flight-deck/?embed=1"
        allow="clipboard-write; fullscreen" loading="lazy"></iframe>
```

## URL parameters

The address after the `#` selects an aircraft, for example `#a350`, `#a380`, `#b744`, `#b789`, `#f16`, `#f18`. Optional parameters add a starting environment and a mission: `#a350?oat=35&elev=5000&fuel=60&m=fire` (outside air temperature in degrees C, field elevation in feet, fuel on board in percent, mission id). Unknown or malformed parameters are ignored.

## Credits and licences

- **Code** (everything outside `models/`): MIT, copyright (c) 2026 Abhay Kumar. See [LICENSE](LICENSE).
- **3D models** (`models/`): exterior models from the FlightGear community aircraft projects, copied from the FGMEMBERS mirrors on GitHub. The A380, A350, 747-400 and 787-9 models are published by their authors under GPL-2.0, with the licence text in each aircraft folder and their source files (`.ac.gz` geometry, XML, textures) included here. The F-16 and F/A-18 upstream repositories contain no licence file; see `models/f16/NOTICE.txt` and `models/f18/NOTICE.txt`. Authors, upstream sources and the list of changes (unused files removed, `.rgb` textures converted to PNG, geometry gzip-compressed, two large 787-9 textures reduced to 256 colours) are in [models/CREDITS.md](models/CREDITS.md). If you redistribute the models, the GPL-2.0 terms apply to them.
- [three.js](https://threejs.org/) (MIT) for 3D, loaded from cdnjs.
- [B612 and B612 Mono](https://github.com/polarsys/b612) (SIL Open Font License 1.1).

To get an original `.ac` file back from a compressed model: `gunzip -k models/a350/Models/A350XWB-900.ac.gz`.
