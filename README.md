# Bharat Haul: Indian Highway Truck Simulator

A browser-based 3D Indian highway truck simulator built with **React 18**, **TypeScript**, **Vite**, **Tailwind CSS**, **Three.js / React Three Fiber**, **Zustand**, and **procedural Web Audio** — zero external 3D/audio assets required.

## Live Demo
Once GitHub Pages is deployed: **https://ritesh-15.github.io/bharat-haul/**

## Features
- **Fixed-timestep (60 Hz) Heavy Vehicle Physics:** Cargo weight inertia, hill gravity, 6-speed + `N` + `R` Auto/Manual transmission, weather grip (Clear / Monsoon Rain / Mountain Fog), damped cab roll/pitch, and articulated tractor-trailer kinematics.
- **4 Unlockable Indian Trucks:** *Chota Haathi 750*, *Desi Samrat 1613*, *Deccan Hauler 2823*, and *Bharat Prima 5530* with a 3D turntable Garage, paint swatches, rear slogan art (*Horn OK Please*, *Buri Nazar Wale…*, *Mera Bharat Mahan*, *All India Permit*), and LED strip accents.
- **4 Indian Highway Routes:** *NH-44 Nagpur → Hyderabad*, *Mumbai → Pune Expressway*, *NH-48 Delhi → Jaipur*, and *NH-3 Manali → Leh* with Point A/B depots, FASTag toll plazas, roadside fuel stops, dhabas, NHAI boards, speed cameras, tunnels, flyovers, and traffic signals.
- **Left-Hand Traffic AI & E-Challan Rules:** Auto-rickshaws, cars, intercity buses, and rival trucks that follow traffic lights/toll queues and **yield left when you blow the air horn (`H`)**. Real-time fines for overspeeding, red-light jumping, wrong-side driving, toll barrier damage, and collisions.
- **3 Camera Modes:** Chase Cam, RHD First-Person Cabin Cam (illuminated dials, steering wheel, swaying marigold garland, rear-view mirror HUD overlays, animated rain wipers), and Top-Down / Reverse Parking Cam.
- **Responsive Desktop + Mobile Controls:** Full keyboard bindings plus translucent touch controls for mobile/tablet browsers.

## Controls
| Key | Action |
|---|---|
| `W / S` or `↑ / ↓` | Throttle / Brake (auto-reverse when stopped in Auto mode) |
| `A / D` or `← / →` | Steer Left / Right |
| `Space` | Air Handbrake |
| `H` | Indian Multi-Tone Air Horn |
| `Q / E` | Left / Right Turn Indicators |
| `L` | Cycle Headlights (Off / Low / High Beam) |
| `V` | Toggle Windshield Wipers |
| `C` | Cycle Camera (Chase / Cabin / Top-Down) |
| `Shift / Ctrl` | Manual Gear Up / Down |
| `R` | Refuel Diesel at Highway Fuel Stops |
| `Esc` or `P` | Pause / Resume |

## Run Locally
```bash
git clone https://github.com/ritesh-15/bharat-haul.git
cd bharat-haul
npm install
npm run dev
```

## Production Build
```bash
npm run build
npm run preview
```
