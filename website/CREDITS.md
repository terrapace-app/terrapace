# Credits: website assets and libraries

Every third-party asset or library shipped on the website is listed here and on the site's Credits page (`src/credits.html`).
Rule: only CC0, CC-BY, OFL or MIT/Apache/BSD-style licences. No NC, SA, editorial-only or paid assets.

## Shipped on the site
| Asset | What it is | Author / source | Licence | Used in |
|---|---|---|---|---|
| Space Grotesk | Typeface (latin subset, self-hosted) | Florian Karsten, via Google Fonts | SIL Open Font License 1.1 (`src/assets/fonts/OFL.txt`) | All text |
| three.js r187 | 3D engine (RoomEnvironment included) | three.js authors, https://threejs.org | MIT | 3D phone |
| App screenshots | Screens of the TerraPace app | This project | Same as the project | 3D phone, feature images |
| Hero flythrough frames | 150 frames rendered in Blender by `tools/blender/hero_scene.py` | This project | Same as the project | Hero |

## Used to make the hero frames (rendered into the images; the files are not shipped)
| Asset | What it is | Author / source | Licence | Local copy |
|---|---|---|---|---|
| Universal Animation Library (Standard) | Jog animation (`Jog_Fwd_Loop`) | Quaternius, https://quaternius.itch.io/universal-animation-library | CC0 1.0 (`License.txt` in ZIP) | `assets/incoming/Universal_Animation_Library_Standard_/` |
| Universal Base Characters (Standard) | Runner body (Superhero_Female) and hair (Hair_Buns) | Quaternius, https://quaternius.itch.io/universal-base-characters | CC0 1.0 (`License_Standard.txt` in ZIP) | `assets/incoming/Universal_Base_Characters_Standard_/` |
| Belfast Sunset (Pure Sky) | HDRI, sunset clouds | Greg Zaal, Dimitrios Savva, Jarod Guest · Poly Haven, https://polyhaven.com/a/belfast_sunset_puresky | CC0 1.0 | `assets/blender/` |
| Aerial Grass Rock | Grass textures | Rob Tuytel · Poly Haven, https://polyhaven.com/a/aerial_grass_rock | CC0 1.0 | `assets/blender/aerial_grass_rock_2k/` |
| Rocky Terrain 02 | Rock textures | Amal Kumar · Poly Haven, https://polyhaven.com/a/rocky_terrain_02 | CC0 1.0 | `assets/blender/rocky_terrain_02_2k/` |
| Rocks Ground 02 | Trail stone textures | Rob Tuytel · Poly Haven, https://polyhaven.com/a/rocks_ground_02 | CC0 1.0 | `assets/blender/rocks_ground_02_2k/` |
| Asphalt 02 | Road textures | Rob Tuytel · Poly Haven, https://polyhaven.com/a/asphalt_02 | CC0 1.0 | `assets/blender/asphalt_02_2k/` |

Downloaded but not used: Kloppenheim 06 (Pure Sky) HDRI (CC0, Poly Haven). Blender's built-in physical sky replaced it.
Generated in code (no third-party assets): the sky, terrain shapes, pines, bushes, rocks, the running kit, the 3D phone model, the route line.
Tools (not shipped): Blender 5.2 (GPL; its output images are not covered by the GPL), esbuild (MIT), @gltf-transform/cli (MIT), sharp (Apache-2.0), Lighthouse (Apache-2.0).
