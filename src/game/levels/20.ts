import { level } from '../waves.ts';
import { hafgufa } from '../bosses.ts';

/** The last one. Shorter on the way in, and then Hafgufa. */
export default level({ id: 20, name: 'Hafgufa', meaning: 'The sea-steam', line: 'The oldest sagas knew it: a mouth so wide that whales swam in and took it for a bay.', after: 'The song reached the settlements before we did. Out past the last light, the whales are coming home.', theme: 'maw', zone: 'teeth', edge: 0.64 }, b => {
  b.say('Hafgufa'); const s = b.side(); b.wasps('weave', 15, 'power', 0); b.reapers(3, 'crystal', 6); b.gate(5 * s, 5.8, 11.5, 2); b.gate(-5 * s, 5.8, 11.5, 3); b.seers(3, 'repair', 8); b.crabs(6, 'power', 6); b.storm(14, 1.8, 3); b.ticks(34, 6, 'shield', 4); b.leeches(6, 'crystal', 5); b.lancers(6, 'power', 6); b.reapers(4, 'bigcrystal', 8);
  b.wraiths(6, 'repair', 6); b.broods(6, 'power', 7); b.dock('open');
  b.say('For all of them'); b.wasps('swoop', 16, 'power', 0); b.seers(4, 'repair', 8); b.reapers(4, 'shield', 7); b.crabs(6, 'power', 5); b.ticks(36, 6, 'nova', 5); b.lancers(6, 'power', 6); b.leeches(6, 'repair', 6);
  b.boss(hafgufa('Hafgufa'));
});
