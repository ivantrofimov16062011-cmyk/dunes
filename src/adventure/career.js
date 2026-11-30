// Прогресс игрока: опыт, уровни, деньги, гараж, медали, артефакты. Хранится локально.
const KEY = 'barkhan.career.v1';

const DEFAULT = {
  xp: 0, level: 1, credits: 15000, skillTotal: 0,
  cars: ['raid'], parts: {}, // parts[carId][key] = [индексы купленных вариантов]
  medals: {}, // id → 0..3 (бронза..золото) и лучший результат
  best: {}, done: {}, artifacts: [], discovered: [], seenIntro: false, infinite: true, infiniteChosen: false,
};

export function xpForLevel(l) { return 1000 + 450 * (l - 1); }

export class Career {
  constructor() {
    this.listeners = [];
    try { this.s = { ...DEFAULT, ...(JSON.parse(localStorage.getItem(KEY)) || {}) }; } catch { this.s = structuredClone(DEFAULT); }
    // бесконечные кредиты включены, пока игрок сам их не выключит
    if (!this.s.infiniteChosen) this.s.infinite = true;
  }
  save() { try { localStorage.setItem(KEY, JSON.stringify(this.s)); } catch { /* нет хранилища */ } }
  on(fn) { this.listeners.push(fn); }
  emit(type, data) { for (const f of this.listeners) f(type, data); }

  get level() { return this.s.level; }
  get credits() { return this.s.infinite ? Infinity : this.s.credits; }
  setInfinite(on) { this.s.infinite = !!on; this.s.infiniteChosen = true; this.save(); this.emit('credits', 0); }
  get xpInLevel() { return this.s.xp; }
  get xpNeed() { return xpForLevel(this.s.level); }

  addXP(n) {
    this.s.xp += Math.round(n);
    while (this.s.xp >= xpForLevel(this.s.level)) {
      this.s.xp -= xpForLevel(this.s.level);
      this.s.level++;
      const bonus = 2500 + this.s.level * 500;
      this.s.credits += bonus;
      this.emit('levelup', { level: this.s.level, bonus });
    }
    this.save();
  }
  addCredits(n) { this.s.credits += Math.round(n); this.save(); this.emit('credits', n); }
  spend(n) { if (this.s.infinite) return true; if (this.s.credits < n) return false; this.s.credits -= n; this.save(); this.emit('credits', -n); return true; }

  ownsCar(id) { return this.s.cars.includes(id); }
  buyCar(id, price) { if (this.ownsCar(id)) return true; if (!this.spend(price)) return false; this.s.cars.push(id); this.save(); return true; }
  ownsPart(car, key, idx, stockIdx) {
    if (idx === stockIdx) return true;
    return (this.s.parts[car]?.[key] || []).includes(idx);
  }
  buyPart(car, key, idx, price) {
    if (!this.spend(price)) return false;
    this.s.parts[car] = this.s.parts[car] || {};
    (this.s.parts[car][key] = this.s.parts[car][key] || []).push(idx);
    this.save();
    return true;
  }

  medal(id) { return this.s.medals[id] ?? -1; }
  setResult(id, medal, best, higherBetter) {
    const prev = this.s.best[id];
    if (prev === undefined || (higherBetter ? best > prev : best < prev)) this.s.best[id] = best;
    const improved = medal > (this.s.medals[id] ?? -1);
    if (improved) this.s.medals[id] = medal;
    this.save();
    return improved;
  }
  completeExpedition(id) { const first = !this.s.done[id]; this.s.done[id] = true; this.save(); return first; }
  hasArtifact(id) { return this.s.artifacts.includes(id); }
  addArtifact(id) { if (!this.hasArtifact(id)) { this.s.artifacts.push(id); this.save(); } }
  reset() { this.s = structuredClone(DEFAULT); this.save(); }
}
