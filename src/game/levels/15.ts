import { level } from '../waves.ts';
import { gnawer } from '../bosses.ts';

/** End of the third act: the last great whale, and an old enemy. */
export default level({ id: 15, name: 'Lyngbakur', meaning: 'The great whale', line: 'Sailors once took his back for an island. He is the last of the great ones, and the Gnawer has found him.', after: 'Lyngbakur is free. He is not swimming away. He is swimming back, to fight it.', theme: 'living', zone: 'flesh', edge: 0.79 }, b => {
  b.say('Lyngbakur'); b.leeches(3, 'power'); b.wasps('swoop', 12, 'crystal', 0); b.crabs(4, 'repair', 6); b.seers(2, 'power', 8); b.ticks(24, 5, 'shield'); b.gate(4 * b.side(), 6.4, 10); b.broods(4, 'bigcrystal', 6); b.lancers(4, 'crystal', 6); b.leeches(4, 'power', 5);
  b.wraiths(4, 'repair', 6); b.centipede(22, 'bigcrystal', b.side(), 14, 5); b.jellies(6, 'power'); b.seers(2, 'crystal', 8); b.dock('flesh');
  b.say('On his back'); b.crabs(5, 'power', 5); b.leeches(5, 'crystal', 5); b.storm(12, 2.2); b.wasps('hook', 13, 'repair', 0); b.seers(3, 'bigcrystal', 8); b.ticks(26, 5, 'shield'); b.lancers(5, 'power', 6); b.broods(4, 'crystal', 5); b.wraiths(5, 'repair', 6);
  b.nautilus(3, 'nova', 6); b.leeches(5, 'power', 5); b.crabs(5, 'crystal', 7);
  b.boss(gnawer('The Gnawer returns', 'Finish it', true));
});
