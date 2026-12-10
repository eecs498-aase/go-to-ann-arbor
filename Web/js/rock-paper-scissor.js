const ROUND_DURATION_MS = 5000;
const BEATS = { rock: 'scissor', paper: 'rock', scissor: 'paper' };
const MOVES = Object.keys(BEATS);

export class RockPaperScissor {
  constructor(random) {
    this.random = random;
    this.round = null;
  }

  start(opponent, now) {
    if (!opponent || this.round) return false;
    this.round = { phase: 'playing', opponent, choice: null, deadline: now + ROUND_DURATION_MS };
    return true;
  }

  select(move, now) {
    const round = this.round;
    if (round?.phase !== 'playing' || now >= round.deadline || round.choice !== null || !Object.hasOwn(BEATS, move)) return false;
    round.choice = move;
    return true;
  }

  update(now) {
    const round = this.round;
    if (round?.phase !== 'playing' || now < round.deadline) return round;
    if (round.choice === null) {
      this.round = null;
      return null;
    }
    const npcMove = MOVES[Math.floor(this.random() * MOVES.length)];
    if (round.choice === npcMove) round.result = 'tie';
    else if (BEATS[round.choice] === npcMove) round.result = 'You win';
    else round.result = 'You lose';
    round.phase = 'result';
    return round;
  }
}
