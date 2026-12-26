import { level } from '../waves.ts';
import { beams, brood, champion, fan, lance, rings, whip } from '../bosses.ts';

/** New: lancers. A thin line shows where the beam will burn. */
export default level({ id: 8, name: 'Flakið', meaning: 'The wreck', line: 'Sleipnir was the best salvage ship there was. She went in first, eight years ago. Her guns still work.', after: 'In her log, one word again and again: Hafgufa.', theme: 'abyss', zone: 'wreck', edge: 1.06 }, b => {
  b.say('Flakið'); b.wasps('swoop', 8, 'power', 0); b.lancers(1); b.ticks(12, 4, 'crystal'); b.lancers(2, 'repair'); b.urchins(7); b.crabs(2, 'power'); b.lancers(2, 'bigcrystal', 5); b.wasps('cross', 10, 'shield', 0); b.jellies(4, 'crystal');
  b.lancers(3, 'power', 8); b.mantas(4, 'repair'); b.ticks(16, 4); b.nautilus(2, 'bigcrystal', 8); b.dock('wreck');
  b.say('Dead man’s guns'); b.lancers(3, 'power', 5); b.wasps('weave', 9, 'crystal', 0); b.crabs(3, 'repair', 5); b.lancers(2, 'shield', 4); b.ticks(18, 5, 'power'); b.broods(3, 'bigcrystal', 6); b.urchins(8, 'crystal', 3); b.lancers(4, 'nova', 8);
  b.wasps('loop', 10, 'power', 0); b.centipede(17, 'repair', b.side(), 14, 5); b.lancers(3, 'crystal', 7);
  b.boss(champion({ title: 'Sleipnir’s ghost', heads: [{ kind: 'lancer', hp: 1150, scale: 2.8 }], sway: 6.5, pace: 0.6, phases: [[lance(1.8), fan(5), brood('wasp', 5)], [beams(3), lance(2.2), rings(20)], [beams(4, 85), whip(4, 11), lance(2.6), fan(8, 0.14, 36)]] }));
});
