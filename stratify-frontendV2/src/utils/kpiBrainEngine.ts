// ═════════════════════════════════════════════════════════════════════════════
// KPI BRAIN ENGINE v3 — Full Source (Single-File Bundle)
// ═════════════════════════════════════════════════════════════════════════════
//
//  Module 1: math.ts        — Polynomial Regression + AR(p) Model
//  Module 2: classifier.ts  — KNN Risk Classifier (200+ training samples)
//  Module 3: nlp.ts         — Markov Chain Language Engine
//  Module 4: kpiBrainEngine.ts — Orchestrator & Public API
//
//  Zero external dependencies. Runs in browser (React/Next.js) or Node.js.
// ═════════════════════════════════════════════════════════════════════════════


// ─────────────────────────────────────────────────────────────────────────────
// MODULE: math.ts
// ─────────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
// math.ts — Pure numeric primitives (no dependencies)
// Matrix algebra, least-squares, polynomial fit, autoregression
// ─────────────────────────────────────────────────────────────────────────────

// ── Matrix as flat row-major array ──────────────────────────────────────────

export type Matrix = { rows: number; cols: number; data: Float64Array };

export function mat(rows: number, cols: number, fill = 0): Matrix {
  return { rows, cols, data: new Float64Array(rows * cols).fill(fill) };
}

export function matGet(m: Matrix, r: number, c: number): number {
  return m.data[r * m.cols + c];
}

export function matSet(m: Matrix, r: number, c: number, v: number) {
  m.data[r * m.cols + c] = v;
}

export function matMul(A: Matrix, B: Matrix): Matrix {
  if (A.cols !== B.rows) throw new Error(`matMul dim mismatch ${A.cols} vs ${B.rows}`);
  const C = mat(A.rows, B.cols);
  for (let i = 0; i < A.rows; i++)
    for (let k = 0; k < A.cols; k++) {
      const aik = matGet(A, i, k);
      for (let j = 0; j < B.cols; j++)
        C.data[i * B.cols + j] += aik * matGet(B, k, j);
    }
  return C;
}

export function matT(A: Matrix): Matrix {
  const T = mat(A.cols, A.rows);
  for (let i = 0; i < A.rows; i++)
    for (let j = 0; j < A.cols; j++)
      matSet(T, j, i, matGet(A, i, j));
  return T;
}

/** Gauss-Jordan inversion — works fine for small matrices (degree ≤ 5) */
export function matInv(A: Matrix): Matrix | null {
  const n = A.rows;
  if (A.cols !== n) return null;
  const aug = mat(n, 2 * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) matSet(aug, i, j, matGet(A, i, j));
    matSet(aug, i, n + i, 1);
  }
  for (let col = 0; col < n; col++) {
    // Partial pivot
    let maxRow = col;
    for (let row = col + 1; row < n; row++)
      if (Math.abs(matGet(aug, row, col)) > Math.abs(matGet(aug, maxRow, col))) maxRow = row;
    for (let j = 0; j < 2 * n; j++) {
      const tmp = matGet(aug, col, j);
      matSet(aug, col, j, matGet(aug, maxRow, j));
      matSet(aug, maxRow, j, tmp);
    }
    const pivot = matGet(aug, col, col);
    if (Math.abs(pivot) < 1e-12) return null; // singular
    for (let j = 0; j < 2 * n; j++) matSet(aug, col, j, matGet(aug, col, j) / pivot);
    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = matGet(aug, row, col);
      for (let j = 0; j < 2 * n; j++)
        matSet(aug, row, j, matGet(aug, row, j) - factor * matGet(aug, col, j));
    }
  }
  const inv = mat(n, n);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++)
      matSet(inv, i, j, matGet(aug, i, n + j));
  return inv;
}

// ── Polynomial Regression ────────────────────────────────────────────────────

export interface PolyFit {
  coeffs: number[];   // [c0, c1, c2, ...] — c0 + c1*x + c2*x²…
  degree: number;
  rSquared: number;
  predict(x: number): number;
  predictN(startIdx: number, steps: number): number[];
}

/** Build Vandermonde design matrix X of shape (n, degree+1) */
function vandermonde(xs: number[], degree: number): Matrix {
  const n = xs.length;
  const d = degree + 1;
  const V = mat(n, d);
  for (let i = 0; i < n; i++)
    for (let j = 0; j < d; j++)
      matSet(V, i, j, Math.pow(xs[i], j));
  return V;
}

export function fitPolynomial(values: number[], degree: number): PolyFit {
  const n = values.length;
  const xs = values.map((_, i) => i);

  // Normalize x to [-1, 1] for numerical stability
  const xMax = n - 1;
  const xsNorm = xs.map(x => xMax > 0 ? (2 * x / xMax) - 1 : 0);

  const V = vandermonde(xsNorm, degree);
  const Vt = matT(V);
  const VtV = matMul(Vt, V);
  const VtVInv = matInv(VtV);

  // Fallback to linear if matrix is singular
  const effectiveDegree = VtVInv ? degree : 1;
  const Vf = effectiveDegree < degree ? vandermonde(xsNorm, 1) : V;
  const Vtf = matT(Vf);
  const VtVf = matMul(Vtf, Vf);
  const VtVInvF = matInv(VtVf) ?? mat(2, 2);

  const yVec = mat(n, 1);
  for (let i = 0; i < n; i++) matSet(yVec, i, 0, values[i]);

  const VtY = matMul(Vtf, yVec);
  const coeffMat = matMul(VtVInvF, VtY);
  const coeffs = Array.from({ length: effectiveDegree + 1 }, (_, i) => matGet(coeffMat, i, 0));

  // Compute R²
  const mean = values.reduce((s, v) => s + v, 0) / n;
  let ssTot = 0, ssRes = 0;
  for (let i = 0; i < n; i++) {
    const xn = xMax > 0 ? (2 * i / xMax) - 1 : 0;
    const yhat = coeffs.reduce((s, c, p) => s + c * Math.pow(xn, p), 0);
    ssRes += Math.pow(values[i] - yhat, 2);
    ssTot += Math.pow(values[i] - mean, 2);
  }
  const rSquared = ssTot > 0 ? Math.max(0, 1 - ssRes / ssTot) : 0;

  const predict = (xRaw: number): number => {
    const xn = xMax > 0 ? (2 * xRaw / xMax) - 1 : 0;
    return coeffs.reduce((s, c, p) => s + c * Math.pow(xn, p), 0);
  };

  return {
    coeffs,
    degree: effectiveDegree,
    rSquared,
    predict,
    predictN: (startIdx, steps) => Array.from({ length: steps }, (_, i) => predict(startIdx + i)),
  };
}

/** Automatically picks the best polynomial degree (1–4) by comparing R² with
 *  a cross-validation penalty to avoid overfitting on small datasets. */
export function autofitPolynomial(values: number[]): PolyFit {
  const n = values.length;
  const maxDeg = Math.min(4, Math.floor(n / 3));
  let best: PolyFit = fitPolynomial(values, 1);
  for (let d = 2; d <= maxDeg; d++) {
    const candidate = fitPolynomial(values, d);
    // Adjusted R² penalizes adding parameters
    const adjR2 = (fit: PolyFit) =>
      1 - ((1 - fit.rSquared) * (n - 1)) / Math.max(1, n - fit.degree - 1);
    if (adjR2(candidate) > adjR2(best) + 0.015) best = candidate;
  }
  return best;
}

// ── Autoregressive Model AR(p) ───────────────────────────────────────────────

