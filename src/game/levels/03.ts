import { level } from '../waves.ts';
import { brood, champion, fan, hail, rings, whip } from '../bosses.ts';

/** New: jellies. They are slow, and they fill the lane with slow fire. */
export default level({ id: 3, name: 'Hafís', meaning: 'Drift ice', line: 'A pod froze here on its way home. The ice has kept them fresh, and something feeds on the cold.', after: 'Under the ice, claw marks. Whatever made them was larger than the whale.', theme: 'ice', zone: 'ice', edge: 0.84 }, b => {
  b.say('Hafís'); b.spores(5); b.jellies(2); b.wasps('cross', 7, 'power', b.side()); b.jellies(3, 'crystal'); b.rocks(16, 0.8, 10); b.urchins(4); b.jellies(2, 'repair'); b.wasps('swoop', 7, 'power', b.side());
  b.polyps(3, 'bigcrystal'); b.jellies(3, 'shield'); b.wasps('weave', 7, 'crystal', b.side()); b.mantas(3, 'power'); b.jellies(3); b.urchins(5, 'crystal'); b.dock('ice');
  b.say('Black ice'); b.rocks(20, 0.65, 11); b.jellies(3, 'power', 3); b.wasps('loop', 7, 'crystal', 0); b.nautilus(1, 'repair', 6); b.jellies(4, 'bigcrystal'); b.urchins(6, 'shield'); b.wasps('hook', 8, 'power', 0);
  b.mantas(3, 'crystal'); b.jellies(4, 'nova'); b.centipede(13, 'repair', b.side(), 16, 7); b.jellies(3, 'power');
  b.boss(champion({ title: 'Marglytta', heads: [{ kind: 'jelly', hp: 700, scale: 2.8 }], sway: 6, phases: [[hail(60, 6.2, 8), rings(18), brood('spore', 3)], [hail(52, 5.8, 9), whip(5), rings(22, 48), fan(5)]] }));
});
