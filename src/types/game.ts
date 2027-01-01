export type GameScreen = 'menu' | 'freight' | 'garage' | 'driving' | 'paused' | 'receipt';

export type CameraMode = 'chase' | 'cabin' | 'topdown';

export type TimeOfDay = 'morning' | 'afternoon' | 'sunset' | 'night';

export type WeatherType = 'clear' | 'rain' | 'fog';

export type TransmissionMode = 'auto' | 'manual';

export type GraphicsQuality = 'low' | 'high';

export type HeadlightMode = 0 | 1 | 2; // 0: Off, 1: Low Beam, 2: High Beam

export type IndicatorState = -1 | 0 | 1; // -1: Left, 0: Off, 1: Right

export type TruckId = 'chota_haathi' | 'desi_samrat' | 'deccan_hauler' | 'bharat_prima';

export type RouteId = 'nagpur_hyderabad' | 'mumbai_pune' | 'delhi_jaipur' | 'manali_leh' | 'konkan_coastal';

export type CargoCategory = 'perishable' | 'heavy' | 'fragile' | 'hazardous';

export type RearSloganId = 'horn_ok' | 'buri_nazar' | 'mera_bharat' | 'all_india';

export type LedColorId = 'none' | 'amber' | 'saffron_green' | 'ice_blue' | 'ruby';

export interface TruckCustomization {
  paintColor: string;
  accentColor: string;
  slogan: RearSloganId;
  ledColor: LedColorId;
}

export interface TruckStats {
  power: number; // 1-100 display bar
  braking: number;
  handling: number;
  cargoRating: number;
  fuelRating: number;
}

export interface TruckSpec {
  id: TruckId;
  name: string;
  brand: string;
  tagline: string;
  category: string;
  price: number;
  plateNumber: string;
  maxSpeedKmh: number;
  cargoCapacityTons: number;
  payoutMultiplier: number;
  baseMassKg: number;
  engineTorqueNm: number; // peak wheel-feel torque factor
  brakeForceN: number;
  maxSteerRad: number;
  wheelbaseM: number;
  lengthM: number;
  widthM: number;
  heightM: number;
  hasTrailer: boolean;
  trailerLengthM?: number;
  axleCount: number;
  fuelTankLiters: number;
  fuelBurnPerKm: number; // liters per game-km
  cabColorDefault: string;
  accentColorDefault: string;
  stats: TruckStats;
}

export interface Waypoint {
  x: number;
  y: number;
  z: number;
}

export interface SpeedZone {
  startRatio: number; // 0..1 along spline
  endRatio: number;
  limitKmh: number;
  label: string;
}

export interface LandmarkRef {
  id: string;
  type: 'toll' | 'fuel' | 'signal' | 'speed_cam' | 'tunnel' | 'flyover' | 'dhaba' | 'sea_bridge';
  ratio: number; // 0..1 along spline
  lengthM?: number; // for tunnel / flyover / fuel bay
  label: string;
}

export interface RouteSpec {
  id: RouteId;
  name: string;
  highwayCode: string;
  origin: string;
  destination: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  unlockLevel: number;
  payoutMultiplier: number;
  lanesPerSide: number; // 1 (2-lane), 2 (4-lane), 3 (6-lane)
  laneWidthM: number;
  medianHalfWidthM: number; // 0 for undivided 2-lane
  shoulderWidthM: number;
  defaultWeather: WeatherType;
  defaultTime: TimeOfDay;
  availableWeathers: WeatherType[];
  availableTimes: TimeOfDay[];
  terrainColor: string;
  terrainAltColor: string;
  cliffMode: boolean;
  coastalMode?: boolean;
  snowCaps: boolean;
  roadSurfaceColor: string;
  treeDensity: number;
  trafficCount: number;
  landmarks: LandmarkRef[];
  speedZones: SpeedZone[];
  waypoints: Waypoint[];
  estimatedMinutes: string;
  description: string;
}

