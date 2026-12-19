const assert = require("node:assert/strict");
const M = require("../core.js"),
  Market = require("../market.js");
const state = M.fresh();
const raw = JSON.stringify(state, null, 2);
const data = new Map([[M.STORAGE.current, raw]]);
const storage = {
  getItem: (k) => data.get(k) ?? null,
  setItem: (k, v) => data.set(k, v),
};
assert.throws(() =>
  M.load(
    {
      ...storage,
      setItem() {
        throw Error("quota");
      },
    },
    true,
  ),
);
assert.equal(data.get(M.STORAGE.current), raw);
assert.deepEqual(M.load(storage, true).state, state);
assert.equal(data.get(M.STORAGE.beforeMarket), raw);
state.market = Market.fresh();
state.market.lanes[2].step = 1;
assert.deepEqual(M.importSave(storage, M.exportSave(state), state), state);
assert.deepEqual(M.load(storage, true).state, state);
assert.equal(data.get(M.STORAGE.beforeMarket), raw);
for (const invalid of [-1, 1.2, 5, "1", null]) {
  const copy = structuredClone(state);
  copy.market.lanes[2].step = invalid;
  assert.throws(() => M.validate(copy));
}
for (const t of ["1,", "-1", "1.234", "0,001", "1e2", "", "1,5.1"])
  assert.equal(Market.parse(t, "€"), null);
for (const t of ["5,5", "5.50", "05,50"])
  assert.equal(Market.parse(t, "€"), 550);
assert.equal(Market.parse("1000,00", "€"), 100000);
assert.equal(Market.parse("1000", ""), 1000);
for (let done = 0; done < 5000; done++) {
  const lane = { done, seed: 1234 };
  for (const i of [0, 1]) {
    const q = Market.question(i, lane),
      s = q.steps[0];
    const [a, op, b] = q.text.replaceAll(" €", "").split(" ");
    const x = Market.parse(a, s.unit),
      y = Market.parse(b, s.unit);
    assert.equal(s.answer, op === "+" ? x + y : x - y);
    assert(
      Math.max(x, y, s.answer) <= (i ? 100000 : 1000) &&
        Math.min(x, y, s.answer) >= 0,
    );
  }
  const q = Market.question(2, lane);
  const [a, b, c, d] = q.steps.map((s) => s.answer);
  const prices = Array.from(q.text.matchAll(/(\d+,\d\d) €/g), (m) =>
    Market.parse(m[1], "€"),
  );
  const counts = Array.from(
    q.text.matchAll(/(\d+) (?:Bücher|Spiele|Brötchen|Brezeln)/g),
    (m) => Number(m[1]),
  );
  switch (done % 5) {
    case 0:
      assert.equal(
        c,
        prices.reduce((x, y) => x + y),
      );
      break;
    case 1:
    case 2:
      assert.equal(a, counts[0] * prices[0]);
      assert.equal(b, counts[1] * prices[1]);
      assert.equal(c, a + b);
      assert.equal(d, done % 5 === 1 ? prices[2] - c : c >= prices[2]);
      break;
    case 3:
      assert.equal(a, counts[0] * prices[1]);
      assert.equal(a + b, prices[0]);
      assert.equal(c * counts[1], b);
      break;
    case 4:
      assert.equal(b, a * prices[1]);
      assert.equal(c, 1000 - b);
      assert(c >= 0 && c < prices[1]);
      assert.equal(d, c >= prices[2]);
  }
}
console.log(
  "PASS: 15000 generated tasks, exact cents, backup, import, validation",
);
