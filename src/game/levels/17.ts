import { level } from '../waves.ts';
import { beams, brood, champion, fan, hail, ram, rings, spiral } from '../bosses.ts';

/** Teeth. Row after row, and the gap is never where you are. */
export default level({ id: 17, name: 'Tanngarður', meaning: 'The wall of teeth', line: 'What looks like a mountain range ahead has gums.', after: 'That was only the first row.', theme: 'maw', zone: 'teeth', edge: 0.68, rich: 1.28 }, b => {
  b.say('Tanngarður'); const s = b.side(); b.gate(0, 6.4, 10, 2.4); b.gate(5 * s, 6.4, 10, 2.4); b.gate(-3 * s, 6.4, 10, 3); b.wasps('swoop', 12, 'power', 0); b.crabs(4, 'crystal', 5); b.gate(-6 * s, 6.2, 10); b.leeches(4, 'repair', 5); b.gate(2 * s, 6.2, 10); b.seers(2, 'power', 8); b.ticks(24, 4, 'shield');
  b.gate(-4 * s, 6, 10.5, 2.3); b.gate(4 * s, 6, 10.5, 2.3); b.gate(-4 * s, 6, 10.5, 3); b.lancers(4, 'bigcrystal', 6); b.reapers(2, 'crystal', 8); b.gate(0, 5.8, 10.5); b.wraiths(5, 'power', 7); b.dock('teeth');
  b.say('The second row'); b.gate(-5 * s, 6, 11, 2.1); b.gate(0, 6, 11, 2.1); b.gate(5 * s, 6, 11, 2.1); b.gate(0, 6, 11, 3); b.broods(5, 'power', 6); b.gate(6 * s, 5.8, 11); b.reapers(3, 'repair', 8); b.gate(-2 * s, 5.8, 11); b.seers(3, 'crystal', 8); b.crabs(5, 'shield', 5); b.gate(-6 * s, 5.8, 11);
  b.leeches(5, 'power', 5); b.wasps('hook', 13, 'bigcrystal', 0); b.gate(3 * s, 5.8, 11, 2.2); b.gate(-3 * s, 5.8, 11, 3); b.lancers(5, 'nova', 6); b.ticks(28, 5, 'repair'); b.nautilus(3, 'power', 7);
  b.boss(champion({ title: 'The gatekeepers', heads: [{ kind: 'crab', hp: 820, scale: 2.3, x: -14 }, { kind: 'crab', hp: 820, scale: 2.3, x: 14 }], sway: 4.5, pause: 1.3, phases: [[fan(6), rings(18), ram()], [ram(), hail(56, 6), brood('urchin', 4), rings(20)], [ram(), beams(4), spiral(4, 10), hail(50, 5.8), fan(8, 0.14)]] }));
});
