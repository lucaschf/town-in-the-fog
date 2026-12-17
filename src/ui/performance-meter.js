/** Press P to see frame rate, slowest frame, script time and GPU. */
export class PerformanceMeter {
  constructor(element, gl) {
    this.element = element;
    this.gl = gl;
    this.active = false;
  }

  toggle() {
    this.active = !this.active;
    this.element.textContent = this.active ? '...' : '';
    this.reset();
  }

  reset() {
    this.frames = 0;
    this.elapsed = 0;
    this.slowest = 0;
    this.script = 0;
  }

  add(frameTime, scriptTime) {
    if (!this.active) return;
    this.frames++;
    this.elapsed += frameTime;
    this.slowest = Math.max(this.slowest, frameTime);
    this.script += scriptTime;
    if (this.elapsed < 2000) return;
    const { width, height, gpuName } = this.gl;
    this.element.textContent = [
      `${Math.round((this.frames * 1000) / this.elapsed)} fps`,
      `slowest ${this.slowest.toFixed(0)} ms`,
      `script ${(this.script / this.frames).toFixed(1)} ms`,
      `${width}×${height}`,
      gpuName,
    ].join(' · ');
    this.reset();
  }
}
