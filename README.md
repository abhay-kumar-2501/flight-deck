# Flight Deck — ground systems simulator

Pick an aircraft, sit in a cold, dark cockpit and bring it to life. Every switch is wired into a live model of the electrical, pneumatic, hydraulic, fuel and engine systems, with a 3D aircraft outside that moves with them. Then take on missions: timed checkrides, engine fires, hot starts and a find-the-switch game.

Live: https://abhay-kumar-2501.github.io/flight-deck/

**This is a learning toy, not a training device.** It simplifies real aircraft systems and must not be used for real-world flight training or operations.

## Run locally

It is a static site with no build step:

```
python3 -m http.server 8000
```

Then open http://localhost:8000/.

## Credits

The exterior 3D models in `models/` come from the FlightGear community aircraft projects. They are licensed under GPL-2.0, and their source files (the `.ac` files) are included in this repository. See [models/CREDITS.md](models/CREDITS.md) for the per-aircraft sources and authors, and the `COPYING` / `LICENSE` file in each model folder for the license text.
