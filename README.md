# Red River Run

Ride a snowmobile 12.8 km down Manitoba’s Red River, from Lockport to Selkirk Park. V9 includes a timed ride, 40 places to explore and a winter fishing village.

**[Download the offline game](https://github.com/bennybakesss/red-river-run/raw/refs/heads/main/Red-River-Run-9.html)** · [Report a problem](https://github.com/bennybakesss/red-river-run/issues/new) · [Contribute](CONTRIBUTING.md)

![Rider’s view through the windshield approaching the Selkirk Lift Bridge in light snow](docs/rider.png)

## Play

Save `Red-River-Run-9.html` and open the downloaded file in a browser with WebGL 2 enabled. All game assets are embedded. The external photo and video links in the reference guide need internet access.

Choose **Start ride** for the full run or **Explore map** to pick a starting point. To see the parked pickups and SUVs up close, select **Lockport ice village** and choose **Vehicles**. Drag to orbit and use **Next** to switch vehicles.

| Action | Keyboard |
| --- | --- |
| Accelerate, steer and brake | W, A/D and S or the arrow keys |
| Reverse | Hold Q |
| Look left or right | J/L or drag the view |
| Change camera | C |
| Hide or restore gauges | H |
| Return to the trail | R |
| Pause | P or Esc |

Touch controls are available on phones. Choose **Graphics → Smooth ride** if steering feels sluggish.

This is a simulation. Ice conditions, the route and seasonal structures are fictional. Never use this game to plan travel on the river.

## Build and test

Use Node.js 24 from the repository root. The build and core tests run offline without installing packages.

```sh
node build.cjs
npm test
```

Edit the source files and rebuild the HTML before submitting a change. The tests compare the game against the source, check the mapped locations, exercise the cameras, validate the 3D geometry and simulate full rides at three speeds.

| To work on | Start with |
| --- | --- |
| Frame order, light and WebGL setup | [engine.js](src/engine.js), [look.js](src/look.js), [sky.js](src/sky.js), [shadows.js](src/shadows.js) |
| Ice, snow and building surfaces | [ice.js](src/ice.js), [snow.js](src/snow.js), [solids.js](src/solids.js), [materials.js](src/materials.js) |
| Powder, motion blur and film colour | [spray.js](src/spray.js), [post.js](src/post.js) |
| Scanned textures and baked meshes | [assets/tex](assets/tex), assets/bin |
| Trees, shorelines and terrain | [grove.js](src/grove.js), [foliage.js](src/foliage.js), [terrain.js](src/terrain.js), [shore-profile.js](src/shore-profile.js) |
| Landmarks, parked vehicles and launches | [places.js](src/places.js), [building-model.js](src/building-model.js), [landings.js](src/landings.js) |
| Sled, handling and cameras | [sled.js](src/sled.js), [sledlook.js](src/sledlook.js), [dynamics.js](src/dynamics.js), [inspect.js](src/inspect.js) |
| Route and local references | [channel.js](src/channel.js), [poi.js](src/poi.js), [guide.js](src/guide.js) |
| Menus and controls | [shell.html](src/shell.html), [interface.inc](src/interface.inc) |

## Help improve the river

Fork this repo and open a pull request against `main`. Local knowledge is welcome too. [Open an issue](https://github.com/bennybakesss/red-river-run/issues/new) with the nearest landmark, which bank you were looking at and what looked wrong. See [Contributing](CONTRIBUTING.md) for testing and reference guidelines.

## Licence and credits

The original game code is licensed under the [GNU General Public License v3.0 only](LICENSE). Three.js and the geographic data retain their own terms. See [Credits](CREDITS.md).