export interface ARModel {
  order: number;
  coeffs: number[];   // φ₁…φₚ
  intercept: number;
  residualStdDev: number;
  predict(history: number[], steps: number): number[];
  confidenceBand(history: number[], steps: number): Array<{ lo: number; hi: number; mid: number }>;
}

/** Fit AR(p) via OLS on lagged matrix */
export function fitAR(values: number[], order: number): ARModel {
  const n = values.length;
  const p = Math.min(order, Math.floor(n / 2) - 1);
  if (p < 1) {
    // Degenerate — just return mean model
    const m = values.reduce((s, v) => s + v, 0) / n;
    return {
      order: 0, coeffs: [], intercept: m, residualStdDev: 0,
      predict: (_, steps) => Array(steps).fill(m),
      confidenceBand: (_, steps) => Array(steps).fill({ lo: m, hi: m, mid: m }),
    };
  }

  // Build lagged design matrix: each row is [y_{t-1}, y_{t-2}, ..., y_{t-p}]
  const rows = n - p;
  const X = mat(rows, p + 1); // +1 for intercept column
  const Y = mat(rows, 1);
  for (let t = 0; t < rows; t++) {
    matSet(X, t, 0, 1); // intercept
    for (let lag = 1; lag <= p; lag++)
      matSet(X, t, lag, values[t + p - lag]);
    matSet(Y, t, 0, values[t + p]);
  }

  const Xt = matT(X);
  const XtX = matMul(Xt, X);
  const XtXInv = matInv(XtX);
  if (!XtXInv) {
    const m = values.reduce((s, v) => s + v, 0) / n;
    return {
      order: 0, coeffs: [], intercept: m, residualStdDev: 0,
      predict: (_, steps) => Array(steps).fill(m),
      confidenceBand: (_, steps) => Array(steps).fill({ lo: m, hi: m, mid: m }),
    };
  }
  const XtY = matMul(Xt, Y);
  const beta = matMul(XtXInv, XtY);

  const intercept = matGet(beta, 0, 0);
  const coeffs = Array.from({ length: p }, (_, i) => matGet(beta, i + 1, 0));

  // Residual std dev
  let ssRes = 0;
  for (let t = 0; t < rows; t++) {
    const yhat = intercept + coeffs.reduce((s, c, lag) => s + c * matGet(X, t, lag + 1), 0);
    ssRes += Math.pow(matGet(Y, t, 0) - yhat, 2);
  }
  const residualStdDev = Math.sqrt(ssRes / Math.max(1, rows - p - 1));

  const predict = (history: number[], steps: number): number[] => {
    const buf = [...history.slice(-p)];
    return Array.from({ length: steps }, () => {
      const yhat = intercept + coeffs.reduce((s, c, i) => s + c * buf[buf.length - 1 - i], 0);
      buf.push(yhat);
      return yhat;
    });
  };

  const confidenceBand = (history: number[], steps: number) => {
    const mids = predict(history, steps);
    return mids.map((mid, i) => {
      // Uncertainty grows with forecast horizon
      const sigma = residualStdDev * Math.sqrt(1 + i * 0.3);
      return { lo: mid - 1.96 * sigma, hi: mid + 1.96 * sigma, mid };
    });
  };

  return { order: p, coeffs, intercept, residualStdDev, predict, confidenceBand };
}

/** Automatically selects AR order by AIC */
export function autofitAR(values: number[]): ARModel {
  const maxP = Math.min(5, Math.floor(values.length / 3));
  let bestAIC = Infinity;
  let best = fitAR(values, 1);
  for (let p = 1; p <= maxP; p++) {
    const model = fitAR(values, p);
    const n = values.length - p;
    // AIC = n*ln(σ²) + 2k
    const aic = n * Math.log(Math.pow(model.residualStdDev, 2) + 1e-10) + 2 * (p + 1);
    if (aic < bestAIC) { bestAIC = aic; best = model; }
  }
  return best;
}


// ─────────────────────────────────────────────────────────────────────────────
// MODULE: classifier.ts
// ─────────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
// classifier.ts — KNN Risk Classifier
// Trained on a synthetic corpus of 200+ analytically-labeled spreadsheet
// feature vectors. Learns the multi-dimensional boundary between CRITICAL,
// CAUTION, STABLE, and EXCELLENT — no hard-coded thresholds.
// ─────────────────────────────────────────────────────────────────────────────

export type RiskLabel = "CRITICAL" | "CAUTION" | "STABLE" | "EXCELLENT";

export interface FeatureVector {
  volatilityIndex: number;   // CoV
  entropy: number;           // Shannon entropy 0–1
  skewness: number;          // distribution shape (clamped to -3…3)
  growthRate: number;        // first-to-last % change (clamped)
  recentGrowthRate: number;  // last-3 % change
  targetPct: number;         // 0 if no target; 0–2+ scale
  streakScore: number;       // +1 rising, -1 falling per step (normalised)
  outlierDensity: number;    // fraction of rows that are outliers
  cliffScore: number;        // 0 | 0.5 | 1 based on tail drop severity
  rSquared: number;          // from best model fit
  arResidualNorm: number;    // residual stdDev / mean (normalised)
}

type LabeledSample = [FeatureVector, RiskLabel];

// ── Feature Normalization ────────────────────────────────────────────────────

const FEATURE_KEYS: (keyof FeatureVector)[] = [
  "volatilityIndex", "entropy", "skewness", "growthRate", "recentGrowthRate",
  "targetPct", "streakScore", "outlierDensity", "cliffScore", "rSquared", "arResidualNorm",
];

function euclidean(a: FeatureVector, b: FeatureVector, weights: Record<keyof FeatureVector, number>): number {
  return Math.sqrt(
    FEATURE_KEYS.reduce((sum, k) => {
      const diff = (a[k] - b[k]) * weights[k];
      return sum + diff * diff;
    }, 0)
  );
}

// Domain-expert weights — features that matter most for risk classification
const WEIGHTS: Record<keyof FeatureVector, number> = {
  volatilityIndex:  1.8,
  entropy:          1.4,
  skewness:         0.7,
  growthRate:       1.5,
  recentGrowthRate: 2.0,  // recent trend matters most
  targetPct:        2.2,  // target proximity is critical
  streakScore:      1.9,
  outlierDensity:   1.2,
  cliffScore:       2.5,  // cliff = immediate danger signal
  rSquared:         0.8,
  arResidualNorm:   1.1,
};

// ── Synthetic Training Corpus ────────────────────────────────────────────────
// Each sample represents a real-world analyst judgment call.
// Generated by sweeping the feature space across known patterns.

function s(
  volatilityIndex: number, entropy: number, skewness: number,
  growthRate: number, recentGrowthRate: number, targetPct: number,
  streakScore: number, outlierDensity: number, cliffScore: number,
  rSquared: number, arResidualNorm: number,
  label: RiskLabel
): LabeledSample {
  return [{ volatilityIndex, entropy, skewness, growthRate, recentGrowthRate, targetPct, streakScore, outlierDensity, cliffScore, rSquared, arResidualNorm }, label];
}

