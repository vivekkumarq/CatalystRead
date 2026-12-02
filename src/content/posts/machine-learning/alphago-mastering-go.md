---
title: "AlphaGo: Search, Value, and Policy Networks in One Competitive Loop"
slug: "alphago-mastering-go"
description: "Silver et al. combined SL policy nets, a value net, RL self-play, and Monte Carlo tree search to beat a top human at Go. What to steal for decision systems that are not board games."
publishedAt: "2026-09-16"
category: "Machine Learning"
tags:
  - Machine Learning
  - Reinforcement Learning
  - Search
  - Research
sources:
  - title: "Mastering the game of Go with deep neural networks and tree search"
    author: "David Silver et al."
    publisher: "Nature 2016"
    url: "https://www.nature.com/articles/nature16961"
---

Go has so many possible moves at each turn that brute-force search looked hopeless.

AlphaGo, published in *Nature* in 2016 by Silver and colleagues, didn't "just learn the moves with deep learning". It combined several pieces:

1. A **policy network**, first trained on human games, to predict which move a strong player would make.
2. A **value network**, trained to predict who would win from a given position.
3. **Reinforcement learning through self-play**, to make the policy stronger than the human games it started from.
4. At match time, **Monte Carlo tree search (MCTS)**, guided by those networks. The policy decides which moves are worth exploring. The value network (plus quick "rollout" games, in that version) judges the positions at the end of each explored line.

The match against Lee Sedol demonstrated *search plus learned intuition*, not a single pass through a neural network.

AlphaGo Zero later dropped the human games entirely. But the 2016 paper is still the clearer engineering story of mixing imitation, value estimation and search. If all you remember is "AI beat Go", you'll be tempted to copy a policy network into a problem that actually needed the search tree.

## Search is what happens at decision time

The trained networks are fast rules of thumb. MCTS spends extra computation at decision time to clean up their mistakes.

That split is the idea worth borrowing for compilers, chip placement, theorem proving and some robotics: **learn a cheap prior, then search when a decision really matters**.

- If you can't search, for example because you must act within 10 ms with no simulator, you're in a different paper.
- If you *can* simulate, skipping search leaves performance on the table.

**Self-play needs the right kind of problem**: a closed game, where both players see everything, with a clear winner. Customer support isn't like that. Imitation plus a value estimate, without a faithful simulator, won't give you AlphaGo. The environment is the paper's unspoken eighth author.

## Several networks, several ways to fail

- The **human-trained policy** can copy human habits, mistakes included.
- **Reinforcement learning** can find stronger, but stranger, moves.
- The **value network** can be badly calibrated on rare board patterns.
- **MCTS settings**, like the number of simulations per move, act as a strength dial you pay for in GPUs.
- **Match conditions**, like the time control, are part of the system.

Quoting "superhuman" without saying how much search was used is marketing.

## An example outside games

Say you have a warehouse robot and a decent simulator.

1. Imitate human operators' movements, to get a starting policy.
2. Learn a value for "task completed before the timeout".
3. At key decision points, run a short search over a tree of high-level actions.

But if the simulator is wrong about friction, search will *amplify* that error. Invest in your model of the world as much as in the neural network. That's AlphaGo's real lesson for industry.

## Common mistakes

- **Serving only the policy network**, when the paper's strength came from MCTS.
- **Self-play in a badly specified environment**, where the agent learns to game the reward.
- **Relying on human examples forever**, so the agent can never beat the people it copied.
- **Ignoring test-time compute** when comparing against a system that searched 100,000 positions per move.

## How you evaluate is part of the strength

Ratings like Elo depend on the time control, the hardware, and whether the opponent also searches. A bot that only runs the policy network is a different system from the one in the *Nature* match.

When you apply this to your own problem, write the test-time compute budget into the requirements:

- a nightly batch job can afford 10,000 simulations,
- an interactive tool might afford 50.

Train the networks for the budget you'll actually run. Otherwise you'll tune them for a search that production has switched off.

Sample self-play logs the way you'd sample production traffic. The ugly games are where the value network is lying.

## What to take away

- Combine a learned policy, a learned value and search at decision time, when you have a simulator and a tree of discrete choices.
- Use human data to get started, not as a ceiling, if self-play is valid for your problem.
- Treat the search budget as a key performance dial.
- Don't try to "AlphaGo" a problem without a faithful model of the environment.
- Skip MCTS when you must choose an action in a single forward pass. Train that policy honestly for that constraint.
