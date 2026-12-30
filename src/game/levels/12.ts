import { level } from '../waves.ts';
import { worm } from '../bosses.ts';

/** Inside the great veins: narrow, crowded, with walls to thread. */
export default level({ id: 12, name: 'Æðar', meaning: 'Veins', line: 'Her song points inwards. To reach the thing in her blood, you follow the blood.', after: 'The song is a warning. It has names in it. Hundreds.', theme: 'blood', zone: 'flesh', edge: 0.74 }, b => {
  b.say('Æðar'); b.gate(0, 7.5); b.wasps('swoop', 10, 'power', 0); b.gate(5 * b.side(), 7); b.leeches(3, 'crystal'); b.ticks(18, 4); b.gate(-4, 6.8, 9, 2.4); b.gate(4, 6.8, 9, 3); b.crabs(3, 'repair'); b.jellies(5, 'power'); b.centipede(18, 'bigcrystal', 1, 15, 6);
  b.gate(6 * b.side(), 6.5); b.wraiths(3, 'shield', 6); b.lancers(3, 'crystal', 6); b.leeches(4, 'power', 6); b.dock('flesh');
  b.say('Against the pulse'); b.gate(-5, 6.6, 9.5, 2.2); b.gate(0, 6.6, 9.5, 2.2); b.gate(5, 6.6, 9.5, 3); b.broods(4, 'power', 6); b.ticks(22, 5, 'crystal'); b.crabs(4, 'repair', 5); b.centipede(20, 'power', 1, 14, 3); b.centipede(20, 'bigcrystal', -1, 14, 8); b.gate(6 * b.side(), 6.2, 9.5);
  b.leeches(4, 'shield', 5); b.nautilus(3, 'crystal', 7); b.lancers(4, 'nova', 6); b.wasps('hook', 12, 'power', 0); b.gate(3 * b.side(), 6.2, 10); b.jellies(5, 'repair');
  b.boss(worm('Ormur', 30, 480));
});
