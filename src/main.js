import {
  DEFAULTS,
  advancePaperSession,
  createPaperSession,
  runBacktest,
} from "./paper-engine.js";

const elements = {
  runButton: document.querySelector("#run-button"),
  stepButton: document.querySelector("#step-button"),
  resetButton: document.querySelector("#reset-button"),
  backtestButton: document.querySelector("#backtest-button"),
  aiButton: document.querySelector("#ai-explain-button"),
  aiStatus: document.querySelector("#ai-status"),
  aiOutput: document.querySelector("#ai-output"),
  symbol: document.querySelector("#symbol-select"),
  maxPosition: document.querySelector("#max-position"),
  dailyStop: document.querySelector("#daily-stop"),
  commission: document.querySelector("#commission"),
  equity: document.querySelector("#equity-value"),
  startingBalance: document.querySelector("#starting-balance"),
  position: document.querySelector("#position-value"),
  positionCaption: document.querySelector("#position-caption"),
  returns: document.querySelector("#return-value"),
  cash: document.querySelector("#cash-value"),
  chart: document.querySelector("#equity-chart"),
  chartArea: document.querySelector("#chart-area"),
  chartLine: document.querySelector("#chart-line"),
  chartDot: document.querySelector("#chart-dot"),
  chartHigh: document.querySelector("#chart-high"),
  chartMid: document.querySelector("#chart-mid"),
  chartLow: document.querySelector("#chart-low"),
  chartDay: document.querySelector("#chart-day-label"),
  status: document.querySelector("#simulation-status"),
  day: document.querySelector("#simulation-day"),
  activityBody: document.querySelector("#activity-body"),
  activityCount: document.querySelector("#activity-count"),
  toast: document.querySelector("#toast"),
};

let config = { ...DEFAULTS };
let session = createPaperSession(elements.symbol.value, config);
let timer = null;
let toastTimer = null;
let aiAvailable = false;

function formatMoney(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
  }).format(value);
}

function readConfig() {
  const next = {
    ...config,
    maxPositionPct: Number(elements.maxPosition.value),
    dailyLossLimitPct: Number(elements.dailyStop.value),
    commissionBps: Number(elements.commission.value),
  };
  const isValid = Number.isFinite(next.maxPositionPct)
    && next.maxPositionPct >= 1 && next.maxPositionPct <= 25
    && Number.isFinite(next.dailyLossLimitPct)
    && next.dailyLossLimitPct >= 0.5 && next.dailyLossLimitPct <= 10
    && Number.isFinite(next.commissionBps)
    && next.commissionBps >= 0 && next.commissionBps <= 100;

  if (!isValid) {
    showToast("Check the limits: position 1–25%, daily stop 0.5–10%, commission 0–100 bps.");
    return null;
  }
  config = next;
  return config;
}

function stopTimer() {
  if (timer !== null) {
    window.clearInterval(timer);
    timer = null;
  }
}

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add("visible");
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => elements.toast.classList.remove("visible"), 3600);
}

async function checkAIStatus() {
  try {
    const response = await fetch("./api/ai/status", { headers: { accept: "application/json" } });
    if (!response.ok) throw new Error(`AI status endpoint returned HTTP ${response.status}.`);
    const status = await response.json();
    aiAvailable = status.configured === true;
    elements.aiButton.disabled = !aiAvailable;
    elements.aiStatus.textContent = aiAvailable
      ? "AI explainer ready · only simulation data is sent"
      : "AI server needs private API configuration before explanations are available.";
  } catch {
    aiAvailable = false;
    elements.aiButton.disabled = true;
    elements.aiStatus.textContent = "AI backend unavailable on this static Pages demo. No API key is sent from your browser.";
  }
}

async function requestAIExplanation() {
  if (!aiAvailable) return;
  const currentConfig = readConfig();
  if (!currentConfig) return;

  elements.aiButton.disabled = true;
  elements.aiOutput.textContent = "Preparing a plain-language explanation of this paper simulation…";
  try {
    const equity = session.cash + (session.shares * session.currentPrice);
    const response = await fetch("./api/ai/explain", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        symbol: session.symbol,
        recentPrices: session.prices.slice(-30),
        cash: session.cash,
        shares: session.shares,
        equity,
        startingCash: currentConfig.startingCash,
        day: session.currentDay,
        maxPositionPct: currentConfig.maxPositionPct,
        dailyLossLimitPct: currentConfig.dailyLossLimitPct,
        halted: session.halted,
      }),
      signal: AbortSignal.timeout(25_000),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || `AI backend returned HTTP ${response.status}.`);
    elements.aiOutput.textContent = result.explanation;
    elements.aiStatus.textContent = "Explanation based only on the current synthetic paper state.";
  } catch (error) {
    elements.aiOutput.textContent = error.message === "The operation was aborted due to timeout"
      ? "The explanation request timed out. Please try again."
      : `Could not get an explanation: ${error.message}`;
    elements.aiStatus.textContent = "No trades were submitted.";
  } finally {
    elements.aiButton.disabled = !aiAvailable;
  }
}

