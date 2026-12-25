// server/population.js — how many people a world has, in one word (D78/Q99).
//
// Anybody may read this, and who is a person is never disclosed (D68). A band
// that moved when somebody left would name him: his Firm turns protected, or
// stops, at that same moment. So it moves only at fixed times, and says the most
// people there were at once in the period before. Somebody who leaves is still
// counted for one whole period after the one he left in.

export class PopulationBand {
  constructor(cfg, now) {
    this.periodMs = cfg.updateSeconds * 1000;
    this.busyPct = cfg.busyPct;
    this.now = now;
    this.restart(0);
  }

  // From nothing: a world that slept had nobody, and that it woke is public.
  restart(count, absent = 0) {
    this.since = this.now();
    this.count = this.peak = this.shown = count;
    this.absent = this.fewestAbsent = this.shownAbsent = absent;
    this.fullUntil = 0;
  }

  // `absent`: places kept for people who are not here (D79/Q103). They leave fewer
  // for everybody else, and move at the same fixed times as the count.
  observe(count, absent = 0) {
    this.roll();
    this.count = count;
    this.peak = Math.max(this.peak, count);
    this.absent = absent;
    this.fewestAbsent = Math.min(this.fewestAbsent, absent);
  }

  roll() {
    const periods = Math.floor((this.now() - this.since) / this.periodMs);
    if (periods < 1) return;
    this.shown = periods === 1 ? this.peak : this.count;
    this.shownAbsent = periods === 1 ? this.fewestAbsent : this.absent;
    this.peak = this.count;
    this.fewestAbsent = this.absent;
    this.since += periods * this.periodMs;
  }

  // `capacity` is the number of Firms people can have. No room is said at once,
  // because a newcomer would be turned away (D50); room again waits for its time.
  read(capacity, room) {
    this.roll();
    if (!room) this.fullUntil = this.since + this.periodMs;
    if (this.now() < this.fullUntil) return "full";
    if (this.shown === 0) return "empty";
    return this.shown * 100 >= (capacity - this.shownAbsent) * this.busyPct ? "busy" : "few";
  }
}
