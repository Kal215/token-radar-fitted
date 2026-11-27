# token-radar-fitted

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/Kal215/token-radar-fitted/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/Kal215/token-radar-fitted/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

A token-launch radar with a fitted implied-value model: every multiplier is calibrated from live protocols' TVL→market-cap ratios (per category), plus exponential growth momentum, saturating maturity, chain breadth and a momentum–age coupling term. The dashboard recomputes each row's implied value in the browser and reports whether it matches board.json.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node --experimental-strip-types main.ts --input /home/opc/radar-input/snapshot.json
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=gy7fvdf4&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>