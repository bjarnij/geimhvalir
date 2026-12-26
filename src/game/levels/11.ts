import { level } from '../waves.ts';
import { splitter } from '../bosses.ts';

/** New: leeches. Each splits in two, and each of those in two again. First living whale. */
export default level({ id: 11, name: 'Hjartsláttur', meaning: 'Heartbeat', line: 'One of them is alive. Fly close to her skin and burn off what is drinking her.', after: 'She turned her eye to look at us. Then she sang.', theme: 'living', zone: 'flesh', edge: 0.89 }, b => {
  b.say('Hjartsláttur'); b.leeches(1); b.leeches(2, 'power'); b.wasps('swoop', 10, 'crystal', 0); b.leeches(2, 'repair'); b.ticks(18, 4, 'power'); b.crabs(3, 'crystal', 6); b.leeches(3, 'bigcrystal'); b.jellies(5, 'shield'); b.lancers(3, 'power', 6);
  b.leeches(3, 'repair', 6); b.wasps('cross', 11, 'crystal', 0); b.wraiths(3, 'bigcrystal', 7); b.urchins(8, 'power'); b.dock('flesh');
  b.say('Under the skin'); b.leeches(3, 'power', 5); b.broods(3, 'crystal', 5); b.leeches(3, 'repair', 5); b.ticks(22, 5, 'shield'); b.nautilus(2, 'bigcrystal', 6); b.leeches(4, 'power', 6); b.wasps('weave', 11, 'crystal', 0); b.crabs(4, 'repair', 6); b.lancers(3, 'nova', 5);
  b.leeches(4, 'power', 5); b.centipede(20, 'crystal', b.side(), 15, 7);
  b.boss(splitter('Blóðsugan', 1000));
});
