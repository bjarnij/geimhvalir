import { level } from '../waves.ts';
import { brood, champion, fan, hail, rings, spiral } from '../bosses.ts';
/** New: the current. It pushes you, so you have to fly against it to stand still. */
export default level({ id: 7, name: 'Svelgur', meaning: 'The maelstrom', line: 'Where the great ones dived together, space itself still turns. Hold your course.', after: 'The whirl was not made by whales. Something breathed in here.', theme: 'storm', zone: 'belt', edge: 0.82 }, b => {
  b.say('Svelgur'); const s = b.side(); b.rocks(50, 0.55, 11); b.spores(6, 'power'); b.wind(3.2 * s); b.wasps('cross', 9, 'crystal', s); b.urchins(6); b.mantas(3, 'repair'); b.wind(-3.6 * s); b.jellies(3, 'power'); b.wasps('swoop', 9, 'shield', -s);
  b.ticks(14, 5, 'crystal'); b.wind(4 * s); b.crabs(2, 'bigcrystal'); b.polyps(4, 'power'); b.wind(-4 * s); b.wasps('weave', 9, 'repair', 0); b.urchins(7, 'crystal'); b.wind(0); b.nautilus(2, 'power', 8); b.dock('belt');
  b.say('The eye wall'); b.rocks(60, 0.42, 13); b.wind(4.4 * s); b.wasps('loop', 9, 'power', 0); b.jellies(4, 'crystal'); b.wind(-4.6 * s); b.ticks(18, 5, 'repair'); b.crabs(3, 'bigcrystal', 6); b.wind(5 * s); b.urchins(8, 'shield'); b.mantas(4, 'power');
  b.wind(-5 * s); b.wasps('hook', 9, 'crystal', 0); b.centipede(17, 'nova', s, 15, 6); b.broods(2, 'repair', 5); b.wind(3 * s); b.jellies(4, 'power');
  b.boss(champion({ title: 'The spiral', heads: [{ kind: 'nautilus', hp: 1100, scale: 2.3 }], sway: 5, each: (w, _, p) => { w.wind = Math.sin(w.time * 0.45) * (2.6 + p); }, phases: [[spiral(3), rings(20), fan(5)], [spiral(4, 9, -0.27), hail(56, 6.2), brood('spore', 5)], [spiral(5, 10, 0.21), rings(24, 44), fan(7)]] }));
});
