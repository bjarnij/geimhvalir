export type UpgradeId = 'cannon' | 'wings' | 'missiles' | 'pods' | 'rate' | 'hull' | 'magnet' | 'nova';
export interface Upgrade { id: UpgradeId; name: string; blurb: string; costs: number[] }

/** Level 0 is what you start with; `costs[n]` buys level n + 1. */
export const UPGRADES: Upgrade[] = [
  { id: 'cannon', name: 'Main cannon', blurb: 'More barrels, heavier rounds', costs: [150, 350, 700, 1200, 2000] },
  { id: 'wings', name: 'Wing guns', blurb: 'Angled fire to both sides', costs: [250, 600, 1200] },
  { id: 'missiles', name: 'Seeker missiles', blurb: 'Hunt the nearest creature', costs: [400, 900, 1600] },
  { id: 'pods', name: 'Escort pods', blurb: 'Gun drones at your side', costs: [500, 1100] },
  { id: 'rate', name: 'Fire rate', blurb: 'Every gun shoots faster', costs: [200, 500, 1000] },
  { id: 'hull', name: 'Hull plating', blurb: 'Survive more hits', costs: [150, 350, 700, 1300] },
  { id: 'magnet', name: 'Salvage magnet', blurb: 'Pull crystals from further away', costs: [120, 300, 600] },
  { id: 'nova', name: 'Nova charges', blurb: 'One more bomb every run', costs: [250, 600] },
];
export type Loadout = Record<UpgradeId, number>;
export const newLoadout = (): Loadout => ({ cannon: 0, wings: 0, missiles: 0, pods: 0, rate: 0, hull: 0, magnet: 0, nova: 0 });
export const nextCost = (l: Loadout, id: UpgradeId): number | undefined => UPGRADES.find(u => u.id === id)!.costs[l[id]];
