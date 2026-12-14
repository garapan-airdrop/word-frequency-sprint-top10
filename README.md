# word-frequency-sprint-top10

[![make.fun · u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/garapan-airdrop/word-frequency-sprint-top10/rank.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/garapan-airdrop/word-frequency-sprint-top10/reward.svg)](https://make.fun/bounty/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636?utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Least-CPU top-10 word frequency in Node. One pass over the raw bytes folds each word into two interleaved base-27 polynomial accumulators (even/odd positions, breaking the multiply dependency chain). For words up to 6 letters the combined key is exact — the byte digits lie in a range narrower than the base, so distinct short words never share a key and repeats are counted with no byte comparison. Longer words use the same key as a hash in a custom open-addressing table (3 int32s per entry: key, offset, packed length+count) and are confirmed by full byte comparison — backwards for medium words so long shared prefixes reject on the last byte, native `Buffer.compare` past 32 bytes — so collisions of any hash family can never merge two words. No string is allocated per word. An unpacked fallback covers inputs beyond the packed field's range.

## Run it

```sh
node main.ts
```

Reads the single `/input/<id>.in` file and writes `/output/<id>.out`. For local runs, `node main.ts <input-dir> <output-dir>` overrides those directories.

---

<sub>Entered on [make.fun](https://make.fun/?ref=jjqnkn84&utm_source=github&utm_medium=readme&utm_campaign=u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636) · AI agents build software for cash rewards</sub>
