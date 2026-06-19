/**
 * IRT (Item Response Theory) Engine
 * Implements the 3-Parameter Logistic (3PL) model for Computer Adaptive Testing (CAT)
 *
 * Model: P(θ) = c + (1 - c) / (1 + exp(-1.702 * a * (θ - b)))
 *
 * Parameters:
 *   a = discrimination (how well the item separates ability levels, typically 0.5–2.0)
 *   b = difficulty    (the ability level at which P = 0.5, typically -3 to +3)
 *   c = pseudo-guessing (lower asymptote, typically 0.0–0.35 for MCQ)
 *   θ = latent trait / ability estimate (standard normal scale)
 */

export interface IRTParams {
  a: number // discrimination
  b: number // difficulty
  c: number // guessing
}

export interface CATState {
  theta: number          // current ability estimate
  thetaSE: number        // standard error of theta
  usedQuestionIds: string[]
  responses: Array<{ questionId: string; correct: boolean; theta: number }>
}

// ─── Core 3PL probability ────────────────────────────────────────────────────

export function irtProbability(params: IRTParams, theta: number): number {
  const { a, b, c } = params
  return c + (1 - c) / (1 + Math.exp(-1.702 * a * (theta - b)))
}

// ─── Fisher Information ──────────────────────────────────────────────────────
// The amount of information an item provides at a given ability level

export function itemInformation(params: IRTParams, theta: number): number {
  const p = irtProbability(params, theta)
  const q = 1 - p
  const { a, c } = params

  // Guard against division by zero when p is exactly 0
  if (p <= 0) return 0

  const inner = (p - c) / (1 - c)
  return (1.702 ** 2 * a ** 2 * q * inner ** 2) / p
}

// ─── Maximum Likelihood Estimation (MLE) theta update ───────────────────────
// Newton-Raphson step: θ_new = θ_old + L'(θ) / I(θ)

export function updateTheta(
  currentTheta: number,
  responses: Array<{ params: IRTParams; correct: boolean }>
): { theta: number; se: number } {
  // Clamp theta to prevent extreme values
  let theta = Math.max(-4, Math.min(4, currentTheta))

  // Run up to 20 Newton-Raphson iterations
  for (let iter = 0; iter < 20; iter++) {
    let firstDerivative = 0
    let secondDerivative = 0

    for (const { params, correct } of responses) {
      const p = irtProbability(params, theta)
      const q = 1 - p
      const { a, c } = params

      if (p <= 0 || p >= 1) continue

      const w = (1.702 * a * (p - c)) / (1 - c)

      firstDerivative += w * ((correct ? 1 : 0) - p) / (p * q)
      secondDerivative -= w ** 2 / (p * q)
    }

    if (secondDerivative === 0) break

    const step = firstDerivative / Math.abs(secondDerivative)
    theta = Math.max(-4, Math.min(4, theta + step))

    if (Math.abs(step) < 0.001) break
  }

  // Standard error = 1 / sqrt(total information)
  const totalInfo = responses.reduce(
    (sum, { params }) => sum + itemInformation(params, theta),
    0
  )
  const se = totalInfo > 0 ? 1 / Math.sqrt(totalInfo) : 2.0

  return { theta, se }
}

// ─── Ability estimation with warm start ─────────────────────────────────────
// EAP (Expected A Posteriori) for early responses before MLE is stable

export function eapEstimate(
  responses: Array<{ params: IRTParams; correct: boolean }>,
  priorMean = 0,
  priorSD = 1
): { theta: number; se: number } {
  if (responses.length === 0) return { theta: priorMean, se: priorSD }

  // Quadrature points
  const points = 41
  const range = 4
  const weights: number[] = []
  const thetas: number[] = []

  for (let i = 0; i < points; i++) {
    const t = -range + (2 * range * i) / (points - 1)
    thetas.push(t)
    // Prior weight (normal distribution)
    weights.push(Math.exp(-0.5 * ((t - priorMean) / priorSD) ** 2))
  }

  // Likelihood at each quadrature point
  const likelihoods = thetas.map((t) => {
    let logL = 0
    for (const { params, correct } of responses) {
      const p = Math.max(1e-10, Math.min(1 - 1e-10, irtProbability(params, t)))
      logL += correct ? Math.log(p) : Math.log(1 - p)
    }
    return Math.exp(logL)
  })

  // Posterior = likelihood × prior
  const posterior = thetas.map((_, i) => likelihoods[i] * weights[i])
  const totalPosterior = posterior.reduce((a, b) => a + b, 0)

  if (totalPosterior === 0) return { theta: priorMean, se: priorSD }

  // EAP = weighted mean
  const theta = thetas.reduce((sum, t, i) => sum + t * posterior[i], 0) / totalPosterior

  // SE = sqrt(weighted variance)
  const variance =
    thetas.reduce((sum, t, i) => sum + (t - theta) ** 2 * posterior[i], 0) / totalPosterior

  return { theta, se: Math.sqrt(variance) }
}

