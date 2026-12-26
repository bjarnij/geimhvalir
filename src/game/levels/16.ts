import { level } from '../waves.ts';
import { brood, champion, fan, lance, ram, rings, spiral, whip } from '../bosses.ts';

/** New: reapers. When one shakes, leave the line it is in. */
export default level({ id: 16, name: 'Sláttur', meaning: 'The reaping', line: 'It has stopped waiting. The reapers come ahead of it, to clear the field.', after: 'We found where the reapers sharpen their blades. Whale bone, worn to dust.', theme: 'bone', zone: 'wreck', edge: 0.92 }, b => {
  b.say('Sláttur'); b.reapers(1, 'power', 8); b.wasps('swoop', 12, 'crystal', 0); b.ticks(22, 4, 'repair'); b.reapers(2, 'power', 9); b.leeches(4, 'crystal', 5); b.crabs(4, 'shield', 6); b.seers(2, 'bigcrystal', 8); b.reapers(2, 'repair', 7); b.lancers(4, 'power', 6);
  b.urchins(10, 'crystal'); b.reapers(3, 'bigcrystal', 11); b.dock('wreck');
  b.say('The field'); b.reapers(2, 'power', 5); b.wraiths(5, 'crystal', 6); b.broods(5, 'repair', 6); b.reapers(3, 'shield', 7); b.wasps('weave', 13, 'power', 0); b.seers(3, 'bigcrystal', 8); b.crabs(5, 'crystal', 5); b.reapers(3, 'repair', 8); b.ticks(28, 5, 'power');
  b.lancers(5, 'nova', 5); b.reapers(4, 'power', 12);
  b.boss(champion({ title: 'Sláttumaðurinn', heads: [{ kind: 'reaper', hp: 1450, scale: 2.4 }], sway: 7.5, pace: 0.85, pause: 0.8, phases: [[ram(), fan(7), ram(), rings(22)], [ram(), whip(4, 12), spiral(5, 10), brood('tick', 9)], [ram(), lance(2.6), ram(), fan(9, 0.13, 34), rings(28, 42)]] }));
});
