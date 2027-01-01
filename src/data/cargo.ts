import type { FreightContract, RouteId, TruckId } from '../types/game';
import { ROUTE_SPECS } from './routes';
import { TRUCK_SPECS } from './trucks';

interface ContractTemplate {
  title: string;
  category: FreightContract['category'];
  weightRatio: number; // fraction of truck capacity
  basePerRouteKm: number;
  fragilityFactor: number;
  minLevel: number;
  cargoVisual: FreightContract['cargoVisual'];
  description: string;
}

const TEMPLATES: ContractTemplate[] = [
  {
    title: 'Nagpur Oranges & Alphonso Mangoes',
    category: 'perishable',
    weightRatio: 0.72,
    basePerRouteKm: 13500,
    fragilityFactor: 1.15,
    minLevel: 1,
    cargoVisual: 'oranges',
    description: 'Fresh orchard produce packed in ventilated wooden crates. Deliver quickly for the perishable time bonus.',
  },
  {
    title: 'UltraTech-Grade Cement & TMT Steel',
    category: 'heavy',
    weightRatio: 1.0,
    basePerRouteKm: 16200,
    fragilityFactor: 0.55,
    minLevel: 1,
    cargoVisual: 'cement',
    description: 'Max-load construction material. Expect sluggish climbs, wide braking distances, and heavy inertia.',
  },
  {
    title: 'Medical Glassware & Electronics',
    category: 'fragile',
    weightRatio: 0.58,
    basePerRouteKm: 18500,
    fragilityFactor: 2.1,
    minLevel: 1,
    cargoVisual: 'electronics',
    description: 'High-value shock-sensitive pallets. Every guardrail tap or bump cuts heavily into cargo integrity.',
  },
  {
    title: 'Packed Basmati & Spice Sacks',
    category: 'perishable',
    weightRatio: 0.85,
    basePerRouteKm: 14800,
    fragilityFactor: 0.8,
    minLevel: 1,
    cargoVisual: 'crates',
    description: 'Dry staple export freight bound for regional wholesale mandis. Reliable payout with steady handling.',
  },
  {
    title: 'Aviation Fuel / Industrial Tanker',
    category: 'hazardous',
    weightRatio: 0.96,
    basePerRouteKm: 28000,
    fragilityFactor: 2.4,
    minLevel: 4,
    cargoVisual: 'tanker',
    description: 'Pressurized flammable cargo requiring Level 4 certification. Huge freight bonus for spotless zero-challan runs.',
  },
];

export function generateContractsForRoute(
  routeId: RouteId,
  truckId: TruckId,
  driverLevel: number
): FreightContract[] {
  const route = ROUTE_SPECS[routeId];
  const truck = TRUCK_SPECS[truckId];
  const estDistKm = estimateRouteLengthKm(routeId);

  return TEMPLATES.map((tpl, idx) => {
    const weightTons = Math.max(0.8, Math.round(truck.cargoCapacityTons * tpl.weightRatio * 10) / 10);
    const mult = route.payoutMultiplier * truck.payoutMultiplier;
    const basePayout = Math.round((tpl.basePerRouteKm * (estDistKm / 3.0) * mult) / 100) * 100;
    const onTimeBonus = Math.round(basePayout * (tpl.category === 'perishable' ? 0.3 : 0.18) / 50) * 50;
    const timeLimitSec =
      routeId === 'manali_leh'
        ? 440
        : routeId === 'delhi_jaipur'
        ? 340
        : routeId === 'konkan_coastal'
        ? 330
        : routeId === 'mumbai_pune'
        ? 320
        : 270;

    const title =
      routeId === 'konkan_coastal' && idx === 0
        ? 'Ratnagiri Alphonso Mangoes'
        : routeId === 'konkan_coastal' && idx === 3
        ? 'Fresh Seafood & Cashew Crates'
        : tpl.title;

    return {
      id: `${routeId}_${truckId}_${idx}`,
      title,
      category: tpl.category,
      routeId,
      weightTons,
      basePayout,
      onTimeBonus,
      timeLimitSec: tpl.category === 'perishable' ? Math.round(timeLimitSec * 0.85) : timeLimitSec,
      minLevel: tpl.minLevel,
      fragilityFactor: tpl.fragilityFactor,
      xpReward: Math.round((180 + (tpl.minLevel - 1) * 60) * route.payoutMultiplier + (driverLevel - 1) * 10),
      cargoVisual: tpl.cargoVisual,
      description: tpl.description,
    };
  });
}

function estimateRouteLengthKm(routeId: RouteId): number {
  const wps = ROUTE_SPECS[routeId].waypoints;
  let len = 0;
  for (let i = 1; i < wps.length; i++) {
    const dx = wps[i].x - wps[i - 1].x;
    const dy = wps[i].y - wps[i - 1].y;
    const dz = wps[i].z - wps[i - 1].z;
    len += Math.sqrt(dx * dx + dy * dy + dz * dz);
  }
  return len / 1000;
}

export function formatINR(amount: number): string {
  const abs = Math.round(Math.abs(amount));
  const sign = amount < 0 ? '-' : '';
  return `${sign}₹${abs.toLocaleString('en-IN')}`;
}

export function xpRequiredForLevel(level: number): number {
  return 400 + (level - 1) * 280;
}
