# 3D model credits

The exterior aircraft models in this folder were made by the FlightGear community. Four of the six
upstream repositories publish them under the GNU General Public License, version 2 (the `COPYING`
file in each of those aircraft folders is the licence text as published upstream; the 787-9 also has
a `LICENSE`). The files were copied from the FGMEMBERS mirrors on GitHub.

| Folder | Source repository | Authors (from the aircraft's `-set.xml`) | Licence file upstream |
|---|---|---|---|
| a380 | https://github.com/FGMEMBERS/A380 | Ampere.K, I.Cunningham, F.Dalvi, S.Hamilton, et al | COPYING (GPL-2.0) |
| a350 | https://github.com/FGMEMBERS/A350XWB | vezza | COPYING (GPL-2.0) |
| b744 | https://github.com/FGMEMBERS/747-400 | Gijs de Rooy, Jonathan Redpath, Ivan Ngeow, Markus Bulik and others | COPYING (GPL-2.0) |
| b789 | https://github.com/FGMEMBERS/787-9 | Gijs de Rooy, Ivan Ngeow, Markus Bulik and others | COPYING, LICENSE (GPL-2.0) |
| f16  | https://github.com/FGMEMBERS/f16 | Erik Hofman, Pensacola, Martin "Pegasus" Schmitt, Richard Harrison, Nikolai V. Chr. | none (see `f16/NOTICE.txt`) |
| f18  | https://github.com/FGMEMBERS/f18 | Fabrice Kauffmann | none (see `f18/NOTICE.txt`) |

## What was changed from upstream

- Only the exterior model files and the textures they use were copied. Cockpits, cabins, ground
  vehicles, effects, liveries and every file the simulator never requests were left out.
- SGI `.rgb` textures were converted to PNG copies (`*.rgb.png`) so browsers can read them.
- The A380 "House" livery textures were copied next to the model files that reference them.
- The AC3D geometry files are stored gzip-compressed (`*.ac.gz`) to keep downloads small; `gunzip`
  restores the original `.ac` byte for byte.
- The two largest 787-9 textures (`BOE.png`, `wings.png`) were reduced to 256-colour PNGs (about 1.6 MB smaller);
  nothing else about the images changed.
- No geometry or animation was edited.

## Obligations

If you publish or share this project, the GPL-2.0 terms apply to the models that carry them: keep this
notice and the licence files, and make the model sources available on the same terms. The F-16 and
F/A-18 upstream repositories have no licence file; their authors keep their rights.

Not affiliated with or endorsed by Airbus, Boeing, Lockheed Martin or Boeing/McDonnell Douglas.
