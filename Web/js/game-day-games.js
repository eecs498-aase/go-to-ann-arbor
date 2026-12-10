// Michigan's home games of the 2026 season, for Game Day (game-day.js): what really happened, score by score.
// From Wikipedia's "2026 Michigan Wolverines football team" (its game summaries; final scores also matched against
// the published schedules). `at` is the kickoff in Ann Arbor, `sky` the look that suits it (main.js selectTime).
// A play: [quarter (5 and up: overtimes), seconds left on its clock, who scored ('M' Michigan, 'O' the other team),
// Michigan's points after it, the other team's, what happened].
const c = (m, s) => m * 60 + s;
export const GAMES = [
  { id: 'wmu', date: '2026-09-05', at: '7:30 PM', sky: 'twilight', name: 'Western Michigan', abbr: 'WMU', rank: 0, plays: [
    [1, c(9, 40), 'M', 7, 0, 'Underwood 1-yard run'],
    [1, c(5, 17), 'O', 7, 3, 'Kelly 52-yard field goal'],
    [2, 0, 'O', 7, 6, 'Kelly 45-yard field goal'],
    [4, c(10, 25), 'O', 7, 9, 'Kelly 39-yard field goal'],
    [4, 35, 'O', 7, 12, 'Kelly 33-yard field goal'],
    [4, 0, 'M', 13, 12, 'HAIL MARY! Underwood to Buchanan, 47 yards']] },
  { id: 'oklahoma', date: '2026-09-12', at: '12:00 PM', sky: 'midday', name: 'Oklahoma', abbr: 'OU', rank: 11, plays: [
    [1, 47, 'M', 7, 0, 'Underwood 38-yard run'],
    [2, c(2, 28), 'M', 10, 0, 'Butkowski 40-yard field goal'],
    [3, c(8, 30), 'O', 10, 7, 'Mateer to Alleyne, 22 yards'],
    [4, c(11, 49), 'O', 10, 10, 'Sandell 34-yard field goal'],
    [4, c(7, 53), 'M', 17, 10, 'Marshall 1-yard run']] },
  { id: 'utep', date: '2026-09-19', at: '3:30 PM', sky: 'midday', name: 'UTEP', abbr: 'UTEP', rank: 0, plays: [
    [1, c(6, 51), 'O', 0, 7, 'Colson to Cheeks, 45 yards'],
    [2, c(10, 34), 'M', 7, 7, 'Hiter 6-yard run'],
    [2, c(5, 58), 'O', 7, 14, 'Colson to Sperling, 18 yards'],
    [2, c(1, 31), 'M', 14, 14, 'Underwood to Buchanan, 21 yards'],
    [2, 0, 'M', 17, 14, 'Butkowski 49-yard field goal'],
    [3, c(10, 3), 'M', 24, 14, 'Marshall 6-yard run'],
    [3, c(5, 25), 'M', 31, 14, 'Hiter 8-yard run'],
    [3, c(1, 18), 'M', 38, 14, 'Underwood to Marsh, 34 yards'],
    [3, 0, 'M', 45, 14, 'Lea\'ea interception return, 9 yards'],
    [4, c(8, 11), 'O', 45, 17, 'Arreola 39-yard field goal'],
    [4, c(3, 44), 'M', 52, 17, 'Carr to Moa, 19 yards']] },
  { id: 'iowa', date: '2026-09-26', at: '3:30 PM', sky: 'midday', name: 'Iowa', abbr: 'IOWA', rank: 17, plays: [
    [1, c(1, 58), 'M', 7, 0, 'Underwood to Buchanan, 21 yards'],
    [1, c(1, 44), 'O', 7, 7, 'Jackson kickoff return, 99 yards'],
    [2, c(12, 58), 'M', 10, 7, 'Butkowski 41-yard field goal'],
    [3, c(1, 29), 'M', 13, 7, 'Butkowski 22-yard field goal'],
    [4, c(14, 2), 'O', 13, 14, 'Brown to Vander Zee, 16 yards'],
    [4, c(11, 59), 'M', 19, 14, 'Underwood to Buchanan, 49 yards'],
    [4, 0, 'O', 19, 20, 'Brown to Vander Zee, 16 yards, as time ran out']] },
  { id: 'pennstate', date: '2026-10-17', at: '3:30 PM', sky: 'midday', name: 'Penn State', abbr: 'PSU', rank: 0, note: 'Homecoming', plays: [
    [1, c(5, 58), 'O', 0, 3, 'Barker 24-yard field goal'],
    [3, c(11, 58), 'M', 7, 3, 'Kuzdzal 43-yard run'],
    [3, c(2, 14), 'M', 14, 3, 'Marshall 1-yard run'],
    [4, c(11, 40), 'O', 14, 11, 'Hansen 2-yard run, two-point pass good'],
    [4, c(2, 58), 'M', 21, 11, 'Carr 12-yard run'],
    [4, c(1, 11), 'O', 21, 18, 'Becht to Sowell, 24 yards']] },
  { id: 'indiana', date: '2026-10-24', at: '12:00 PM', sky: 'midday', name: 'Indiana', abbr: 'IU', rank: 6, plays: [
    [1, c(3, 44), 'O', 0, 3, 'Radicic 24-yard field goal'],
    [2, c(9, 31), 'O', 0, 6, 'Radicic 34-yard field goal'],
    [3, c(2, 22), 'M', 3, 6, 'Butkowski 29-yard field goal'],
    [4, 0, 'M', 6, 6, 'Butkowski 26-yard field goal, as time ran out'],
    [5, 0, 'O', 6, 13, 'Hoover 4-yard run']] },
  { id: 'msu', date: '2026-11-07', at: '7:30 PM', sky: 'midnight', name: 'Michigan State', abbr: 'MSU', rank: 0, note: 'Paul Bunyan Trophy', plays: [
    [2, c(1, 33), 'O', 0, 3, 'Boyd 21-yard field goal'],
    [2, 5, 'O', 0, 6, 'Boyd 37-yard field goal'],
    [3, c(2, 12), 'O', 0, 9, 'Boyd 38-yard field goal'],
    [4, c(5, 4), 'O', 0, 12, 'Boyd 24-yard field goal'],
    [4, c(4, 9), 'O', 0, 15, 'Boyd 49-yard field goal'],
    [4, c(1, 35), 'M', 6, 15, 'Hiter 1-yard run']] },
  { id: 'ucla', date: '2026-11-21', at: '3:30 PM', sky: 'golden', name: 'UCLA', abbr: 'UCLA', rank: 4, plays: [
    [2, c(3, 8), 'M', 3, 0, 'Baggett 46-yard field goal'],
    [2, 0, 'O', 3, 3, 'Bhaghani 44-yard field goal'],
    [4, c(12, 55), 'M', 10, 3, 'Underwood to Bonner, 6 yards'],
    [4, 10, 'O', 10, 10, 'Woods to Loftin, 1 yard'],
    [5, 0, 'O', 10, 13, 'Bhaghani 38-yard field goal'],
    [5, 0, 'M', 13, 13, 'Baggett 29-yard field goal'],
    [6, 0, 'M', 16, 13, 'Baggett 52-yard field goal'],
    [6, 0, 'O', 16, 16, 'Bhaghani 38-yard field goal'],
    [7, 0, 'M', 18, 16, 'Underwood to Hoffman, the two-point try']] }
];

