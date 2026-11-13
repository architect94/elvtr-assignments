// priority.mjs — ZACH WRITES THIS FILE. It is the agent's judgment: which gap is worth closing first.
//
// priority_score(task, ctx) returns one number. Higher = do it sooner. The loop sorts by it, nothing else.
//
// What you are given
//   task  one entry from backlog.json:
//           player_impact  1-5  how much a player feels it when it is fixed
//           blocks_loop    true when the game cannot be played start to finish without it
//           effort         1-5  how much code it takes (1 = a line or two, 5 = a new system)
//           risk           1-5  how likely the change is to break something else
//           deps           ids of tasks that must be finished first (the loop already skips blocked tasks)
//   ctx   facts about right now:
//           daysLeft       whole days until the deadline (ctx.deadline)
//           done           Set of task ids that already pass their checks
//           attempts       { [taskId]: number } how many times the agent has already failed at it
//
// What the tests ask of it (npm run test:priority):
//   1. it returns a finite number for every task in backlog.json
//   2. same input, same output (no randomness, no clock)
//   3. all else equal, a task that blocks the loop scores higher than one that does not
//   4. all else equal, less effort never scores lower
//
// Everything else is your call. Questions worth answering in the README afterwards:
//   - Is a small sure fix worth more than a big important one when there are three days left?
//   - Should a task the agent has already failed twice sink, or stay on top until it is done?
//   - Is risk a penalty you subtract, or a multiplier that shrinks everything?

export function priority_score(task, ctx) {
  // TODO(Zach): replace this line with your formula.
  throw new Error("priority_score is not written yet. Open agent/priority.mjs.");
}