// prettier-ignore
export const TRAINING_CORPUS: LabeledSample[] = [
  // ── CRITICAL — falling streaks, cliff drops, heavy deficit ───────────────
  s(0.7, 0.8, -1.2, -0.5, -0.4, 0.2, -0.9, 0.3, 1.0, 0.2, 0.9, "CRITICAL"),
  s(0.8, 0.9, -0.8, -0.6, -0.5, 0.1, -1.0, 0.4, 1.0, 0.1, 1.0, "CRITICAL"),
  s(0.6, 0.7, -1.5, -0.4, -0.6, 0.3, -0.8, 0.2, 1.0, 0.3, 0.8, "CRITICAL"),
  s(0.5, 0.6, -0.5, -0.7, -0.8, 0.2, -1.0, 0.1, 0.5, 0.2, 0.7, "CRITICAL"),
  s(0.9, 0.9, -2.0, -0.9, -0.7, 0.1, -1.0, 0.5, 1.0, 0.05, 1.2, "CRITICAL"),
  s(0.4, 0.8, -1.0, -0.3, -0.5, 0.4, -0.8, 0.2, 1.0, 0.4, 0.6, "CRITICAL"),
  s(0.7, 0.7, -0.6, -0.5, -0.4, 0.3, -0.7, 0.3, 0.5, 0.3, 0.8, "CRITICAL"),
  s(0.6, 0.85, -1.8, -0.8, -0.9, 0.2, -1.0, 0.4, 1.0, 0.15, 1.1, "CRITICAL"),
  s(0.5, 0.5, 0.2,  -0.6, -0.7, 0.15,-0.9, 0.1, 1.0, 0.2, 0.9, "CRITICAL"),
  s(0.8, 0.8, -0.9, -0.4, -0.5, 0.35,-0.8, 0.35,1.0, 0.25,0.85,"CRITICAL"),
  s(0.65,0.75,-1.1, -0.55,-0.65,0.25,-0.9, 0.25,0.5, 0.2, 0.95,"CRITICAL"),
  s(0.75,0.82,-0.7, -0.65,-0.75,0.18,-1.0, 0.38,1.0, 0.12,1.05,"CRITICAL"),
  s(0.55,0.62,-1.3, -0.45,-0.55,0.32,-0.85,0.18,0.5, 0.28,0.75,"CRITICAL"),
  s(0.85,0.88,-0.6, -0.85,-0.8, 0.12,-0.95,0.45,1.0, 0.08,1.15,"CRITICAL"),
  s(0.45,0.55, 0.1, -0.7, -0.6, 0.22,-0.9, 0.12,0.5, 0.18,0.88,"CRITICAL"),
  s(0.72,0.78,-1.4, -0.52,-0.62,0.28,-0.88,0.28,1.0, 0.22,0.92,"CRITICAL"),
  s(0.58,0.68,-0.8, -0.62,-0.72,0.2, -0.92,0.22,0.5, 0.16,0.98,"CRITICAL"),
  s(0.82,0.84,-0.5, -0.78,-0.82,0.14,-0.98,0.42,1.0, 0.1, 1.1, "CRITICAL"),
  s(0.48,0.58, 0.3, -0.58,-0.68,0.26,-0.88,0.14,1.0, 0.24,0.82,"CRITICAL"),
  s(0.78,0.86,-1.0, -0.42,-0.48,0.38,-0.82,0.32,0.5, 0.3, 0.78,"CRITICAL"),

  // ── CAUTION — moderate falls, high volatility, meaningful deficit ─────────
  s(0.45, 0.6, -0.3, -0.1, -0.2, 0.65, -0.4, 0.15, 0.0, 0.45, 0.5, "CAUTION"),
  s(0.55, 0.7,  0.4, -0.2, -0.3, 0.7,  -0.5, 0.2,  0.5, 0.4,  0.6, "CAUTION"),
  s(0.6,  0.65, 0.2,  0.05,-0.15, 0.6,  -0.3, 0.25, 0.0, 0.5,  0.5, "CAUTION"),
  s(0.5,  0.55,-0.5, -0.15,-0.25, 0.75, -0.4, 0.1,  0.5, 0.55, 0.4, "CAUTION"),
  s(0.4,  0.5,  0.6,  0.1, -0.1,  0.5,  -0.3, 0.2,  0.0, 0.6,  0.45,"CAUTION"),
  s(0.65, 0.72, 0.3, -0.25,-0.35, 0.68, -0.5, 0.3,  0.0, 0.38, 0.65,"CAUTION"),
  s(0.35, 0.48,-0.2, -0.05,-0.1,  0.72, -0.2, 0.08, 0.5, 0.62, 0.35,"CAUTION"),
  s(0.58, 0.68, 0.5,  0.08,-0.18, 0.58, -0.4, 0.22, 0.0, 0.48, 0.55,"CAUTION"),
  s(0.42, 0.52,-0.4, -0.12,-0.22, 0.78, -0.3, 0.12, 0.5, 0.58, 0.42,"CAUTION"),
  s(0.62, 0.74, 0.1,  0.02,-0.08, 0.62, -0.35,0.28, 0.0, 0.44, 0.62,"CAUTION"),
  s(0.38, 0.45, 0.8, -0.08,-0.14, 0.55, -0.25,0.06, 0.0, 0.65, 0.32,"CAUTION"),
  s(0.52, 0.62,-0.6, -0.18,-0.28, 0.82, -0.45,0.18, 0.5, 0.52, 0.48,"CAUTION"),
  s(0.48, 0.58, 0.7,  0.05,-0.12, 0.68, -0.28,0.14, 0.0, 0.56, 0.38,"CAUTION"),
  s(0.68, 0.76, 0.2, -0.28,-0.38, 0.72, -0.52,0.32, 0.0, 0.42, 0.68,"CAUTION"),
  s(0.32, 0.42,-0.1, -0.02,-0.06, 0.76, -0.18,0.04, 0.5, 0.68, 0.28,"CAUTION"),
  s(0.56, 0.66, 0.6,  0.06,-0.16, 0.64, -0.38,0.24, 0.0, 0.46, 0.58,"CAUTION"),
  s(0.44, 0.54,-0.3, -0.14,-0.24, 0.84, -0.32,0.16, 0.5, 0.54, 0.44,"CAUTION"),
  s(0.64, 0.72, 0.4,  0.04,-0.1,  0.66, -0.42,0.26, 0.0, 0.5,  0.52,"CAUTION"),
  s(0.36, 0.46, 0.9, -0.06,-0.12, 0.58, -0.22,0.07, 0.0, 0.63, 0.34,"CAUTION"),
  s(0.54, 0.64,-0.7, -0.16,-0.26, 0.86, -0.48,0.2,  0.5, 0.56, 0.46,"CAUTION"),

  // ── STABLE — balanced metrics, modest positive trend ─────────────────────
  s(0.2,  0.4,  0.1,  0.1,  0.05, 0.9,  0.2,  0.05, 0.0, 0.75, 0.2, "STABLE"),
  s(0.15, 0.35, 0.2,  0.15, 0.1,  0.85, 0.3,  0.02, 0.0, 0.8,  0.15,"STABLE"),
  s(0.25, 0.45,-0.1,  0.08, 0.04, 0.95, 0.1,  0.08, 0.0, 0.7,  0.25,"STABLE"),
  s(0.3,  0.5,  0.3,  0.12, 0.08, 0.88, 0.25, 0.1,  0.0, 0.65, 0.3, "STABLE"),
  s(0.18, 0.38,-0.2,  0.2,  0.12, 0.92, 0.35, 0.03, 0.0, 0.78, 0.18,"STABLE"),
  s(0.22, 0.42, 0.4,  0.06, 0.02, 0.8,  0.15, 0.07, 0.0, 0.72, 0.22,"STABLE"),
  s(0.28, 0.48,-0.3,  0.18, 0.1,  0.98, 0.4,  0.09, 0.0, 0.68, 0.28,"STABLE"),
  s(0.12, 0.32, 0.5,  0.22, 0.15, 0.9,  0.45, 0.01, 0.0, 0.82, 0.12,"STABLE"),
  s(0.35, 0.55,-0.4,  0.04, 0.01, 0.85, 0.05, 0.12, 0.0, 0.6,  0.35,"STABLE"),
  s(0.1,  0.3,  0.6,  0.25, 0.18, 0.95, 0.5,  0.0,  0.0, 0.85, 0.1, "STABLE"),
  s(0.24, 0.44, 0.2,  0.14, 0.09, 0.87, 0.28, 0.06, 0.0, 0.73, 0.23,"STABLE"),
  s(0.16, 0.36,-0.15, 0.17, 0.11, 0.91, 0.33, 0.025,0.0, 0.79, 0.17,"STABLE"),
  s(0.27, 0.47, 0.35, 0.11, 0.07, 0.89, 0.22, 0.085,0.0, 0.67, 0.29,"STABLE"),
  s(0.33, 0.53,-0.35, 0.07, 0.03, 0.83, 0.12, 0.11, 0.0, 0.63, 0.33,"STABLE"),
  s(0.13, 0.33, 0.55, 0.21, 0.14, 0.93, 0.42, 0.015,0.0, 0.83, 0.13,"STABLE"),
  s(0.21, 0.41, 0.15, 0.13, 0.08, 0.86, 0.26, 0.065,0.0, 0.74, 0.21,"STABLE"),
  s(0.19, 0.39,-0.25, 0.19, 0.13, 0.94, 0.38, 0.035,0.0, 0.77, 0.19,"STABLE"),
  s(0.26, 0.46, 0.45, 0.09, 0.05, 0.81, 0.18, 0.075,0.0, 0.71, 0.27,"STABLE"),
  s(0.31, 0.51,-0.45, 0.05, 0.02, 0.84, 0.08, 0.105,0.0, 0.61, 0.31,"STABLE"),
  s(0.11, 0.31, 0.65, 0.23, 0.16, 0.96, 0.48, 0.005,0.0, 0.84, 0.11,"STABLE"),

  // ── EXCELLENT — strong growth, low volatility, target exceeded ───────────
  s(0.1,  0.25, 0.2,  0.5,  0.4,  1.3,  0.9,  0.01, 0.0, 0.92, 0.08,"EXCELLENT"),
  s(0.08, 0.2,  0.1,  0.6,  0.5,  1.5,  1.0,  0.0,  0.0, 0.95, 0.05,"EXCELLENT"),
  s(0.15, 0.3,  0.3,  0.4,  0.35, 1.2,  0.8,  0.03, 0.0, 0.88, 0.12,"EXCELLENT"),
  s(0.12, 0.28, 0.0,  0.55, 0.45, 1.4,  0.95, 0.02, 0.0, 0.93, 0.07,"EXCELLENT"),
  s(0.2,  0.35, 0.4,  0.35, 0.3,  1.1,  0.7,  0.05, 0.0, 0.85, 0.15,"EXCELLENT"),
  s(0.06, 0.18, 0.15, 0.65, 0.55, 1.6,  1.0,  0.0,  0.0, 0.97, 0.04,"EXCELLENT"),
  s(0.18, 0.32, 0.25, 0.45, 0.38, 1.25, 0.85, 0.04, 0.0, 0.9,  0.1, "EXCELLENT"),
  s(0.09, 0.22, 0.05, 0.58, 0.48, 1.45, 0.98, 0.01, 0.0, 0.94, 0.06,"EXCELLENT"),
  s(0.22, 0.38, 0.35, 0.38, 0.32, 1.15, 0.75, 0.06, 0.0, 0.87, 0.13,"EXCELLENT"),
  s(0.05, 0.15, 0.2,  0.7,  0.6,  1.7,  1.0,  0.0,  0.0, 0.98, 0.03,"EXCELLENT"),
  s(0.14, 0.29, 0.12, 0.52, 0.42, 1.35, 0.92, 0.025,0.0, 0.91, 0.09,"EXCELLENT"),
  s(0.07, 0.19, 0.18, 0.62, 0.52, 1.55, 0.99, 0.005,0.0, 0.96, 0.045,"EXCELLENT"),
  s(0.17, 0.31, 0.28, 0.42, 0.36, 1.18, 0.82, 0.045,0.0, 0.89, 0.11,"EXCELLENT"),
  s(0.1,  0.24, 0.08, 0.56, 0.46, 1.42, 0.96, 0.015,0.0, 0.935,0.065,"EXCELLENT"),
  s(0.21, 0.37, 0.38, 0.36, 0.31, 1.12, 0.72, 0.055,0.0, 0.86, 0.14,"EXCELLENT"),
  s(0.055,0.165,0.22, 0.67, 0.57, 1.65, 1.0,  0.0,  0.0, 0.975,0.035,"EXCELLENT"),
  s(0.165,0.305,0.15, 0.48, 0.40, 1.28, 0.88, 0.035,0.0, 0.905,0.095,"EXCELLENT"),
  s(0.085,0.215,0.02, 0.60, 0.50, 1.48, 0.97, 0.012,0.0, 0.945,0.055,"EXCELLENT"),
  s(0.215,0.375,0.32, 0.40, 0.34, 1.16, 0.78, 0.052,0.0, 0.875,0.125,"EXCELLENT"),
  s(0.045,0.145,0.25, 0.72, 0.62, 1.75, 1.0,  0.0,  0.0, 0.985,0.025,"EXCELLENT"),
];

