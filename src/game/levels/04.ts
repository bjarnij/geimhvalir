import { level } from '../waves.ts';
import { brood, champion, fan, rings, spiral, whip } from '../bosses.ts';

/** New: ticks, and the broods that hatch them. Kill the brood first. */
export default level({ id: 4, name: 'Varpið', meaning: 'The nesting ground', line: 'These were never parasites that came by chance. Someone is laying them.', after: 'The eggs were placed in rows. Neat as a garden.', theme: 'toxic', zone: 'nest', edge: 1.42 }, b => {
  b.say('Varpið'); b.ticks(8, 4); b.spores(6, 'power'); b.ticks(10, 4, 'crystal'); b.broods(1, 'repair'); b.wasps('swoop', 7, 'power', b.side()); b.jellies(2); b.ticks(12, 4, 'shield'); b.broods(2, 'bigcrystal');
  b.urchins(5, 'crystal'); b.mantas(3, 'power'); b.ticks(12, 5); b.wasps('loop', 7, 'repair', 0); b.polyps(3, 'crystal'); b.broods(2, 'power', 8); b.dock('nest');
  b.say('The hatching'); b.ticks(16, 5, 'power'); b.broods(2, 'crystal', 5); b.wasps('weave', 8, 'shield', 0); b.jellies(3, 'repair'); b.nautilus(1, 'bigcrystal', 5); b.ticks(12, 4); b.urchins(6, 'power');
  b.broods(3, 'nova', 8); b.centipede(14, 'repair', b.side(), 16, 5); b.ticks(12, 6, 'crystal'); b.mantas(4, 'power');
  b.boss(champion({ title: 'Heart of the nest', heads: [{ kind: 'brood', hp: 780, scale: 2.7 }], sway: 4, phases: [[brood('tick', 6), rings(16), whip(6)], [brood('tick', 8), spiral(3), fan(6), rings(20)]] }));
});
