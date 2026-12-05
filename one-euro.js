const alpha = (cutoff, dt) => {
  const rate = 2 * Math.PI * cutoff * dt;
  return rate / (rate + 1);
};

export class OneEuro {
  constructor(minCutoff, beta, dCutoff = 1) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.reset();
  }

  reset() {
    this.time = undefined;
    this.value = undefined;
    this.derivative = 0;
  }

  filter(value, time) {
    if (this.time === undefined) {
      this.time = time;
      this.value = value;
      return value;
    }
    const dt = time - this.time;
    if (dt <= 0) return this.value;
    const derivative = (value - this.value) / dt;
    this.derivative += alpha(this.dCutoff, dt) * (derivative - this.derivative);
    const cutoff = this.minCutoff + this.beta * Math.abs(this.derivative);
    this.value += alpha(cutoff, dt) * (value - this.value);
    this.time = time;
    return this.value;
  }
}

export class OneEuroVector {
  constructor(minCutoff, beta, dCutoff = 1) {
    this.axes = Array.from({ length: 3 }, () => new OneEuro(minCutoff, beta, dCutoff));
  }

  reset() {
    this.axes.forEach(axis => axis.reset());
  }

  filter({ x, y, z = 0 }, time) {
    return {
      x: this.axes[0].filter(x, time),
      y: this.axes[1].filter(y, time),
      z: this.axes[2].filter(z, time)
    };
  }
}