// The game played in short: a quarter is QUARTER seconds of real time, each overtime score OVERTIME more.
export const QUARTER = 90, OVERTIME = 14, HALF = QUARTER * 2;
export function timeline(game) {
  let ot = 0;
  const plays = game.plays.map(([q, left, who, us, them, what]) =>
    ({ q, who, us, them, what, t: q <= 4 ? (q - 1 + 1 - left / 900) * QUARTER : QUARTER * 4 + OVERTIME * ++ot }));
  return { plays, end: ot ? QUARTER * 4 + OVERTIME * ot + 1 : QUARTER * 4 + 1 };
}
// how it stands `t` seconds in: { us, them, label, last } (the score, the clock's words, the latest score)
export function standing(game, t) {
  const tl = timeline(game);
  let us = 0, them = 0, last = null;
  for (const p of tl.plays) if (p.t <= t) { us = p.us; them = p.them; last = p; }
  let label;
  if (t >= tl.end) label = tl.plays.at(-1).q > 4 ? `Final/${tl.plays.at(-1).q - 4 > 1 ? tl.plays.at(-1).q - 4 : ''}OT` : 'Final';
  else if (t > QUARTER * 4) label = 'Overtime';
  else {
    const q = Math.min(3, Math.floor(t / QUARTER)), s = Math.ceil((1 - (t - q * QUARTER) / QUARTER) * 900);
    label = `Q${q + 1} ${Math.floor(s / 60)}:${String(Math.max(0, s) % 60).padStart(2, '0')}`;
  }
  return { us, them, label, last, over: t >= tl.end };
}
export const won = (game) => { const p = game.plays.at(-1); return p[3] > p[4]; };
