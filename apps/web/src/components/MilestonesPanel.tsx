import { headlineScore, countMarks, MISSIONS, MARK_META, NEEDS_YOU, TOTAL_MILESTONES } from "../content/milestones";

export function MilestonesPanel() {
  const { done, part, open } = countMarks();
  const score = headlineScore();

  return (
    <section className="card card--tight" aria-label="Progress">
      <div className="card__head">
        <h2>Progress</h2>
        <strong style={{ textTransform: "none" }}>{score} of {TOTAL_MILESTONES}</strong>
      </div>

      <p className="empty" style={{ margin: 0 }}>
        {done} done · {part} part · {open} open
      </p>

      {MISSIONS.map((mission) => (
        <section key={mission.id} className="card card--tight" style={{ padding: "var(--s-3)" }}>
          <div className="card__head" style={{ marginBottom: "var(--s-2)" }}>
            <h2>{mission.title}</h2>
            <span className="tag tag--local">{mission.id}</span>
          </div>
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "var(--s-2)" }}>
            {mission.milestones.map((milestone) => {
              const meta = MARK_META[milestone.mark];
              return (
                <li
                  key={milestone.id}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "auto 1fr",
                    gap: "var(--s-2)",
                    alignItems: "start",
                  }}
                >
                  <span style={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                    {milestone.id}
                  </span>
                  <div>
                    <div style={{ fontWeight: 700 }}>{milestone.title}</div>
                    <div style={{ fontSize: "var(--fs-small)", color: "var(--muted)" }}>
                      {meta.word} {meta.symbol} · {milestone.note}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <section className="card card--tight">
        <div className="card__head">
          <h2>What needs you</h2>
        </div>
        <ul style={{ margin: 0, paddingLeft: "var(--s-4)" }}>
          {NEEDS_YOU.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
    </section>
  );
}
