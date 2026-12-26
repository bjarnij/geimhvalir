import { level } from '../waves.ts';
import { brood, champion, fan, ram, rings, spiral, whip } from '../bosses.ts';

/** New: crabs. Their shells turn everything until they open to fire. */
export default level({ id: 6, name: 'Blóðslóð', meaning: 'The blood trail', line: 'Behind the queen a red trail leads inwards, along the road the whales used to take.', after: 'The blood is still warm. We are catching up.', theme: 'blood', zone: 'belt', edge: 0.95 }, b => {
  b.say('Blóðslóð'); b.rocks(24, 0.7, 10); b.wasps('swoop', 8, 'power', 0); b.crabs(1, 'crystal'); b.urchins(6); b.crabs(2, 'repair'); b.wasps('cross', 9, 'power', b.side()); b.jellies(4, 'bigcrystal'); b.ticks(14, 4, 'shield');
  b.crabs(2, 'power'); b.mantas(4, 'crystal'); b.wasps('hook', 8, 'repair', 0); b.crabs(3, 'bigcrystal', 9); b.dock('ribs');
  b.say('Fresh bones'); b.ticks(16, 4, 'power'); b.crabs(2, 'crystal', 4); b.wasps('loop', 9, 'shield', 0); b.broods(2, 'repair', 5); b.centipede(16, 'power', b.side(), 15, 6); b.crabs(3, 'bigcrystal', 6); b.urchins(7, 'nova', 3);
  b.nautilus(2, 'power', 8); b.jellies(4, 'crystal'); b.crabs(3, 'repair', 8);
  b.boss(champion({ title: 'Ironback', heads: [{ kind: 'crab', hp: 860, scale: 2.4 }], sway: 6.5, pace: 0.65, each: (w, e, p) => { e.guard = !p && Math.sin(w.time * 1.5) > 0.35 ? 0.9 : 0; }, phases: [[fan(5), rings(18), ram()], [ram(), whip(4, 11), brood('urchin', 4), rings(22, 46)], [spiral(4), ram(), fan(8, 0.14, 40)]] }));
});