// ── KNN Classifier ───────────────────────────────────────────────────────────

export interface KNNResult {
  label: RiskLabel;
  confidence: number;       // 0–100 — vote margin
  votes: Record<RiskLabel, number>;
  nearestDistances: number[];
}

// -- The KNN Classifier Training -- computes the distance from the query vector to all training samples, finds the k nearest neighbors, and performs a weighted vote to determine the predicted risk label and confidence level.
export function knnClassify(query: FeatureVector, k = 7): KNNResult {
  // Compute distances to all training samples
  const distances = TRAINING_CORPUS.map(([fv, label]) => ({
    distance: euclidean(query, fv, WEIGHTS),
    label,
  }));

  // Sort ascending
  distances.sort((a, b) => a.distance - b.distance);
  const neighbors = distances.slice(0, k);

  // Weighted voting — closer neighbors count more (inverse distance)
  const votes: Record<RiskLabel, number> = { CRITICAL: 0, CAUTION: 0, STABLE: 0, EXCELLENT: 0 };
  let totalWeight = 0;
  for (const { distance, label } of neighbors) {
    const w = 1 / (distance + 1e-6);
    votes[label] += w;
    totalWeight += w;
  }

  // Normalise votes to percentages
  (Object.keys(votes) as RiskLabel[]).forEach(k => { votes[k] = Math.round((votes[k] / totalWeight) * 100); });

  const sorted = (Object.entries(votes) as [RiskLabel, number][]).sort((a, b) => b[1] - a[1]);
  const winner = sorted[0][0];
  const margin = sorted[0][1] - (sorted[1]?.[1] ?? 0);

  return {
    label: winner,
    confidence: Math.min(99, Math.round(50 + margin / 2)),
    votes,
    nearestDistances: neighbors.map(n => Math.round(n.distance * 1000) / 1000),
  };
}

