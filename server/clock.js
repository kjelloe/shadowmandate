// server/clock.js — the date the world goes by (S10). Seasons, sleep and how long somebody
// is away are measured by the calendar, and a machine's clock can be set wrong, put right
// or stand still. Whatever only measures how long something takes asks `steady` instead.

export const steady = () => performance.now();

const MINUTE = 60_000;
const said = (ms) => (ms < 2 * 60 * MINUTE ? `${Math.round(ms / MINUTE)} minutes` : ms < 48 * 60 * MINUTE
  ? `${Math.round(ms / 60 / MINUTE)} hours` : `${Math.round(ms / 1440 / MINUTE)} days`);

// It never goes back: behind the clock it stood at, it goes on at its own pace until the
// clock has caught up. And it does not jump far ahead on one reading: more than `jumpMs`
// has to stay so for `confirmMs`. `seen`: when a server last went by this calendar.
export class Calendar {
  constructor({ seen = null, wall = Date.now, steady: count = steady, jumpMs, confirmMs, say = (line) => console.error(line) }) {
    Object.assign(this, { wall, steady: count, jumpMs, confirmMs, say });
    this.at = seen ?? wall();
    this.mark = count();
    this.isBehind = false;
    // A jump that is not believed yet. `settled`, once it is known: how much of it was true.
    this.doubt = null;
  }

  now() {
    const count = this.steady(), due = this.at + count - this.mark, ahead = this.wall() - due;
    this.mark = count;
    if (ahead < -MINUTE !== this.isBehind) {
      this.isBehind = !this.isBehind;
      if (this.isBehind) this.say(`the clock has gone back by ${said(-ahead)}: the world goes on from ${new Date(due).toISOString()} until it has caught up`);
    }
    this.at = this.believes(ahead, count) ? Math.max(due, due + ahead) : due;
    return Math.floor(this.at);
  }

  believes(ahead, count) {
    if (ahead <= this.jumpMs) {
      if (this.doubt) {
        this.say("the clock is right again");
        this.settle(0);
      }
      return true;
    }
    if (!this.doubt || Math.abs(ahead - this.doubt.by) > MINUTE) {
      this.say(`the clock is ${said(ahead)} ahead of what it was: believed when it stays so for ${this.confirmMs / 1000} seconds`);
      this.doubt = Object.assign(this.doubt ?? {}, { by: ahead, since: count });
    }
    if (count - this.doubt.since < this.confirmMs) return false;
    this.say(`the clock stays ${said(ahead)} ahead, so that is the date`);
    this.settle(ahead);
    return true;
  }

  settle(ms) {
    this.doubt.settled = ms;
    this.doubt = null;
  }
}
