import { useEffect, useState } from "react";

import { LESSONS, lessonAt, slotOf } from "../content/lessons";
import type { LessonTarget } from "../content/lessons";

type Props = {
  now: Date;
  onOpen: (where: LessonTarget) => void;
};

/**
 * One lesson at a time. The slot rotates every three hours; the arrow asks for
 * the next one without spending a slot, so it does not count towards the day.
 */
export function LessonCard({ now, onOpen }: Props) {
  const [step, setStep] = useState(0);
  const slot = slotOf(now);
  const lesson = lessonAt(LESSONS, now, step);

  // A new slot starts again at the day's lesson.
  useEffect(() => {
    setStep(0);
  }, [slot]);

  return (
    <section className="card lesson" aria-label="Lesson">
      <header className="card__head">
        <h2>Learn</h2>
        <span className="tag tag--local">{lesson.theme}</span>
      </header>

      <p className="lesson__title">{lesson.title}</p>
      <p className="lesson__text">{lesson.lesson}</p>
      <p className="lesson__why">{lesson.why}</p>

      <div className="form__actions">
        <button
          className="btn btn--primary"
          type="button"
          onClick={() => onOpen(lesson.where)}
        >
          Show me
        </button>
        <button
          className="btn btn--ghost btn--small"
          type="button"
          aria-label="Next lesson"
          onClick={() => setStep((value) => value + 1)}
        >
          Next lesson →
        </button>
      </div>
    </section>
  );
}
