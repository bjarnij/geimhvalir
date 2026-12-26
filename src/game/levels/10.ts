import { level } from '../waves.ts';
import { beams, brood, champion, fan, hail, ram, rings, spiral, whip } from '../bosses.ts';

/** End of the second act: two of everything, two at a time. */
export default level({ id: 10, name: 'Tvíburar', meaning: 'The twins', line: 'Two hunters guard the pass where the whale road narrows. They have never been seen apart.', after: 'Beyond the pass, a sound. Slow, and very deep. A heartbeat.', theme: 'ember', zone: 'ribs', edge: 0.9 }, b => {
  b.say('Tvíburar'); b.wasps('swoop', 10, 'power', 0); b.crabs(2, 'crystal', 5); b.lancers(2, 'repair', 5); b.nautilus(2, 'power', 7); b.wraiths(2, 'bigcrystal'); b.ticks(18, 4, 'shield'); b.wasps('hook', 10, 'crystal', 0); b.mantas(4, 'power', 4); b.broods(2, 'repair', 6);
  b.centipede(16, 'bigcrystal', 1, 15, 2.5); b.centipede(16, 'power', -1, 15, 10); b.dock('ribs');
  b.say('The pass'); b.crabs(4, 'power', 6); b.wraiths(4, 'crystal', 5); b.lancers(4, 'repair', 6); b.wasps('loop', 11, 'shield', 0); b.urchins(9, 'power', 3); b.jellies(5, 'bigcrystal'); b.nautilus(2, 'crystal', 5); b.ticks(20, 5, 'nova'); b.broods(4, 'repair', 7);
  b.wasps('weave', 11, 'power', 0); b.crabs(3, 'crystal', 3); b.lancers(3, 'power', 8);
  b.boss(champion({ title: 'Tvíburar', heads: [{ kind: 'manta', hp: 760, scale: 2.5, x: -14 }, { kind: 'manta', hp: 760, scale: 2.5, x: 14 }], sway: 4, pace: 0.55, pause: 1.5, phases: [[fan(5), ram(), rings(14)], [ram(), whip(6), brood('wasp', 4), rings(16)], [ram(), spiral(3, 10), hail(64, 6.4), beams(2), fan(6)]] }));
});
