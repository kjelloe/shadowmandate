// test/sound_context.js — a stand-in audio context that writes down everything it is told,
// and the page round it. Time stands still until a test moves it.

export function fakeAudio() {
  const made = [], log = [];
  class Param {
    constructor(owner, name, value) { Object.assign(this, { owner, name, held: value, calls: [] }); }
    get value() { return this.held; }
    set value(v) { this.held = v; this.note("value", v); }
    note(call, ...args) {
      for (const a of args) if (!Number.isFinite(a)) throw new TypeError(`${this.owner}.${this.name}.${call}(${args})`);
      this.calls.push([call, ...args]); log.push([this.owner, this.name, call, ...args]);
    }
    setValueAtTime(v, t) { this.held = v; this.note("set", v, t); }
    linearRampToValueAtTime(v, t) { this.held = v; this.note("line", v, t); }
    exponentialRampToValueAtTime(v, t) { if (v <= 0) throw new RangeError("exponential ramp to zero"); this.held = v; this.note("curve", v, t); }
    setTargetAtTime(v, t, tau) { this.held = v; this.note("target", v, t, tau); }
    cancelScheduledValues(t) { this.note("cancel", t); }
  }
  const PARAMS = { Gain: { gain: 1 }, Oscillator: { frequency: 440 }, BufferSource: { playbackRate: 1 }, BiquadFilter: { frequency: 350, Q: 1 },
    StereoPanner: { pan: 0 }, DynamicsCompressor: { threshold: -24, knee: 30, ratio: 12, attack: 0, release: 0.25 }, WaveShaper: {} };
  class Context {
    constructor() { this.currentTime = 0; this.state = "running"; this.sampleRate = 8000; this.destination = { kind: "Destination", into: [] }; this.nodes = []; made.push(this); }
    node(kind) {
      const n = { kind, into: [], live: true };
      const id = `${kind}${this.nodes.length}`;
      for (const [name, v] of Object.entries(PARAMS[kind])) n[name] = new Param(id, name, v);
      n.connect = (to) => { n.into.push(to); log.push([id, "connect"]); };
      n.disconnect = () => { n.into = []; n.live = false; };
      n.start = (t, offset) => { n.startedAt = t; log.push([id, "start", n.type ?? "noise", t, offset ?? 0]); };
      n.stop = (t) => { n.stopsAt = t; log.push([id, "stop", t]); };
      this.nodes.push(n);
      return n;
    }
    createBuffer(_, length, rate) { const data = new Float32Array(length); return { length, sampleRate: rate, getChannelData: () => data }; }
    async resume() { this.state = "running"; }
    async suspend() { this.state = "suspended"; }
  }
  for (const kind of Object.keys(PARAMS)) Context.prototype[`create${kind}`] = function make() { return this.node(kind); };
  return { Context, made, log };
}

export function fakePage({ active = true } = {}) {
  const heard = {};
  return {
    hidden: false,
    defaultView: { navigator: { userActivation: { isActive: active } } },
    addEventListener: (type, fn) => { (heard[type] ??= []).push(fn); },
    querySelectorAll: () => [],
    fire(type, more = {}) { for (const fn of heard[type] ?? []) fn({ type, ...more }); },
  };
}

export function fakeStorage(start = {}) {
  const kept = { ...start };
  return { kept, getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); } };
}
