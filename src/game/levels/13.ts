import { level } from '../waves.ts';
import { beams, brood, champion, fan, hail, rings, spiral } from '../bosses.ts';

/** New: seers. Eyes that wind their fire around you. */
export default level({ id: 13, name: 'Augað', meaning: 'The eye', line: 'It knows about us now. It has sent its eyes to look.', after: 'When the great eye closed, for one second, every creature stopped.', theme: 'gold', zone: 'open', edge: 1.15 }, b => {
  b.say('Augað'); b.wasps('swoop', 11, 'power', 0); b.seers(1, 'crystal', 8); b.ticks(18, 4); b.leeches(3, 'repair'); b.seers(1, 'power', 6); b.urchins(9, 'crystal'); b.wraiths(3, 'shield', 6); b.seers(2, 'bigcrystal', 10); b.wasps('weave', 11, 'power', 0);
  b.crabs(4, 'repair', 6); b.lancers(3, 'crystal', 6); b.seers(2, 'power', 9); b.dock('belt');
  b.say('Watched'); b.rocks(50, 0.6, 12); b.seers(2, 'power', 7); b.jellies(5, 'crystal'); b.broods(4, 'repair', 6); b.ticks(24, 5, 'shield'); b.seers(2, 'bigcrystal', 7); b.lancers(4, 'power', 5); b.wasps('hook', 12, 'crystal', 0); b.wraiths(4, 'repair', 6);
  b.crabs(4, 'nova', 5); b.seers(3, 'power', 10); b.leeches(4, 'crystal', 5);
  b.boss(champion({ title: 'Augað', heads: [{ kind: 'seer', hp: 1300, scale: 2.7 }], sway: 5, phases: [[spiral(4), fan(7), rings(22)], [spiral(5, 10, -0.24), beams(3), brood('tick', 8)], [hail(48, 5.6), spiral(6, 11, 0.19), rings(28, 44), fan(9, 0.13, 36)]] }));
});
