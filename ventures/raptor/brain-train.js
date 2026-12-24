/* A small model that really trains in the browser, on made-up deals. For each deal it guesses the chance of a reply, sees what happened and
   corrects itself (logistic regression, one step per deal). Two companies start equal and train on different deals. */
export const TRIGGERS = ['opened a new site', 'raised funding', 'is hiring in sales', 'has a new CEO'];
export const KINDS = ['A logistics company', 'A clinic', 'A software company'];
export const STYLES = ['a short question', 'a case study'];
export const LESSONS = ['Opened a new site', 'Raised funding', 'Hiring in sales', 'New CEO', 'Short question email', 'Case study email'];
const PICK = [0, 1, 2, 3, 7, 8];                       // the lessons above, as positions in the weights
// how each invented market really behaves; the models never see these numbers
const TRUTH = { yours: [2.2, -0.5, 0.7, -1.9, 1.3, -1.2, 0, 1.0, -1.0], theirs: [0.5, 2.1, -1.6, -0.5, 0.2, 0.9, -1.1, -0.6, 0.6] };
export const TOTAL = 400;
const sig = (x) => 1 / (1 + Math.exp(-x));
const rng = (s) => () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const deal = (r) => [Math.floor(r() * 4), 4 + Math.floor(r() * 3), 7 + Math.floor(r() * 2)];
const sum = (w, d) => w[d[0]] + w[d[1]] + w[d[2]];
export class Brain {
  constructor(who, seed) { this.truth = TRUTH[who]; this.r = rng(seed); this.w = Array(9).fill(0); this.n = 0;
    const t = rng(99); this.exam = Array.from({ length: 700 }, () => [deal(t), deal(t)]).filter(([a, b]) => Math.abs(sum(this.truth, a) - sum(this.truth, b)) > 0.3); }
  learn() { const d = deal(this.r), guess = sig(sum(this.w, d)), won = this.r() < sig(sum(this.truth, d)), err = (won ? 1 : 0) - guess, rate = 0.34 / Math.sqrt(1 + this.n / 60);
    d.forEach((k) => { this.w[k] += rate * err; }); this.n++; return { d, guess, won, err }; }
  // shown two prospects, how often does it pick the better one? 0.5 is a coin toss
  score(w = this.w) { let s = 0; for (const [a, b] of this.exam) { const m = sum(w, a) - sum(w, b); s += Math.abs(m) < 1e-9 ? 0.5 : (m > 0) === (sum(this.truth, a) > sum(this.truth, b)) ? 1 : 0; } return s / this.exam.length; }
  lessons() { return PICK.map((k) => this.w[k]); }
}