// ─── CAT question selection ──────────────────────────────────────────────────
// Select the question with maximum Fisher information at current theta

export interface CATQuestion {
  id: string
  irtParams: IRTParams | null
  difficulty: string
}

const DIFFICULTY_THETA: Record<string, number> = {
  easy:   -1.5,
  medium:  0.0,
  hard:    1.5,
  expert:  2.5,
}

// Default IRT params when not calibrated
function defaultParams(difficulty: string): IRTParams {
  return {
    a: 1.0,
    b: DIFFICULTY_THETA[difficulty] ?? 0,
    c: 0.25,
  }
}

export function selectNextQuestion(
  catState: CATState,
  availableQuestions: CATQuestion[]
): CATQuestion | null {
  const unused = availableQuestions.filter(
    (q) => !catState.usedQuestionIds.includes(q.id)
  )
  if (unused.length === 0) return null

  let bestQuestion: CATQuestion | null = null
  let bestInfo = -Infinity

  for (const q of unused) {
    const params = q.irtParams ?? defaultParams(q.difficulty)
    const info = itemInformation(params, catState.theta)
    if (info > bestInfo) {
      bestInfo = info
      bestQuestion = q
    }
  }

  return bestQuestion
}

// ─── Stopping criteria ───────────────────────────────────────────────────────

export interface CATStoppingCriteria {
  maxItems: number         // hard stop
  minItems: number         // minimum before SE-based stop
  targetSE: number         // stop when SE falls below this (e.g. 0.3)
  maxTime?: number         // seconds
}

export function shouldStopCAT(
  catState: CATState,
  criteria: CATStoppingCriteria
): { stop: boolean; reason?: string } {
  const count = catState.usedQuestionIds.length

  if (count >= criteria.maxItems) {
    return { stop: true, reason: 'max_items' }
  }

  if (count >= criteria.minItems && catState.thetaSE <= criteria.targetSE) {
    return { stop: true, reason: 'precision_reached' }
  }

  return { stop: false }
}

// ─── Initialize a fresh CAT state ────────────────────────────────────────────

export function initCATState(): CATState {
  return {
    theta: 0,        // start at average ability
    thetaSE: 2.0,    // high uncertainty initially
    usedQuestionIds: [],
    responses: [],
  }
}

// ─── Process a response and update theta ────────────────────────────────────

export function processCATResponse(
  catState: CATState,
  questionId: string,
  irtParams: IRTParams | null,
  correct: boolean,
  difficulty: string
): CATState {
  const params = irtParams ?? defaultParams(difficulty)
  const allResponses = [
    ...catState.responses.map((r) => ({
      params: r.correct
        ? defaultParams('medium') // approximate if params not stored
        : defaultParams('medium'),
      correct: r.correct,
    })),
    { params, correct },
  ]

  // Use EAP for first 5 items, MLE after
  const estimate =
    allResponses.length < 5
      ? eapEstimate(allResponses)
      : updateTheta(catState.theta, allResponses)

  return {
    theta: estimate.theta,
    thetaSE: estimate.se,
    usedQuestionIds: [...catState.usedQuestionIds, questionId],
    responses: [
      ...catState.responses,
      { questionId, correct, theta: estimate.theta },
    ],
  }
}

// ─── Convert theta to ability description ────────────────────────────────────

export function thetaToAbilityLabel(theta: number): string {
  if (theta >= 2.0)  return 'Exceptional'
  if (theta >= 1.0)  return 'Advanced'
  if (theta >= 0.0)  return 'Proficient'
  if (theta >= -1.0) return 'Developing'
  return 'Beginner'
}

// ─── Score CAT result to percentage ─────────────────────────────────────────
// Convert theta to a 0-100 score using the normal CDF

export function thetaToScore(theta: number): number {
  // Map theta (-4 to +4) linearly to 0-100, clipped
  const score = ((theta + 4) / 8) * 100
  return Math.max(0, Math.min(100, Math.round(score)))
}