export interface FreightContract {
  id: string;
  title: string;
  category: CargoCategory;
  routeId: RouteId;
  weightTons: number;
  basePayout: number;
  onTimeBonus: number;
  timeLimitSec: number;
  minLevel: number;
  fragilityFactor: number; // multiplier on collision damage
  xpReward: number;
  cargoVisual: 'crates' | 'cement' | 'electronics' | 'tanker' | 'oranges';
  description: string;
}

export interface EChallanEvent {
  id: string;
  reason: string;
  code: string;
  amount: number;
  timestamp: number;
  severity: 'fine' | 'warning' | 'bonus';
}

export type TrafficVehicleType = 'auto' | 'car' | 'bus' | 'truck' | 'bike' | 'cow';

export interface MirrorBlip {
  side: 'left' | 'right';
  relDistM: number; // behind distance (positive = behind)
  latDiffM: number;
  type: TrafficVehicleType;
  color: string;
}

export interface MiniMapState {
  truckX: number;
  truckZ: number;
  truckHeading: number;
  progressS: number;
  totalLength: number;
  traffic: Array<{ x: number; z: number; heading: number; oncoming: boolean; type: TrafficVehicleType }>;
  hazards?: Array<{ x: number; z: number; type: string }>;
}

export interface HudTelemetry {
  speedKmh: number;
  rpm: number; // 600..3200
  gear: number; // -1=R, 0=N, 1..6
  fuelLiters: number;
  fuelMaxLiters: number;
  cargoHealth: number; // 0..100
  truckIntegrity: number; // 0..100
  distanceRemainingM: number;
  totalDistanceM: number;
  progressRatio: number;
  elapsedSec: number;
  timeLimitSec: number;
  speedLimitKmh: number;
  wrongSideWarning: boolean;
  nearFuelPump: boolean;
  nearDhaba: boolean;
  nearToll: boolean;
  tollFeePending: boolean;
  nearParkingBay: boolean;
  parkingAligned: boolean;
  parkingProgress: number; // 0..1 hold stopped
  indicator: IndicatorState;
  headlights: HeadlightMode;
  wipersOn: boolean;
  handbrake: boolean;
  hornActive: boolean;
  steeringAngle: number; // visual -1..1
  elevationM: number;
  slopePercent: number;
  finesTotal: number;
  tollsTotal: number;
  challanCount: number;
  safeXpEarned: number;
  nextSignalState: 'green' | 'yellow' | 'red' | null;
  nextSignalDistM: number;
  nextLandmarkLabel: string;
  nextLandmarkDistM: number;
  cameraMode: CameraMode;
  mirrors: MirrorBlip[];
  miniMap: MiniMapState;
}

export interface TripReceiptData {
  contractTitle: string;
  routeName: string;
  truckName: string;
  category: CargoCategory;
  basePayout: number;
  onTimeBonus: number;
  zeroChallanBonus: number;
  precisionParkingBonus: number;
  parkingGrade: 'Perfect' | 'Good' | 'Standard';
  finesDeduction: number;
  cargoDamageDeduction: number;
  tollDeduction: number;
  netCashEarned: number;
  xpEarned: number;
  safeXpBonus: number;
  cargoHealthFinal: number;
  truckIntegrityFinal: number;
  challans: EChallanEvent[];
  elapsedSec: number;
  timeLimitSec: number;
  leveledUp: boolean;
  newLevel: number;
}

export interface GameSettings {
  graphicsQuality: GraphicsQuality;
  volume: number; // 0..1
  muted: boolean;
  transmission: TransmissionMode;
  showMobileControls: 'auto' | 'on' | 'off';
  hornStyle?: 'dual_trumpet' | 'musical_indian';
}

export interface DriverProgress {
  cash: number;
  xp: number;
  level: number;
  completedTrips: number;
  totalKm: number;
  totalChallans: number;
  safetyRating: number; // 1.0..5.0
  unlockedTrucks: TruckId[];
  selectedTruckId: TruckId;
  customizations: Record<TruckId, TruckCustomization>;
  purchasedColors: string[];
  purchasedSlogans: RearSloganId[];
  purchasedLeds: LedColorId[];
}

export interface ActiveTripState {
  routeId: RouteId;
  contract: FreightContract;
  weather: WeatherType;
  timeOfDay: TimeOfDay;
}
