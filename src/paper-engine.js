export const DEFAULTS = Object.freeze({
  startingCash: 25_000,
  maxPositionPct: 10,
  dailyLossLimitPct: 3,
  commissionBps: 10,
});

const FAST_WINDOW = 10;
const SLOW_WINDOW = 30;
const REPLAY_LENGTH = 90;

function hashSymbol(symbol) {
  return [...symbol].reduce((hash, character) => ((hash * 31) + character.charCodeAt(0)) >>> 0, 2166136261);
}

function randomFor(symbolSeed, day) {
  let value = (symbolSeed + Math.imul(day + 1, 0x6d2b79f5)) >>> 0;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
}

function nextPrice(symbol, previousPrice, day) {
  const noise = (randomFor(hashSymbol(symbol), day) - 0.5) * 0.035;
  const gentleTrend = Math.sin(day / 13) * 0.001;
  return Math.max(1, previousPrice * (1 + noise + gentleTrend));
}

export function generateDemoPrices(symbol, count) {
  if (!Number.isInteger(count) || count < 1) {
    throw new RangeError("Price count must be a positive integer.");
  }

  const prices = [100 + (hashSymbol(symbol) % 80)];
  for (let day = 1; day < count; day += 1) {
    prices.push(nextPrice(symbol, prices.at(-1), day));
  }
  return prices;
}

export function calculateSma(prices, window) {
  if (!Number.isInteger(window) || window < 1 || prices.length < window) {
    return null;
  }
  const recent = prices.slice(-window);
  return recent.reduce((total, price) => total + price, 0) / window;
}

function equityOf(session) {
  return session.cash + (session.shares * session.currentPrice);
}

function processBar(session, close, config) {
  if (!Number.isFinite(close) || close <= 0) {
    throw new RangeError("Simulated price must be a positive finite number.");
  }
  if (session.halted) return session;

  const priorEquity = equityOf(session);
  const priorPrices = session.prices;
  const priorFast = calculateSma(priorPrices, FAST_WINDOW);
  const priorSlow = calculateSma(priorPrices, SLOW_WINDOW);
  session.prices = [...priorPrices, close];
  session.currentPrice = close;
  session.currentDay += 1;

  const equity = equityOf(session);
  const dayReturn = priorEquity > 0 ? (equity - priorEquity) / priorEquity : 0;
  session.equityHistory.push({ day: session.currentDay, value: equity });

  if (dayReturn <= -(config.dailyLossLimitPct / 100)) {
    session.halted = true;
    session.haltReason = `Daily loss stop reached (${(dayReturn * 100).toFixed(2)}%).`;
    return session;
  }

  const fast = calculateSma(session.prices, FAST_WINDOW);
  const slow = calculateSma(session.prices, SLOW_WINDOW);
  if (fast === null || slow === null || priorFast === null || priorSlow === null) {
    return session;
  }

  const feeRate = config.commissionBps / 10_000;
  if (fast > slow && session.shares === 0) {
    const positionCap = equity * (config.maxPositionPct / 100);
    const spend = Math.min(session.cash, positionCap);
    const quantity = spend / (close * (1 + feeRate));
    if (quantity > 0) {
      const notional = quantity * close;
      const commission = notional * feeRate;
      session.cash -= notional + commission;
      session.shares = quantity;
      session.tradeLog.unshift({
        action: "BUY",
        symbol: session.symbol,
        quantity,
        price: close,
        commission,
        day: session.currentDay,
      });
    }
  } else if (fast <= slow && session.shares > 0) {
    const quantity = session.shares;
    const notional = quantity * close;
    const commission = notional * feeRate;
    session.cash += notional - commission;
    session.shares = 0;
    session.tradeLog.unshift({
      action: "SELL",
      symbol: session.symbol,
      quantity,
      price: close,
      commission,
      day: session.currentDay,
    });
  }
  return session;
}

export function createPaperSession(symbol, config = DEFAULTS) {
  const session = {
    symbol,
    cash: config.startingCash,
    shares: 0,
    currentPrice: 0,
    currentDay: 0,
    prices: [],
    equityHistory: [],
    tradeLog: [],
    halted: false,
    haltReason: "",
  };
  const replay = generateDemoPrices(symbol, REPLAY_LENGTH);
  for (const price of replay) {
    processBar(session, price, config);
  }
  return session;
}

export function advancePaperSession(session, config = DEFAULTS) {
  const close = nextPrice(session.symbol, session.currentPrice, session.currentDay + 1);
  return processBar(session, close, config);
}

export function runBacktest(symbol, config = DEFAULTS, sessions = 180) {
  if (!Number.isInteger(sessions) || sessions < SLOW_WINDOW + 1) {
    throw new RangeError(`Backtest must include at least ${SLOW_WINDOW + 1} sessions.`);
  }

  const session = {
    symbol,
    cash: config.startingCash,
    shares: 0,
    currentPrice: 0,
    currentDay: 0,
    prices: [],
    equityHistory: [],
    tradeLog: [],
    halted: false,
    haltReason: "",
  };

  for (const price of generateDemoPrices(symbol, sessions)) {
    processBar(session, price, config);
    if (session.halted) break;
  }

  const finalEquity = equityOf(session);
  const peak = Math.max(...session.equityHistory.map((point) => point.value));
  const maxDrawdown = session.equityHistory.reduce((largest, point) => {
    const priorPeak = Math.max(...session.equityHistory
      .filter((candidate) => candidate.day <= point.day)
      .map((candidate) => candidate.value));
    return Math.max(largest, priorPeak > 0 ? (priorPeak - point.value) / priorPeak : 0);
  }, 0);

  return {
    ...session,
    finalEquity,
    totalReturn: finalEquity - config.startingCash,
    totalReturnPct: ((finalEquity - config.startingCash) / config.startingCash) * 100,
    maxDrawdownPct: maxDrawdown * 100,
    peakEquity: peak,
  };
}