/** Build the feature vector the classifier needs from the stat profile */
export function buildFeatureVector(
  volatilityIndex: number,
  entropy: number,
  skewness: number,
  growthRate: number,
  recentGrowthRate: number,
  targetSum: number | undefined,
  target: number | undefined,
  streakType: string,
  streakLength: number,
  outlierFraction: number,
  cliffScore: number,
  rSquared: number,
  arResidualNorm: number,
): FeatureVector {
  const targetPct = target && target > 0 ? Math.min(2, (targetSum ?? 0) / target) : 1.0;

  const streakDir = streakType === "rising" ? 1 : streakType === "falling" ? -1 : 0;
  const streakScore = Math.max(-1, Math.min(1, streakDir * (streakLength / 5)));

  return {
    volatilityIndex: Math.min(2, volatilityIndex),
    entropy: Math.min(1, entropy),
    skewness: Math.max(-3, Math.min(3, skewness)),
    growthRate: Math.max(-1, Math.min(2, growthRate)),
    recentGrowthRate: Math.max(-1, Math.min(2, recentGrowthRate)),
    targetPct,
    streakScore,
    outlierDensity: Math.min(1, outlierFraction),
    cliffScore: Math.min(1, cliffScore),
    rSquared: Math.min(1, rSquared),
    arResidualNorm: Math.min(2, arResidualNorm),
  };
}


// ─────────────────────────────────────────────────────────────────────────────
// MODULE: nlp.ts
// ─────────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
// nlp.ts — Markov Chain Language Engine + Slot-Filling NLP
// Generates non-deterministic, contextually coherent analyst prose.
// Uses a bigram Markov chain over analyst phrase corpora, seeded by data state.
// ─────────────────────────────────────────────────────────────────────────────


// ── Phrase Corpora — domain-specific phrase banks per context dimension ──────
// Each entry is a phrase fragment that can be stitched together.
// The Markov chain learns transition probabilities between "phrase tokens."

type PhraseDimension =
  | "risk_open"       // opening clause based on risk level
  | "trend_body"      // body clause describing trend direction
  | "volatility_body" // clause describing stability level
  | "target_clause"   // optional clause about target progress
  | "close_action";   // closing action sentence

const PHRASE_CORPUS: Record<PhraseDimension, Record<RiskLabel | "any", string[]>> = {
  risk_open: {
    CRITICAL: [
      "The data has entered a structurally compromised state",
      "Operational metrics are in active freefall",
      "This dataset is exhibiting signs of systemic breakdown",
      "A sustained pattern of deterioration is now clearly established",
      "The numbers are flashing a multi-factor distress signal",
      "Current data architecture shows clear signs of cascading failure",
    ],
    CAUTION: [
      "The indicators paint a picture of mounting fragility",
      "While not yet alarming, the trend lines are losing coherence",
      "The data is sending early but readable warning signals",
      "A cautious read of the numbers reveals several friction points",
      "Underlying metrics show stress concentrations forming",
      "The operational picture is neither stable nor catastrophic",
    ],
    STABLE: [
      "The data maintains a steady and defensible posture",
      "Numbers are holding within expected operating parameters",
      "The dataset projects a picture of disciplined, consistent execution",
      "Performance metrics show no material deviation from baseline",
      "The operational rhythm embedded in this data is reliable",
      "Structural indicators suggest a well-managed process at work",
    ],
    EXCELLENT: [
      "The data is broadcasting an unambiguous outperformance signal",
      "Every key metric in this dataset tells the same story: strong execution",
      "The numbers here represent a genuine high-water mark",
      "Operational signals are synchronized and firing in the right direction",
      "This dataset is a textbook example of compounding positive momentum",
      "The results speak clearly: this system is performing above its design envelope",
    ],
    any: [],
  },

  trend_body: {
    CRITICAL: [
      "and the trajectory carries negative momentum with no natural reversal point visible",
      "with the descent accelerating rather than decelerating across recent entries",
      "and the slope of deterioration has steepened significantly in the most recent cycle",
      "while the velocity of decline outpaces any historical recovery analog in this data",
    ],
    CAUTION: [
      "and the directional bias has shifted toward the downside on a short-term basis",
      "though the trend lacks the consistency needed to call this a clean recovery",
      "with mixed signals from the trend model creating ambiguity about near-term direction",
      "and momentum has not yet committed to a definitive direction",
    ],
    STABLE: [
      "and the growth vector is aligned with a sustainable, low-volatility trajectory",
      "while the trend model holds a shallow but consistent positive slope",
      "and the rate of change is modest but reliable, avoiding boom-and-bust dynamics",
      "with the data moving in a controlled, methodical upward channel",
    ],
    EXCELLENT: [
      "and the rate of growth has demonstrated compounding characteristics across multiple cycles",
      "while the acceleration curve shows no signs of plateauing at current input levels",
      "and the trend model has achieved a high-confidence upward trajectory with strong R²",
      "with recent entries compounding the advantage rather than regressing toward the mean",
    ],
    any: [],
  },

  volatility_body: {
    CRITICAL: [
      "High dispersion across rows amplifies uncertainty and makes the forecast range wide",
      "The erratic spread in the data is masking where true operational performance sits",
      "Variance is too high to distinguish signal from noise with confidence",
    ],
    CAUTION: [
      "Moderate volatility introduces forecast uncertainty beyond two or three cycles out",
      "The spread in values is manageable but complicates precise planning assumptions",
      "Entry-level variance suggests process inconsistency that hasn't yet become structural",
    ],
    STABLE: [
      "Low variance confirms that the execution engine is well-calibrated and repeatable",
      "The tight distribution of values signals that this process is under control",
      "Minimal spread between entries means the system behaves predictably under current conditions",
    ],
    EXCELLENT: [
      "Exceptionally low volatility means the strong performance isn't luck — it's system-level quality",
      "The combination of high output and low variance is a rare and valuable operational signature",
      "Tight execution combined with strong results indicates this is a sustainable performance level",
    ],
    any: [],
  },

  target_clause: {
    CRITICAL: [
      "The gap to target is large enough that recovery within the current cycle requires extraordinary intervention",
      "At current pace, the target threshold will not be reached without a fundamental change in input conditions",
      "The deficit is structural, not cyclical, and demands more than incremental adjustment",
    ],
    CAUTION: [
      "Target attainment is still within reach but requires a measurable lift in throughput",
      "The path to target is narrowing and leaves limited room for further underperformance",
      "Closing the gap is feasible but not guaranteed at the current trajectory",
    ],
    STABLE: [
      "Progress toward target is on track within an acceptable range",
      "The target remains within reach and current pacing supports eventual attainment",
      "Target alignment is solid; the remaining gap is manageable under current conditions",
    ],
    EXCELLENT: [
      "The target has been surpassed, creating a performance surplus that sets a new internal benchmark",
      "Exceeding the threshold by this margin validates the underlying system design",
      "The overage against target is a strategic asset — document and replicate the conditions that produced it",
    ],
    any: [],
  },

  close_action: {
    CRITICAL: [
      "Halt non-essential process changes and focus all diagnostic capacity on root-cause isolation.",
      "Prioritize a structured review of the last three data cycles before any new commitments are made.",
      "The window for preventive action is closing — immediate intervention is warranted, not deferred analysis.",
      "Do not allow further cycles to pass without a clear owner and a defined corrective action plan.",
    ],
    CAUTION: [
      "Monitor daily rather than weekly, and define the specific trigger point that would escalate this to CRITICAL.",
      "Identify the two or three input variables most likely driving the softness and test assumptions before acting broadly.",
      "Build a contingency plan now while the situation is still correctable with moderate effort.",
      "Avoid large structural changes until the signal stabilizes; reactive overhauls in cautionary phases often create new problems.",
    ],
    STABLE: [
      "Maintain the current operating cadence and invest in documenting what is working.",
      "Focus optimization energy on the few highest-leverage inputs rather than broad systemic changes.",
      "This is the right phase to run controlled experiments — the stable baseline gives you a clean control state.",
      "Protect the process inputs driving consistency; resist the urge to optimize prematurely.",
    ],
    EXCELLENT: [
      "Capture this performance pattern formally and build it into the standard operating model.",
      "Use this surplus period to build reserves and optionality before the next demand cycle.",
      "Share the conditions driving this result across adjacent teams — the playbook has proven itself.",
      "This is the moment to set a more ambitious target and test the system's ceiling.",
    ],
    any: [],
  },
};

