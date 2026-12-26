import { level } from '../waves.ts';
import { brood, champion, fan, hail, ram, rings, spiral, whip } from '../bosses.ts';

/** End of the first act: everything so far, and the one that laid the eggs. */
export default level({ id: 5, name: 'Drottningin', meaning: 'The queen', line: 'She lays where the whales strand. End her, and the settlements can sleep.', after: 'She was not the first of her kind. She was fleeing too.', theme: 'gold', zone: 'nest', edge: 1.17 }, b => {
  b.say('Drottningin'); b.wasps('swoop', 8, 'power', 0); b.ticks(12, 4); b.urchins(6, 'crystal'); b.mantas(4, 'power'); b.jellies(3, 'repair'); b.broods(2, 'bigcrystal', 6); b.wasps('hook', 8, 'shield', 0);
  b.zone('ribs'); b.centipede(16, 'power', b.side(), 16, 7); b.spores(7, 'crystal'); b.polyps(4, 'repair'); b.nautilus(2, 'bigcrystal', 9); b.ticks(14, 4, 'power'); b.dock('nest');
  b.say('Her chamber'); b.broods(3, 'power', 5); b.wasps('loop', 8, 'crystal', 0); b.jellies(4, 'shield'); b.urchins(7, 'repair', 3); b.ticks(16, 5, 'power'); b.nautilus(2, 'bigcrystal', 7); b.wasps('weave', 9, 'crystal', 0);
  b.mantas(4, 'nova'); b.broods(3, 'repair', 6); b.ticks(16, 4, 'power');
  b.boss(champion({ title: 'Drottningin', heads: [{ kind: 'queen', hp: 1020 }], sway: 6, pace: 0.6, phases: [[fan(5), brood('tick', 6), whip(5)], [ram(), spiral(3), brood('wasp', 6), rings(20)], [hail(50, 5.8), ram(), spiral(4, 9, 0.23), fan(7, 0.15, 38)]] }));
});
