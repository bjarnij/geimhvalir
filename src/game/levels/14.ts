import { level } from '../waves.ts';
import { beams, brood, champion, fan, lance, ram, rings, whip } from '../bosses.ts';

/** New: lightning, and the current is back. */
export default level({ id: 14, name: 'Þrumur', meaning: 'Thunder', line: 'The pod is running through a storm older than the settlements. Stay with them.', after: 'Eleven whales came out on the other side. Eleven!', theme: 'storm', zone: 'open', edge: 0.88 }, b => {
  b.say('Þrumur'); const s = b.side(); b.storm(12, 2.6, 1); b.wasps('swoop', 11, 'power', 0); b.jellies(4, 'crystal'); b.wind(3.5 * s); b.ticks(18, 4, 'repair'); b.storm(14, 2.4); b.mantas(5, 'power'); b.urchins(8, 'crystal'); b.wind(0); b.seers(1, 'shield', 7);
  b.storm(16, 2.2); b.lancers(3, 'bigcrystal', 5); b.wasps('cross', 12, 'power', 0); b.leeches(3, 'repair'); b.crabs(3, 'crystal', 5); b.wind(-4 * s); b.storm(10, 2); b.wraiths(4, 'power', 8); b.wind(0); b.dock('open');
  b.say('The eye passes'); b.storm(22, 2, 3); b.ticks(24, 5, 'power'); b.crabs(4, 'crystal', 5); b.wasps('loop', 12, 'repair', 0); b.wind(4.5 * s); b.jellies(6, 'shield'); b.seers(2, 'bigcrystal', 8); b.wind(-4.5 * s); b.storm(18, 1.9, 3); b.nautilus(3, 'power', 6); b.leeches(4, 'crystal', 5);
  b.wind(0); b.centipede(22, 'nova', s, 14, 5); b.storm(14, 1.8, 3); b.lancers(4, 'repair', 6); b.wasps('weave', 12, 'power', 0);
  b.boss(champion({ title: 'Þrumuskatan', heads: [{ kind: 'manta', hp: 1480, scale: 3.4 }], sway: 7, pace: 0.7, phases: [[beams(3), fan(7), ram()], [beams(4, 80), whip(4, 11), rings(24), ram()], [lance(3), beams(5, 85), brood('wasp', 8), rings(28, 42)]] }));
});