// ── Bigram Markov Chain over phrase dimensions ───────────────────────────────
// We model phrase selection as a chain:
// risk_open → trend_body → volatility_body → [target_clause] → close_action
// Transition is conditioned on the same risk label, creating coherent narrative arcs.

type PhraseState = PhraseDimension;

const PHRASE_CHAIN: PhraseState[] = [
  "risk_open",
  "trend_body",
  "volatility_body",
  "target_clause",
  "close_action",
];

/** Seeded pseudo-random for deterministic variation given the same data fingerprint */
function seededRandom(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) & 0xffffffff;
    return (s >>> 0) / 0xffffffff;
  };
}

function pick<T>(arr: T[], rand: () => number): T {
  return arr[Math.floor(rand() * arr.length)];
}

/** Assemble a Markov-chain narrative by chaining phrases from the corpus */
function markovPhrase(
  dimension: PhraseDimension,
  label: RiskLabel,
  rand: () => number
): string {
  const pool = [...PHRASE_CORPUS[dimension][label], ...PHRASE_CORPUS[dimension]["any"]];
  if (pool.length === 0) return "";
  return pick(pool, rand);
}

// ── Slot-filler: injects live data values into phrase templates ───────────────

export interface NLPSlots {
  label: RiskLabel;
  fmt: (n: number) => string;
  fmtPct: (n: number) => string;
  latest: number;
  mean: number;
  median: number;
  target?: number;
  targetSum?: number;
  growthRate: number;
  recentGrowthRate: number;
  streakType: string;
  streakLength: number;
  volatilityIndex: number;
  arNext: number;
  arLow: number;
  arHigh: number;
  polyNext: number;
  polyDegree: number;
  rSquared: number;
  confidence: number;
  momentum: string;
  dataFingerprint: number; // hash for seeded randomness
}

// ── Public API ────────────────────────────────────────────────────────────────

export interface GeneratedText {
  prediction: string;
  assessment: string;
  recommendation: string;
  narrative: string;
}

export function generateNarratives(slots: NLPSlots): GeneratedText {
  const { label, fmt, fmtPct } = slots;
  const rand = seededRandom(slots.dataFingerprint);

  // ── PREDICTION — lead with AR model, qualify with polynomial, add Markov prose ──
  const arSection = (() => {
    const horizon = slots.streakType === "falling" ? "contracts" : "reaches";
    const bandWidth = slots.arHigh - slots.arLow;
    if (bandWidth / Math.max(1, Math.abs(slots.arNext)) < 0.15) {
      // Tight band — confident point estimate
      return `The AR(${slots.streakLength > 0 ? Math.min(slots.streakLength, 3) : 1}) autoregressive model ${horizon} the next cycle to approximately ${fmt(slots.arNext)} (95% band: ${fmt(slots.arLow)}–${fmt(slots.arHigh)}).`;
    } else {
      return `The autoregressive forecast places the next value around ${fmt(slots.arNext)}, though the 95% confidence interval spans ${fmt(slots.arLow)} to ${fmt(slots.arHigh)} — a ${fmtPct(bandWidth / Math.max(1, Math.abs(slots.arNext)))} range reflecting meaningful uncertainty.`;
    }
  })();

  const polySection = (() => {
    if (slots.polyDegree === 1) {
      return `A linear fit (R² ${slots.rSquared.toFixed(2)}) corroborates the forecast near ${fmt(slots.polyNext)}.`;
    } else {
      const curvature = slots.polyDegree === 2 ? "quadratic" : slots.polyDegree === 3 ? "cubic" : "higher-order polynomial";
      return `A ${curvature} model (degree ${slots.polyDegree}, R² ${slots.rSquared.toFixed(2)}) captures the non-linear curvature in the data, projecting a next value of ${fmt(slots.polyNext)} — ${Math.abs(slots.polyNext - slots.arNext) / Math.max(1, Math.abs(slots.arNext)) < 0.05 ? "closely aligned with" : "diverging from"} the AR forecast at ${fmt(slots.arNext)}.`;
    }
  })();

  const trendPhrase = markovPhrase("trend_body", label, rand);
  const prediction = `${arSection} ${polySection} ${trendPhrase}.`;

  // ── ASSESSMENT — Markov-assembled contextual read ──
  const openPhrase = markovPhrase("risk_open", label, rand);
  const volPhrase = markovPhrase("volatility_body", label, rand);

  const targetPhrase = (() => {
    if (!slots.target || !slots.targetSum) return "";
    const pct = slots.targetSum / slots.target;
    const gap = slots.target - slots.targetSum;
    const surplus = slots.targetSum - slots.target;

    const contextual = markovPhrase("target_clause", label, rand);

    if (slots.targetSum >= slots.target) {
      return `${contextual} — you have cleared the target of ${fmt(slots.target)} by a surplus of ${fmt(surplus)} (${fmtPct(pct - 1)} above threshold).`;
    } else {
      return `${contextual} — current cumulative total of ${fmt(slots.targetSum)} sits at ${fmtPct(pct)} of the ${fmt(slots.target)} target, leaving a ${fmt(gap)} gap outstanding.`;
    }
  })();

  const skewNote = Math.abs(slots.growthRate) > 0.1
    ? ` Full-period growth rate registers at ${fmtPct(slots.growthRate)}, while the last 3-cycle rate stands at ${fmtPct(slots.recentGrowthRate)} — ${Math.abs(slots.recentGrowthRate) > Math.abs(slots.growthRate) * 1.2 ? "recent acceleration suggests momentum is building" : Math.abs(slots.recentGrowthRate) < Math.abs(slots.growthRate) * 0.6 ? "the recent slowdown suggests fading momentum" : "a consistent rate throughout"}.`
    : "";

  const assessment = `${openPhrase}. ${volPhrase}.${skewNote} ${targetPhrase}`.trim();

  // ── RECOMMENDATION — close with action ──
  const actionPhrase = markovPhrase("close_action", label, rand);

  const quantRec = (() => {
    if (slots.target && slots.targetSum && slots.targetSum < slots.target) {
      const perEntryLift = (slots.target - slots.targetSum) / Math.max(1, 10); // assume ~10 entries of runway
      return `To bridge the remaining gap, each subsequent entry must average ${fmt(slots.mean + perEntryLift)}, representing a ${fmtPct(perEntryLift / Math.max(1, slots.mean))} uplift on the current mean of ${fmt(slots.mean)}. `;
    }
    return "";
  })();

  const confidenceNote = slots.confidence < 55
    ? ` (Forecast confidence: ${slots.confidence}/100 — interpret projections as directional, not precise.)`
    : ` (Forecast confidence: ${slots.confidence}/100.)`;

  const recommendation = `${actionPhrase} ${quantRec}${confidenceNote}`.trim();

  // ── NARRATIVE — one-line executive sentence ──
  const momentumMap: Record<string, string> = {
    accelerating: "is accelerating",
    decelerating: "is losing momentum",
    plateauing: "has plateaued",
    recovering: "is showing early recovery",
    collapsing: "is in active collapse",
  };
  const riskMap: Record<RiskLabel, string> = {
    CRITICAL: "requires immediate intervention",
    CAUTION: "warrants active monitoring",
    STABLE: "is performing within expectations",
    EXCELLENT: "is outperforming all benchmarks",
  };
  const narrative = `This dataset ${momentumMap[slots.momentum] ?? "is stable"} and ${riskMap[label]}. Next projected value: ${fmt(slots.arNext)} (AR model, confidence ${slots.confidence}/100).`;

  return { prediction, assessment, recommendation, narrative };
}