function updateChart() {
  const points = session.equityHistory.slice(-90);
  if (points.length === 0) return;

  const values = points.map((point) => point.value);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, session.cash * 0.002, 1);
  const chartMin = min - span * 0.15;
  const chartMax = max + span * 0.15;
  const chartWidth = 800;
  const chartHeight = 240;
  const coordinates = values.map((value, index) => ({
    x: points.length === 1 ? chartWidth : (index / (points.length - 1)) * chartWidth,
    y: chartHeight - ((value - chartMin) / (chartMax - chartMin)) * chartHeight,
  }));
  const line = coordinates.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x.toFixed(2)} ${point.y.toFixed(2)}`).join(" ");
  const last = coordinates.at(-1);

  elements.chartLine.setAttribute("d", line);
  elements.chartArea.setAttribute("d", `${line} L ${chartWidth} ${chartHeight} L 0 ${chartHeight} Z`);
  elements.chartDot.setAttribute("cx", last.x);
  elements.chartDot.setAttribute("cy", last.y);
  elements.chartHigh.textContent = formatMoney(chartMax);
  elements.chartMid.textContent = formatMoney((chartMax + chartMin) / 2);
  elements.chartLow.textContent = formatMoney(chartMin);
  elements.chartDay.textContent = `Session ${session.currentDay}`;
}

function renderActivity() {
  const trades = session.tradeLog.slice(0, 8);
  elements.activityCount.textContent = `${session.tradeLog.length} ${session.tradeLog.length === 1 ? "trade" : "trades"}`;
  if (trades.length === 0) {
    elements.activityBody.innerHTML = '<tr class="empty-row"><td colspan="6">No simulated trades yet. Advance a session or start the simulation to see strategy activity.</td></tr>';
    return;
  }

  elements.activityBody.innerHTML = trades.map((trade) => `
    <tr>
      <td><span class="trade-action ${trade.action.toLowerCase()}">${trade.action}</span></td>
      <td class="symbol-cell">${trade.symbol}</td>
      <td>${trade.quantity.toFixed(4)}</td>
      <td>${formatMoney(trade.price)}</td>
      <td>${formatMoney(trade.commission)}</td>
      <td>Day ${trade.day}</td>
    </tr>`).join("");
}

function render() {
  const equity = session.cash + (session.shares * session.currentPrice);
  const totalReturn = equity - config.startingCash;
  elements.equity.textContent = formatMoney(equity);
  elements.startingBalance.textContent = formatMoney(config.startingCash);
  elements.position.textContent = session.shares > 0 ? `${session.shares.toFixed(4)} ${session.symbol}` : "—";
  elements.positionCaption.textContent = session.shares > 0
    ? `${formatMoney(session.shares * session.currentPrice)} simulated market value`
    : "No simulated shares held";
  elements.returns.textContent = formatMoney(totalReturn);
  elements.returns.classList.toggle("negative", totalReturn < 0);
  elements.cash.textContent = formatMoney(session.cash);
  elements.day.textContent = `Simulated day ${session.currentDay}`;
  elements.status.textContent = session.halted ? "Halted by daily loss limit" : timer === null ? "Paused" : "Running · simulated";
  elements.runButton.innerHTML = timer === null
    ? "▶ <span>Start simulation</span>"
    : "Ⅱ <span>Pause simulation</span>";
  elements.runButton.disabled = session.halted;
  elements.stepButton.disabled = timer !== null || session.halted;
  elements.chart.setAttribute("aria-label", `Synthetic demo equity curve, session ${session.currentDay}, current equity ${formatMoney(equity)}`);
  updateChart();
  renderActivity();
}

function advanceOneDay() {
  const currentConfig = readConfig();
  if (!currentConfig) return;
  advancePaperSession(session, currentConfig);
  if (session.halted) {
    stopTimer();
    showToast(session.haltReason);
  }
  render();
}

elements.runButton.addEventListener("click", () => {
  if (timer !== null) {
    stopTimer();
    render();
    return;
  }
  if (session.halted) return;
  if (!readConfig()) return;
  timer = window.setInterval(advanceOneDay, 2000);
  render();
});

elements.stepButton.addEventListener("click", advanceOneDay);

elements.resetButton.addEventListener("click", () => {
  stopTimer();
  const currentConfig = readConfig();
  if (!currentConfig) return;
  session = createPaperSession(elements.symbol.value, currentConfig);
  render();
  showToast("Paper simulation reset. All trades remain simulated.");
});

elements.symbol.addEventListener("change", () => {
  stopTimer();
  session = createPaperSession(elements.symbol.value, config);
  render();
});

elements.backtestButton.addEventListener("click", () => {
  const currentConfig = readConfig();
  if (!currentConfig) return;
  stopTimer();
  const result = runBacktest(elements.symbol.value, currentConfig, 180);
  render();
  showToast(`Synthetic demo backtest: ${formatMoney(result.totalReturn)} (${result.totalReturnPct.toFixed(2)}%) return; max drawdown ${result.maxDrawdownPct.toFixed(2)}%. Not predictive.`);
});

elements.aiButton.addEventListener("click", requestAIExplanation);

render();
checkAIStatus();
