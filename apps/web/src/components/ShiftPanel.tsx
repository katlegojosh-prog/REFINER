import { eventLine, type ProductEvent } from "../data/productEvents";
import {
  shiftProgress,
  type ShiftJob,
  type ShiftJobId,
  type ShiftTicks,
} from "../today/shift";

type Props = {
  jobs: readonly ShiftJob[];
  ticks: ShiftTicks;
  onTick: (id: ShiftJobId) => void;
  /** The shop's own log, newest first. Empty for the demo. */
  events?: readonly ProductEvent[];
  /** One plain line when the shop's log could not be read. */
  eventsNote?: string | null;
};

/**
 * "This shift": one progress line, with a tick for each job.
 *
 * The line sits above the shelf spine, so the day's work and the day's dates
 * are read together. Every job comes from the shop's own rows, never from a new
 * service, and a job with nothing to do shows as done.
 */
export function ShiftPanel({
  jobs,
  ticks,
  onTick,
  events = [],
  eventsNote = null,
}: Props) {
  const done = shiftProgress(jobs, ticks);

  return (
    <section className="card shift-line" aria-label="This shift">
      <span className="shift-line__name">This shift</span>

      <ul className="shift-line__jobs">
        {jobs.map((job) => {
          const ticked = Boolean(ticks[job.id]);
          const isDone = job.autoDone || ticked;
          const classes = ["shift-chip"];
          if (isDone) classes.push("is-done");

          return (
            <li key={job.id}>
              <label className={classes.join(" ")} title={job.detail}>
                <input
                  type="checkbox"
                  checked={isDone}
                  disabled={job.autoDone}
                  onChange={() => onTick(job.id)}
                  aria-label={`Done: ${job.title}`}
                />
                <span className="shift-chip__box" aria-hidden="true">
                  ✓
                </span>
                <span className="shift-chip__name">{job.title}</span>
              </label>
            </li>
          );
        })}
      </ul>

      <span className="shift-line__count">
        {done} of {jobs.length} done
      </span>

      {eventsNote ? <p className="note shift-line__note">{eventsNote}</p> : null}

      {events.length > 0 ? (
        <details className="shift-line__log">
          <summary>What changed</summary>
          <ol aria-label="What changed">
            {events.map((event) => (
              <li key={event.id}>{eventLine(event)}</li>
            ))}
          </ol>
        </details>
      ) : null}
    </section>
  );
}