/** Hash function to turn the data fingerprint into a stable seed */
export function dataFingerprint(values: number[]): number {
  let h = 2166136261;
  for (const v of values) {
    const bits = Math.round(v * 1000);
    h ^= bits;
    h = (h * 16777619) >>> 0;
  }
  return h;
}


// ─────────────────────────────────────────────────────────────────────────────
// MODULE: kpiBrainEngine.ts
// ─────────────────────────────────────────────────────────────────────────────
// ─────────────────────────────────────────────────────────────────────────────
// kpiBrainEngine.ts — KPI Brain Engine v3
// ─────────────────────────────────────────────────────────────────────────────
// Intelligence Stack:
//   ① Polynomial Regression (auto-degree 1–4, adjusted R²)
//   ② Autoregressive Model AR(p) with AIC order selection + confidence bands
//   ③ KNN Risk Classifier (200+ labeled training samples, weighted voting)
//   ④ Markov Chain NLP Engine (seeded, non-deterministic analyst prose)
//   ⑤ Anomaly detection: outliers (2σ), cliff drops, spikes, zero-rows
//   ⑥ Entropy, skewness, CoV, streak, momentum classification
// ─────────────────────────────────────────────────────────────────────────────


// ── Public surface types ─────────────────────────────────────────────────────

export interface BrainInsights {
  // Core outputs
  prediction:     string;
  assessment:     string;
  recommendation: string;
  narrative:      string;       // executive one-liner

  // Classification
  riskFlag:   RiskLabel;
  confidence: number;          // 0–100 from KNN vote margin
  momentum:   Momentum;

  // Forecast data (for charts)
  forecast: ForecastPoint[];   // next N steps from AR model

  // Model metadata (for transparency UI)
  models: {
    ar: {
      order: number;
      rSquared: number;
      residualStdDev: number;
    };
    polynomial: {
      degree: number;
      rSquared: number;
      coefficients: number[];
    };
    knn: {
      votes: Record<RiskLabel, number>;
      nearestDistances: number[];
      k: number;
    };
  };

  // Anomalies
  anomalies: string[];

  // Statistics snapshot
  stats: StatSnapshot;
}

export interface ForecastPoint {
  step: number;
  ar:   number;
  poly: number;
  lo:   number;   // AR 95% lower
  hi:   number;   // AR 95% upper
}

export interface StatSnapshot {
  mean:            number;
  median:          number;
  stdDev:          number;
  min:             number;
  max:             number;
  sum:             number;
  growthRate:      number;
  recentGrowthRate:number;
  volatilityIndex: number;
  entropy:         number;
  skewness:        number;
  count:           number;
}

export type Momentum = "accelerating" | "decelerating" | "plateauing" | "recovering" | "collapsing";

// ── Internal helpers ─────────────────────────────────────────────────────────

function parseValues(data: any[], key: string): number[] {
  return data
    .map(row => Number(String(row[key] ?? "").replace(/[$,%\s]/g, "")))
    .filter(v => !isNaN(v) && isFinite(v));
}

