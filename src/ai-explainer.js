const ALLOWED_SYMBOLS = new Set(["SPY", "QQQ", "AAPL"]);
const MAX_RECENT_PRICES = 30;

export class AIServiceError extends Error {
  constructor(code, message) {
    super(message);
    this.name = "AIServiceError";
    this.code = code;
  }
}

function requireNumber(value, label, { min = 0, max = 1_000_000_000 } = {}) {
  if (!Number.isFinite(value) || value < min || value > max) {
    throw new AIServiceError("invalid_input", `Invalid ${label}.`);
  }
  return value;
}

export function createExplanationSummary(snapshot) {
  if (!snapshot || typeof snapshot !== "object" || !ALLOWED_SYMBOLS.has(snapshot.symbol)) {
    throw new AIServiceError("invalid_input", "Unsupported demo symbol.");
  }

  if (!Array.isArray(snapshot.recentPrices)
      || snapshot.recentPrices.length !== MAX_RECENT_PRICES
      || snapshot.recentPrices.some((price) => !Number.isFinite(price) || price <= 0 || price > 1_000_000)) {
    throw new AIServiceError("invalid_input", "Expected 30 valid synthetic prices.");
  }

  const cash = requireNumber(snapshot.cash, "cash");
  const shares = requireNumber(snapshot.shares, "shares");
  const equity = requireNumber(snapshot.equity, "equity");
  const startingCash = requireNumber(snapshot.startingCash, "starting balance", { min: 1 });
  const currentPrice = requireNumber(snapshot.recentPrices.at(-1), "current price", { min: Number.MIN_VALUE, max: 1_000_000 });
  const day = requireNumber(snapshot.day, "session number", { max: 1_000_000 });
  const maxPositionPct = requireNumber(snapshot.maxPositionPct, "position limit", { min: 1, max: 25 });
  const dailyLossLimitPct = requireNumber(snapshot.dailyLossLimitPct, "daily loss limit", { min: 0.5, max: 10 });
  if (!Number.isInteger(day) || typeof snapshot.halted !== "boolean") {
    throw new AIServiceError("invalid_input", "Invalid session state.");
  }

  const prices = snapshot.recentPrices;
  const shortAverage = prices.slice(-10).reduce((sum, price) => sum + price, 0) / 10;
  const longAverage = prices.reduce((sum, price) => sum + price, 0) / MAX_RECENT_PRICES;
  const signal = shortAverage > longAverage ? "short average above long average" : "short average at or below long average";

  return {
    symbol: snapshot.symbol,
    session: day,
    strategy: "10-session / 30-session simple moving-average crossover",
    currentPrice,
    shortAverage,
    longAverage,
    strategyState: signal,
    paperEquity: equity,
    startingPaperBalance: startingCash,
    simulatedCash: cash,
    simulatedShares: shares,
    maxPositionPercent: maxPositionPct,
    dailyLossStopPercent: dailyLossLimitPct,
    riskStopTriggered: snapshot.halted,
  };
}

function extractOutputText(responseBody) {
  if (!Array.isArray(responseBody.output)) return "";
  return responseBody.output
    .filter((item) => item.type === "message" && Array.isArray(item.content))
    .flatMap((item) => item.content)
    .filter((item) => item.type === "output_text" && typeof item.text === "string")
    .map((item) => item.text)
    .join("\n")
    .trim()
    .slice(0, 2000);
}

export async function explainPaperState(snapshot, {
  apiKey = process.env.OPENAI_API_KEY,
  model = process.env.OPENAI_MODEL,
  fetchImpl = fetch,
  timeoutMs = 20_000,
} = {}) {
  if (!apiKey || !model) {
    throw new AIServiceError("not_configured", "AI explanations are not configured on this server.");
  }

  const summary = createExplanationSummary(snapshot);
  let response;
  try {
    response = await fetchImpl("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        model,
        store: false,
        max_output_tokens: 220,
        input: [
          {
            role: "system",
            content: "Explain the supplied paper-trading simulation state in plain language. This is synthetic data, not a real market quote. Describe what the fixed moving-average rule indicates and explain the displayed limits. Do not recommend, predict, or suggest buying, selling, holding, or changing a position. Do not create trade signals. Keep the explanation under 120 words and state that it is not financial advice.",
          },
          {
            role: "user",
            content: `Explain this simulation snapshot only:\n${JSON.stringify(summary)}`,
          },
        ],
      }),
    });
  } catch (error) {
    if (error.name === "TimeoutError" || error.name === "AbortError") {
      throw new AIServiceError("timeout", "The AI explanation timed out. Try again.");
    }
    throw new AIServiceError("upstream_error", "Could not reach the AI service.");
  }

  if (!response.ok) {
    throw new AIServiceError("upstream_error", `The AI service returned HTTP ${response.status}.`);
  }

  let responseBody;
  try {
    responseBody = await response.json();
  } catch {
    throw new AIServiceError("upstream_error", "The AI service returned an unreadable response.");
  }

  const explanation = extractOutputText(responseBody);
  if (!explanation) {
    throw new AIServiceError("upstream_error", "The AI service returned no explanation.");
  }
  return explanation;
}
