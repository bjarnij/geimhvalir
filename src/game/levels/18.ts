import { level } from '../waves.ts';
import { beams, brood, champion, fan, hail, ram, rings, spiral, whip } from '../bosses.ts';

/** The brood chambers: more of everything than ever, all at once. */
export default level({ id: 18, name: 'Hrognin', meaning: 'The roe', line: 'So this is where they come from. A thousand eggs, and every one is facing the settlements.', after: 'The chambers are burning. For the first time, it screamed.', theme: 'toxic', zone: 'nest', edge: 1.09 }, b => {
  b.say('Hrognin'); b.ticks(30, 6, 'power'); b.broods(4, 'crystal', 5); b.urchins(10, 'repair', 3); b.ticks(26, 5, 'power'); b.broods(5, 'shield', 6); b.wasps('swoop', 14, 'crystal', 0); b.leeches(5, 'power', 5); b.jellies(6, 'repair', 4); b.reapers(3, 'bigcrystal', 7); b.broods(5, 'power', 5); b.ticks(30, 6, 'crystal'); b.seers(3, 'repair', 10); b.dock('nest');
  b.say('Burn it all'); b.ticks(34, 6, 'power', 3); b.broods(5, 'crystal', 5); b.crabs(5, 'repair', 5); b.wasps('weave', 14, 'shield', 0); b.leeches(5, 'power', 4); b.ticks(30, 5, 'bigcrystal', 3); b.wraiths(5, 'crystal', 5); b.broods(5, 'repair', 5); b.reapers(4, 'power', 8); b.lancers(5, 'nova', 5); b.urchins(11, 'crystal', 3);
  b.ticks(36, 7, 'power', 4); b.seers(3, 'repair', 9); b.centipede(24, 'bigcrystal', b.side(), 13, 6);
  b.boss(champion({ title: 'The crowned queen', heads: [{ kind: 'queen', hp: 1750, scale: 1.25 }], sway: 7, pace: 0.7, pause: 0.8, phases: [[brood('tick', 9), fan(7), ram(), whip(4)], [spiral(5), brood('wasp', 9), ram(), hail(52, 5.8)], [hail(46, 5.6), beams(4), ram(), spiral(6, 11, 0.2), brood('urchin', 5), rings(28, 42)]] }));
});
