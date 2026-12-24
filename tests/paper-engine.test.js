import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULTS,
  calculateSma,
  createPaperSession,
  generateDemoPrices,
  runBacktest,
} from "../src/paper-engine.js";

test("demo prices are deterministic and positive", () => {
  const first = generateDemoPrices("SPY", 60);
  const second = generateDemoPrices("SPY", 60);
  assert.deepEqual(first, second);
  assert.equal(first.length, 60);
  assert.ok(first.every((price) => Number.isFinite(price) && price > 0));
});

test("SMA returns null until it has a full window", () => {
  assert.equal(calculateSma([1, 2], 3), null);
  assert.equal(calculateSma([1, 2, 3], 3), 2);
});

test("paper session uses only its configured cash and synthetic prices", () => {
  const session = createPaperSession("SPY", DEFAULTS);
  assert.equal(session.currentDay, 90);
  assert.equal(session.prices.length, 90);
  assert.ok(session.cash >= 0);
  assert.ok(session.shares >= 0);
  const equity = session.cash + session.shares * session.currentPrice;
  assert.ok(session.shares * session.currentPrice <= equity * (DEFAULTS.maxPositionPct / 100) + 1e-6);
});

test("backtest reports finite results and honors its session count", () => {
  const result = runBacktest("QQQ", DEFAULTS, 180);
  assert.equal(result.currentDay, 180);
  assert.ok(Number.isFinite(result.finalEquity));
  assert.ok(Number.isFinite(result.totalReturnPct));
  assert.ok(result.maxDrawdownPct >= 0);
  assert.ok(result.cash >= 0);
});
