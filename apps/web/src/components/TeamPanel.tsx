import { useState, type FormEvent } from "react";
import { ROLE_LABEL, type MemberRole } from "@refiner/contract";

import type { Member } from "../data/types";

type Props = {
  ownerId: string;
  me: string;
  members: Member[];
  error: string | null;
  onAdd: (uid: string, role: MemberRole) => Promise<void>;
  onRole: (member: Member, role: MemberRole) => Promise<void>;
  onRemove: (member: Member) => Promise<void>;
};

export function TeamPanel({ ownerId, me, members, error, onAdd, onRole, onRemove }: Props) {
  const [uid, setUid] = useState("");
  const [role, setRole] = useState<MemberRole>("staff");
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = uid.trim();
    if (!trimmed) return setLocalError("Paste the person's Firebase user id.");
    if (trimmed === me) return setLocalError("You are already the owner.");
    if (members.some((member) => member.uid === trimmed)) {
      return setLocalError("That person is already on the team — change their role below.");
    }

    setBusy(true);
    setLocalError(null);
    try {
      await onAdd(trimmed, role);
      setUid("");
    } catch (caught) {
      setLocalError(caught instanceof Error ? caught.message : "Could not add that person.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="stack">
      <section className="card">
        <header className="card__head">
          <h2>Owner</h2>
          <span className="muted small">automatic, not a membership</span>
        </header>
        <ul className="team">
          <li>
            <div>
              <strong>
                {ownerId === me ? "You" : ownerId.slice(0, 12) + "…"}
              </strong>
              <small>{ownerId}</small>
            </div>
            <span className="pill pill--owner">{ROLE_LABEL.owner}</span>
          </li>
        </ul>
        <p className="note">
          The owner is whoever created the store. Because ownership is read from
          the store document itself, there is no record anyone could write — not
          even a manager, not even you — to hand it over or take it away.
        </p>
      </section>

      <section className="card">
        <header className="card__head">
          <h2>Team</h2>
          <span className="muted small">{members.length} with access</span>
        </header>

        {members.length === 0 ? (
          <p className="empty">
            No managers or staff yet. Only you can see this store.
          </p>
        ) : (
          <ul className="team">
            {members.map((member) => (
              <li key={member.id}>
                <div>
                  <strong>{member.uid === me ? "You" : member.uid}</strong>
                  <small>
                    {ROLE_LABEL[member.role]} · added by {member.addedBy}
                  </small>
                </div>
                <div className="team__actions">
                  <select
                    value={member.role}
                    aria-label={`Role for ${member.uid}`}
                    onChange={(event) =>
                      void onRole(member, event.target.value as MemberRole)
                    }
                  >
                    <option value="manager">{ROLE_LABEL.manager}</option>
                    <option value="staff">{ROLE_LABEL.staff}</option>
                  </select>
                  <button
                    type="button"
                    className="icon-btn icon-btn--danger"
                    onClick={() => void onRemove(member)}
                  >
                    Remove
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form className="team__form" onSubmit={submit}>
          <label className="field grow">
            <span>Firebase user id</span>
            <input
              value={uid}
              onChange={(event) => setUid(event.target.value)}
              placeholder="Paste the uid from their account"
              maxLength={128}
            />
          </label>
          <label className="field">
            <span>Role</span>
            <select
              value={role}
              onChange={(event) => setRole(event.target.value as MemberRole)}
            >
              <option value="staff">Staff — read only</option>
              <option value="manager">Manager — run the shelf</option>
            </select>
          </label>
          <button className="btn btn--primary" type="submit" disabled={busy}>
            {busy ? "Adding…" : "Add to team"}
          </button>
        </form>

        {localError ?? error ? (
          <p className="alert alert--error">{localError ?? error}</p>
        ) : null}

        <p className="note">
          Managers add, edit and delete stock. Staff can read the shelf but not
          change it. Neither can add people, rename the store or grant manager
          to themselves: those rules live in <code>firestore.rules</code>, not
          in this screen.
        </p>
      </section>
    </div>
  );
}
