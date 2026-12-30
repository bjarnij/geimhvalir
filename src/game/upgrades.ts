export type UpgradeId = 'cannon' | 'wings' | 'missiles' | 'pods' | 'rate' | 'hull' | 'magnet' | 'nova' | 'lance' | 'aegis';
export interface Upgrade { id: UpgradeId; name: string; blurb: string; costs: number[]; /** Offered once you reach this level. */ from?: number }

/** Level 0 is what you start with; `costs[n]` buys level n + 1. */
export const UPGRADES: Upgrade[] = [
  { id: 'cannon', name: 'Main cannon', blurb: 'More barrels, heavier rounds', costs: [150, 350, 700, 1200, 2000, 3200, 4600, 6500] },
  { id: 'wings', name: 'Wing guns', blurb: 'Angled fire to both sides', costs: [250, 500, 900, 1800, 3200] },
  { id: 'missiles', name: 'Seeker missiles', blurb: 'Hunt the nearest creature', costs: [400, 900, 2200, 5000, 9500] },
  { id: 'pods', name: 'Escort pods', blurb: 'Gun drones at your side', costs: [400, 800, 1800, 3200] },
  { id: 'rate', name: 'Fire rate', blurb: 'Every gun shoots faster', costs: [200, 500, 1300, 4000, 8000] },
  { id: 'hull', name: 'Hull plating', blurb: 'Survive more hits', costs: [150, 350, 750, 1600, 3000, 5000, 7500, 10500] },
  { id: 'magnet', name: 'Salvage magnet', blurb: 'Pull crystals from further away', costs: [120, 300, 600] },
  { id: 'nova', name: 'Nova charges', blurb: 'One more bomb every run', costs: [250, 600, 1800, 3600] },
  { id: 'aegis', name: 'Aegis', blurb: 'Takes a hit for you, then recharges', costs: [1200, 2600, 5000], from: 4 },
  { id: 'lance', name: 'Lance', blurb: 'A beam that burns through everything', costs: [1500, 2800, 4600, 7000], from: 8 },
];
/** Crystals collected are paid in full the first time you beat a level. A lost try, or a level you have beaten before, pays half. */
export const paid = (collected: number, firstWin: boolean) => (firstWin ? collected : Math.floor(collected / 2));
export type Loadout = Record<UpgradeId, number>;
export const newLoadout = (): Loadout => ({ cannon: 0, wings: 0, missiles: 0, pods: 0, rate: 0, hull: 0, magnet: 0, nova: 0, aegis: 0, lance: 0 });
export const nextCost = (l: Loadout, id: UpgradeId): number | undefined => UPGRADES.find(u => u.id === id)!.costs[l[id]];
