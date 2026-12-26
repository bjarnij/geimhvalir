import { level } from '../waves.ts';
import { brood, champion, fan, ram, rings, spiral } from '../bosses.ts';
/** New: urchins. Shoot one too close and its spines find you. */
export default level({ id: 2, name: 'Beinagarður', meaning: 'The bone yard', line: 'Further out lie more carcasses than anyone has counted. Mines have grown between the ribs.', after: 'Every skull here faces the same way. They were all swimming from something.', theme: 'bone', zone: 'ribs', edge: 1.08 }, b => {
  b.say('Beinagarður'); b.urchins(3); b.urchins(4, 'power'); b.wasps('swoop', 6, 'crystal', b.side()); b.spores(5); b.urchins(5, 'repair');
  b.mantas(2, 'bigcrystal'); b.wasps('loop', 6, 'power', b.side()); b.zone('belt'); b.rocks(14, 0.9); b.polyps(2, 'crystal'); b.urchins(5); b.wasps('cross', 7, 'shield', b.side()); b.urchins(6, 'bigcrystal');
  b.nautilus(1, 'power', 9); b.spores(6, 'crystal'); b.dock('ribs');
  b.say('Deeper into the yard'); b.urchins(6, 'power', 2.5); b.wasps('swoop', 7, 'crystal', 0); b.mantas(3, 'repair'); b.centipede(12, 'bigcrystal', b.side(), 17, 5); b.urchins(5, undefined, 6); b.wasps('hook', 7, 'shield', b.side());
  b.urchins(7, 'nova', 2); b.mantas(2, 'crystal'); b.polyps(3, 'power'); b.urchins(6, 'repair'); b.wasps('loop', 7, 'power', 0);
  b.boss(champion({ title: 'Mother of spines', heads: [{ kind: 'urchin', hp: 560, scale: 2.9 }], sway: 5, phases: [[rings(16), brood('urchin', 3), ram()], [rings(20, 48), spiral(3, 10), brood('urchin', 4), fan(5)]] }));
});
