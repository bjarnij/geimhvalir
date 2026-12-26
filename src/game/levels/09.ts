import { level } from '../waves.ts';
import { brood, champion, fan, hail, rings, spiral, whip } from '../bosses.ts';

/** New: wraiths, and hardly any light to see them by. */
export default level({ id: 9, name: 'Myrkur', meaning: 'Darkness', line: 'Past the wreck the stars go out. Trust your lamp, and what glows.', after: 'It is not dark because the stars are gone. Something is in front of them.', theme: 'abyss', zone: 'open', dark: true, edge: 1.03 }, b => {
  b.say('Myrkur'); b.spores(7, 'power'); b.wraiths(1); b.wasps('swoop', 9, 'crystal', 0); b.wraiths(2, 'repair'); b.jellies(4, 'power'); b.ticks(16, 5, 'shield'); b.wraiths(2, 'bigcrystal'); b.lancers(2, 'crystal'); b.urchins(8, 'power');
  b.wraiths(3, 'repair', 8); b.crabs(3, 'crystal'); b.wasps('hook', 9, 'power', 0); b.wraiths(3, 'bigcrystal', 8); b.dock('ribs');
  b.say('No stars'); b.wraiths(3, 'power', 5); b.ticks(18, 5, 'crystal'); b.lancers(3, 'repair', 5); b.jellies(5, 'shield'); b.wraiths(4, 'bigcrystal', 7); b.wasps('weave', 10, 'power', 0); b.centipede(18, 'crystal', b.side(), 15, 6); b.wraiths(3, 'nova', 5);
  b.nautilus(2, 'repair', 6); b.crabs(3, 'power', 6); b.wraiths(4, 'crystal', 8);
  let gone = 0; b.boss(champion({ title: 'Skuggi', heads: [{ kind: 'wraith', hp: 900, scale: 2.7 }], sway: 8, pace: 0.8, each: (w, e, p) => { const u = w.time % (7 - p); gone = u < 1.1 ? Math.min(1, Math.sin((u / 1.1) * Math.PI) * 1.6) : 0; e.hidden = gone; }, phases: [[fan(5), rings(20), brood('spore', 4)], [whip(4), spiral(3), fan(7), rings(24)], [hail(50, 5.8), spiral(5), fan(9, 0.13, 40)]] }));
});