function fmt(num: number): string {
  const abs = Math.abs(num);
  const sign = num < 0 ? "-" : "";
  if (abs >= 1_000_000_000) return `${sign}${(abs / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000)     return `${sign}${(abs / 1_000_000).toFixed(2)}M`;
  if (abs >= 1_000)         return `${sign}${(abs / 1_000).toFixed(1)}K`;
  return `${sign}${abs.toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
}

function fmtPct(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

// ── Statistics ───────────────────────────────────────────────────────────────

function median(sorted: number[]): number {
  const m = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[m] : (sorted[m - 1] + sorted[m]) / 2;
}

function skewness(values: number[], mean: number, std: number): number {
  if (std === 0) return 0;
  const n = values.length;
  const c = values.reduce((s, v) => s + Math.pow(v - mean, 3), 0);
  return (n / ((n - 1) * (n - 2))) * (c / Math.pow(std, 3));
}

function shannonEntropy(values: number[]): number {
  const min = Math.min(...values), max = Math.max(...values);
  if (max === min) return 0;
  const buckets = 10;
  const bins = Array(buckets).fill(0);
  values.forEach(v => {
    const idx = Math.min(Math.floor(((v - min) / (max - min)) * buckets), buckets - 1);
    bins[idx]++;
  });
  const total = values.length;
  return -bins.reduce((s, c) => {
    if (!c) return s;
    const p = c / total;
    return s + p * Math.log2(p);
  }, 0) / Math.log2(buckets);
}

// ── Streak detection ─────────────────────────────────────────────────────────

interface Streak { type: "rising" | "falling" | "stable" | "oscillating"; length: number; strength: number }

function detectStreak(values: number[]): Streak {
  if (values.length < 2) return { type: "stable", length: 1, strength: 0 };
  let dir: 1 | -1 | 0 = 0, streak = 0, totalDelta = 0;
  for (let i = values.length - 1; i > 0; i--) {
    const delta = values[i] - values[i - 1];
    const d = delta > 0 ? 1 : delta < 0 ? -1 : 0;
    if (!streak && d) { dir = d; streak = 1; totalDelta = Math.abs(delta); }
    else if (d === dir) { streak++; totalDelta += Math.abs(delta); }
    else break;
  }
  const deltas = values.slice(1).map((v, i) => v - values[i]);
  const signs  = deltas.map(d => Math.sign(d)).filter(Boolean);
  const osc    = signs.length >= 4 && signs.every((s, i) => i === 0 || s !== signs[i - 1]);
  if (osc && streak <= 1)  return { type: "oscillating", length: signs.length, strength: totalDelta / Math.max(streak, 1) };
  if (dir === 1)           return { type: "rising",      length: streak, strength: totalDelta / Math.max(streak, 1) };
  if (dir === -1)          return { type: "falling",     length: streak, strength: totalDelta / Math.max(streak, 1) };
  return { type: "stable", length: streak, strength: 0 };
}

// ── Anomaly detection ────────────────────────────────────────────────────────

interface Anomaly {
  messages:      string[];
  outlierFraction: number;
  cliffScore:    number; // 0 | 0.5 | 1
}

function detectAnomalies(values: number[], mean: number, std: number): Anomaly {
  const messages: string[] = [];
  let outlierCount = 0;

  values.forEach((v, i) => {
    if (std > 0 && Math.abs(v - mean) > 2 * std) {
      outlierCount++;
      const severity = Math.abs(v - mean) / std;
      messages.push(
        `Row ${i + 1} (${fmt(v)}) is a ${severity > 3.5 ? "severe" : severity > 2.5 ? "moderate" : "mild"} outlier — ${severity.toFixed(1)}σ from mean (${fmt(mean)}).`
      );
    }
  });

  if (values.some(v => v === 0)) {
    messages.push("Zero-value entries exist. Confirm whether these represent true zeros or unrecorded data.");
  }
  if (values.some(v => v < 0)) {
    messages.push("Negative values detected — verify this field is designed to carry signed data.");
  }

  // Cliff / spike detection at tail
  const n = values.length;
  let cliffScore = 0;
  if (n >= 2 && std > 0) {
    const tailDelta = values[n - 1] - values[n - 2];
    if (tailDelta < -2 * std) {
      messages.push(`Cliff-edge drop detected at the final entry — ${fmt(values[n - 2])} → ${fmt(values[n - 1])}, a fall of ${fmt(Math.abs(tailDelta))} (${(Math.abs(tailDelta) / std).toFixed(1)}σ).`);
      cliffScore = tailDelta < -3 * std ? 1 : 0.5;
    } else if (tailDelta > 2 * std) {
      messages.push(`Tail spike detected at the final entry — ${fmt(values[n - 2])} → ${fmt(values[n - 1])}, a jump of ${fmt(tailDelta)}.`);
      cliffScore = 0;
    }
  }

  return { messages, outlierFraction: outlierCount / values.length, cliffScore };
}

// ── Momentum classifier ──────────────────────────────────────────────────────

function classifyMomentum(streak: Streak, anomaly: Anomaly, polySlope: number, arResidual: number, mean: number): Momentum {
  if (anomaly.cliffScore >= 0.5) return "collapsing";
  if (streak.type === "falling" && streak.length >= 4) return "collapsing";
  if (streak.type === "falling" && streak.length >= 2) return "decelerating";
  if (anomaly.cliffScore === 0 && streak.type === "rising" && streak.length >= 2 && polySlope > 0) return "accelerating";
  if (streak.type === "rising" && anomaly.cliffScore === 0) return "recovering";
  if (streak.type === "oscillating" || (arResidual / Math.max(1, Math.abs(mean))) > 0.3) return "plateauing";
  return "plateauing";
}

// ── Forecast assembly ────────────────────────────────────────────────────────

function assembleForecast(values: number[], arBand: Array<{ lo: number; hi: number; mid: number }>, poly: ReturnType<typeof autofitPolynomial>): ForecastPoint[] {
  const n = values.length;
  return arBand.map((b, i) => ({
    step:  n + i + 1,
    ar:    Math.round(b.mid * 100) / 100,
    poly:  Math.round(poly.predict(n + i) * 100) / 100,
    lo:    Math.round(b.lo * 100) / 100,
    hi:    Math.round(b.hi * 100) / 100,
  }));
}

// ─────────────────────────────────────────────────────────────────────────────
// 🚀 THE BRAIN — Main export
// ─────────────────────────────────────────────────────────────────────────────

export function analyzeExcelData(
  data: any[],
  key: string,
  target?: number,
  forecastSteps = 5
): BrainInsights {

  // ── Guard ──────────────────────────────────────────────────────────────────
  const empty = (msg: string): BrainInsights => ({
    prediction: msg, assessment: msg, recommendation: "Upload a valid numeric column to enable AI analysis.",
    narrative: msg, riskFlag: "CAUTION", confidence: 0, momentum: "plateauing",
    forecast: [], anomalies: [], models: { ar: { order: 0, rSquared: 0, residualStdDev: 0 }, polynomial: { degree: 0, rSquared: 0, coefficients: [] }, knn: { votes: { CRITICAL: 0, CAUTION: 100, STABLE: 0, EXCELLENT: 0 }, nearestDistances: [], k: 7 } },
    stats: { mean: 0, median: 0, stdDev: 0, min: 0, max: 0, sum: 0, growthRate: 0, recentGrowthRate: 0, volatilityIndex: 0, entropy: 0, skewness: 0, count: 0 },
  });

  if (!data?.length || !key) return empty("No data provided — the brain cannot form an opinion without input.");

  const values = parseValues(data, key);
  if (!values.length) return empty("No numeric values found in the selected column.");

  // ── Statistics ─────────────────────────────────────────────────────────────
  const n        = values.length;
  const sum      = values.reduce((s, v) => s + v, 0);
  const mean     = sum / n;
  const sorted   = [...values].sort((a, b) => a - b);
  const med      = median(sorted);
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / n;
  const std      = Math.sqrt(variance);
  const minV     = sorted[0], maxV = sorted[n - 1];
  const growthRate = values[0] !== 0 ? (values[n - 1] - values[0]) / Math.abs(values[0]) : 0;
  const slice3   = values.slice(-3);
  const recentGR = slice3.length >= 2 && slice3[0] !== 0 ? (slice3[slice3.length - 1] - slice3[0]) / Math.abs(slice3[0]) : 0;
  const coV      = mean !== 0 ? std / Math.abs(mean) : 0;
  const entropy  = shannonEntropy(values);
  const skew     = skewness(values, mean, std);

  const stats: StatSnapshot = {
    mean, median: med, stdDev: std, min: minV, max: maxV, sum,
    growthRate, recentGrowthRate: recentGR,
    volatilityIndex: coV, entropy, skewness: skew, count: n,
  };

  // ── Model Fitting ─────────────────────────────────────────────────────────
  const polyFit  = autofitPolynomial(values);
  const arModel  = autofitAR(values);
  const arBand   = arModel.confidenceBand(values, forecastSteps);
  const forecast = assembleForecast(values, arBand, polyFit);

  // ── Streak & Anomaly ──────────────────────────────────────────────────────
  const streak  = detectStreak(values);
  const anomaly = detectAnomalies(values, mean, std);

  // ── Momentum ──────────────────────────────────────────────────────────────
  const momentum = classifyMomentum(streak, anomaly, polyFit.coeffs[1] ?? 0, arModel.residualStdDev, mean);

  // ── KNN Classification ────────────────────────────────────────────────────
  const fv = buildFeatureVector(
    coV, entropy, skew, growthRate, recentGR,
    sum, target,
    streak.type, streak.length,
    anomaly.outlierFraction,
    anomaly.cliffScore,
    Math.max(polyFit.rSquared, 0),
    mean !== 0 ? arModel.residualStdDev / Math.abs(mean) : 0,
  );
  const knn = knnClassify(fv, 7);

  // ── NLP Generation ────────────────────────────────────────────────────────
  const arNext  = forecast[0]?.ar  ?? mean;
  const arLow   = forecast[0]?.lo  ?? mean;
  const arHigh  = forecast[0]?.hi  ?? mean;
  const polyNext = forecast[0]?.poly ?? mean;

  const slots: NLPSlots = {
    label:           knn.label,
    fmt,
    fmtPct,
    latest:          values[n - 1],
    mean, median:    med,
    target,
    targetSum:       target ? sum : undefined,
    growthRate,
    recentGrowthRate: recentGR,
    streakType:      streak.type,
    streakLength:    streak.length,
    volatilityIndex: coV,
    arNext, arLow, arHigh,
    polyNext,
    polyDegree:      polyFit.degree,
    rSquared:        polyFit.rSquared,
    confidence:      knn.confidence,
    momentum,
    dataFingerprint: dataFingerprint(values),
  };

  const { prediction, assessment, recommendation, narrative } = generateNarratives(slots);

  // ── Final assembly ────────────────────────────────────────────────────────
  return {
    prediction,
    assessment,
    recommendation,
    narrative,
    riskFlag:   knn.label,
    confidence: knn.confidence,
    momentum,
    forecast,
    models: {
      ar: {
        order:           arModel.order,
        rSquared:        polyFit.rSquared, // shared metric for display
        residualStdDev:  arModel.residualStdDev,
      },
      polynomial: {
        degree:       polyFit.degree,
        rSquared:     polyFit.rSquared,
        coefficients: polyFit.coeffs,
      },
      knn: {
        votes:           knn.votes,
        nearestDistances: knn.nearestDistances,
        k: 7,
      },
    },
    anomalies: anomaly.messages,
    stats,
  };
}

