import { level } from '../waves.ts';
import { beams, brood, champion, fan, gauntlet, hail, lance, ram, rings, spiral, whip } from '../bosses.ts';

/** Down the throat. Three guardians, one after the other. */
export default level({ id: 19, name: 'Kjafturinn', meaning: 'The maw', line: 'Lyngbakur holds the jaws open. He cannot hold them long. Go.', after: 'Nothing left between you and it.', theme: 'maw', zone: 'teeth', edge: 0.69 }, b => {
  b.say('Kjafturinn'); const s = b.side(); b.wind(3 * s); b.wasps('swoop', 14, 'power', 0); b.gate(4 * s, 6, 11); b.reapers(3, 'crystal', 7); b.seers(3, 'repair', 8); b.wind(-3.5 * s); b.ticks(30, 5, 'power'); b.gate(-5 * s, 5.8, 11, 2.2); b.gate(2 * s, 5.8, 11); b.crabs(5, 'shield', 6); b.storm(14, 2, 3); b.leeches(5, 'bigcrystal', 5); b.lancers(5, 'power', 6);
  b.wind(0); b.wraiths(5, 'repair', 6); b.broods(5, 'crystal', 6); b.centipede(24, 'power', s, 13, 7); b.dock('teeth');
  b.say('Down the throat'); b.gate(-4 * s, 5.8, 11.5, 2); b.gate(4 * s, 5.8, 11.5, 2); b.gate(-4 * s, 5.8, 11.5, 3); b.reapers(4, 'power', 7); b.seers(3, 'crystal', 7); b.wind(4 * s); b.ticks(34, 6, 'repair', 4); b.crabs(6, 'power', 6); b.storm(16, 1.9, 3); b.wasps('hook', 15, 'shield', 0); b.leeches(6, 'crystal', 5); b.wind(-4 * s); b.gate(5 * s, 5.8, 11.5);
  b.broods(6, 'repair', 6); b.lancers(6, 'power', 5); b.wind(0); b.reapers(4, 'nova', 8); b.wraiths(6, 'bigcrystal', 7); b.seers(3, 'power', 9);
  b.boss(gauntlet(
    champion({ title: 'The first guard', heads: [{ kind: 'wraith', hp: 640, scale: 2.5 }], sway: 8, pace: 0.8, phases: [[fan(7), rings(24)], [whip(4, 12), spiral(5), ram()]] }),
    champion({ title: 'The second guard', heads: [{ kind: 'reaper', hp: 720, scale: 2.3 }], sway: 8, pace: 0.9, pause: 0.7, phases: [[ram(), fan(8, 0.14)], [ram(), lance(2.6), rings(26, 44), brood('tick', 8)]] }),
    champion({ title: 'The last guard', heads: [{ kind: 'seer', hp: 860, scale: 2.7 }], sway: 6, phases: [[spiral(5), beams(4)], [hail(46, 5.6), spiral(6, 11, 0.2), beams(5, 85), rings(28, 42)]] })));
});
