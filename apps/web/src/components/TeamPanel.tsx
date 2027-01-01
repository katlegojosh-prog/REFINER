import { useState, useEffect, type FormEvent } from "react";
import { ROLE_LABEL, type MemberRole } from "@refiner/contract";

import type { Member } from "../data/types";
import type { LoginHistoryEntry } from "../data/types";
import { isOnline, formatLastLogin } from "../lib/team";
import {
  ACCOUNT_EXISTS_MESSAGE,
  CONFIRM_EMAIL_MESSAGE,
  SHORT_PASSWORD_MESSAGE,
  createAccountForTeam,
} from "../lib/supabase";
import { friendlyError } from "../lib/errors";
import { isProtectedOwner, teamMemberName } from "../lib/team";

type LoginRow = {
  name?: string;
  role?: string;
  signedInAt?: string | null;
  signed_in_at?: string | null;
  when?: string | null;
  device?: string | null;
};

type Props = {
  ownerId: string;
  ownerName?: string;
  ownerLastSeenAt?: string | null;
  ownerLastLoginAt?: string | null;
  ownerLastSeen?: string | null;
  ownerLastLogin?: string | null;
  me: string;
  members: Member[];
  error: string | null;
  logins?: LoginRow[] | LoginHistoryEntry[];
  loginHistory?: LoginRow[] | LoginHistoryEntry[];
  loginEntries?: LoginRow[] | LoginHistoryEntry[];
  recentLogins?: LoginRow[] | LoginHistoryEntry[];
  onAdd: (uid: string, role: MemberRole) => Promise<void>;
  onRole: (member: Member, role: MemberRole) => Promise<void>;
  onRemove: (member: Member) => Promise<void>;
  pendingInvites?: Array<{ email: string; role: MemberRole; id: string }>;
  onInvite?: (email: string, role: MemberRole) => Promise<void>;
  onCancelInvite?: (inviteId: string) => Promise<void>;
};

export function TeamPanel({
  ownerId,
  ownerName,
  ownerLastSeenAt,
  ownerLastLoginAt,
  ownerLastSeen,
  ownerLastLogin,
  me,
  members,
  error,
  logins,
  loginHistory,
  loginEntries,
  recentLogins,
  onAdd,
  onRole,
  onRemove,
  pendingInvites,
  onInvite,
  onCancelInvite,
}: Props) {
  const [uid, setUid] = useState("");
  const [role, setRole] = useState<MemberRole>("staff");
  const [busy, setBusy] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);
  const [createEmail, setCreateEmail] = useState("");
  const [createPassword, setCreatePassword] = useState("");
  const [createRole, setCreateRole] = useState<MemberRole>("staff");
  const [createNotice, setCreateNotice] = useState<string | null>(null);

  // Determine if the current user is a manager, to restrict the form.
  const userMember = members.find((m) => m.uid === me);
  const isCurrentUserManager = userMember?.role === "manager";
  const isOwner = ownerId === me;
  const canSeeLogins = isOwner || isCurrentUserManager;
  // The owner is shown in the Owner card and is never an editable Team row.
  const editableMembers = members.filter((member) => !isProtectedOwner(ownerId, member));
  const ownerLabel = teamMemberName({ name: ownerName, uid: ownerId });
  const ownerSeen = ownerLastSeenAt ?? ownerLastSeen ?? null;
  const ownerLogin = ownerLastLoginAt ?? ownerLastLogin ?? null;
  const loginList = (logins ?? loginHistory ?? loginEntries ?? recentLogins ?? []) as LoginRow[];
  const [clock, setClock] = useState(() => Date.now());
  useEffect(() => {
    const tick = () => setClock(Date.now());
    const timer = window.setInterval(tick, 30_000);
    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  const nowIso = new Date(clock).toISOString();

  // Auto-load pending invites on mount for owner/manager
  useEffect(() => {
    const userMember = members.find((m) => m.uid === ownerId);
    if (!userMember) return;
    const isOwner = true;
    const isManager = userMember.role === "manager";
    if (!isOwner && !isManager) return;
    // pendingInvites prop is already set by App.tsx; no need to re-fetch here
  }, [members, ownerId, pendingInvites]);

  async function changeRole(member: Member, next: MemberRole) {
    setLocalError(null);
    try {
      await onRole(member, next);
    } catch (caught) {
      setLocalError(friendlyError(caught));
    }
  }

  async function remove(member: Member) {
    setLocalError(null);
    try {
      await onRemove(member);
    } catch (caught) {
      setLocalError(friendlyError(caught));
    }
  }

  return (
    <div className="stack">
      <section className="card">
        <header className="card__head">
          <h2>Owner</h2>
          <span className="muted small">one owner per shop</span>
        </header>
        <ul className="team">
          <li>
            <div>
              <strong>
                {ownerLabel}
                {ownerId === me ? " (You)" : ""}
              </strong>
              <small>The owner always has full access</small>
              <div className="team__status">
                <span
                  className={
                    isOnline(ownerSeen, nowIso) ? "dot dot--online" : "dot dot--offline"
                  }
                />
                {isOnline(ownerSeen, nowIso) ? "Online" : "Offline"}
              </div>
              <small>Last login: {formatLastLogin(ownerLogin)}</small>
            </div>
            <span className="pill pill--owner">{ROLE_LABEL.owner}</span>
          </li>
        </ul>
        <p className="note">
          The owner is the single Owner profile of this shop. The owner cannot
          be removed or demoted, here or in the database.
        </p>
      </section>

      <section className="card">
        <header className="card__head">
          <h2>Team</h2>
          <span className="muted small">{editableMembers.length} with access</span>
        </header>

        {editableMembers.length === 0 ? (
          <p className="empty">
            No managers or staff yet. Only the owner can see this store.
          </p>
        ) : (
          <ul className="team">
            {editableMembers.map((member) => {
              const label = teamMemberName({
                name: member.name,
                email: member.email,
                uid: member.uid,
              });
              return (
                <li key={member.id}>
                  <div>
                    <strong>
                      {label}
                      {member.uid === me ? " (You)" : ""}
                    </strong>
                    <small>{ROLE_LABEL[member.role]}</small>
                    <div className="team__status">
                      <span
                        className={
                          isOnline(member.lastSeenAt, nowIso)
                            ? "dot dot--online"
                            : "dot dot--offline"
                        }
                      />
                      {isOnline(member.lastSeenAt, nowIso) ? "Online" : "Offline"}
                    </div>
                    <small>Last login: {formatLastLogin(member.lastLoginAt)}</small>
                  </div>
                  <div className="team__actions">
                    <select
                      value={member.role}
                      aria-label={`Role for ${label}`}
                      onChange={(event) =>
                        void changeRole(member, event.target.value as MemberRole)
                      }
                    >
                      <option value="manager" disabled={isCurrentUserManager}>
                        {ROLE_LABEL.manager}
                      </option>
                      <option value="staff" disabled={isCurrentUserManager}>
                        {ROLE_LABEL.staff}
                      </option>
                    </select>
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger"
                      onClick={() => void remove(member)}
                    >
                      Remove
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}

                {/* Create account and add - one go */}
        {isCurrentUserManager || ownerId === me ? (
          <form
            className="team__form"
            onSubmit={async (event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              const email = createEmail.trim();
              if (!email) return setLocalError("Enter an email address.");
              if (!email.includes("@")) return setLocalError("Enter a valid email.");
              if (createPassword.length < 8) return setLocalError(SHORT_PASSWORD_MESSAGE);

              setBusy(true);
              setLocalError(null);
              setCreateNotice(null);
              try {
                const account = await createAccountForTeam(
                  email,
                  createPassword,
                  createRole === "manager" ? "manager" : "staff",
                );
                if (account.alreadyExists || !account.uid) {
                  setLocalError(ACCOUNT_EXISTS_MESSAGE);
                  return;
                }
                await onAdd(account.uid, createRole);
                setCreateNotice(
                  account.needsConfirmation
                    ? CONFIRM_EMAIL_MESSAGE
                    : "Account made and added to the shop.",
                );
                setCreateEmail("");
                setCreatePassword("");
                setCreateRole("staff");
              } catch (caught) {
                const raw = caught instanceof Error ? caught.message : "";
                // These three lines are written for the shopkeeper. Keep them.
                if (
                  raw === ACCOUNT_EXISTS_MESSAGE ||
                  raw === CONFIRM_EMAIL_MESSAGE ||
                  raw === SHORT_PASSWORD_MESSAGE
                ) {
                  setLocalError(raw);
                } else {
                  setLocalError(friendlyError(caught));
                }
              } finally {
                setBusy(false);
              }
            }}
          >
            <label className="field grow">
              <span>Create account and add</span>
              <input type="email" value={createEmail} onChange={(event) => setCreateEmail(event.target.value)} placeholder="person@example.com" maxLength={256} />
              <small className="muted small">Make a sign-in account now, then add the person to this shop. They can sign straight in.</small>
            </label>
            <label className="field grow">
              <span>Password</span>
              <input type="password" value={createPassword} onChange={(event) => setCreatePassword(event.target.value)} autoComplete="new-password" maxLength={128} />
              <small className="muted small">At least 8 characters.</small>
            </label>
            <label className="field">
              <span>Role</span>
              <select value={createRole} onChange={(event) => setCreateRole(event.target.value as MemberRole)}>
                <option value="staff">Staff can only look</option>
                {isCurrentUserManager ? null : <option value="manager">Manager can change the shelf</option>}
              </select>
            </label>
            <button className="btn btn--primary" type="submit" disabled={busy}>
              {busy ? "Creating…" : "Create account and add"}
            </button>
          </form>
        ) : null}

        {/* Email invite form - primary */}
        {isCurrentUserManager || ownerId === me ? (
          <form
            className="team__form"
            onSubmit={async (event: FormEvent<HTMLFormElement>) => {
              event.preventDefault();
              const form = event.currentTarget;
              const emailInput = form.elements.namedItem("inviteEmail") as HTMLInputElement | null;
              const roleInput = form.elements.namedItem("inviteRole") as HTMLSelectElement | null;
              const email = (emailInput?.value ?? "").trim();
              const role = (roleInput?.value ?? "staff") as MemberRole;

              if (!email) return setLocalError("Enter an email address.");
              if (!email.includes("@"))
                return setLocalError("Enter a valid email.");

              setBusy(true);
              setLocalError(null);
              try {
                if (onInvite) {
                  await onInvite(email, role);
                } else {
                  // Fallback: add as member directly
                  await onAdd(email, role);
                }
                // Reset form
                if (emailInput) emailInput.value = "";
                if (roleInput) roleInput.value = "staff";
                setBusy(false);
              } catch (caught) {
                setLocalError(friendlyError(caught));
                setBusy(false);
              }
            }}
          >
            <label className="field grow">
              <span>Add by email</span>
              <input
                type="email"
                name="inviteEmail"
                placeholder="person@example.com"
                maxLength={256}
              />
              <small className="muted small">
                Invite a person by email. They'll join with the selected role after
                signing in.
              </small>
            </label>

            <label className="field">
              <span>Role</span>
              <select
                name="inviteRole"
                onChange={(event) =>
                  setRole(event.target.value as MemberRole)
                }
              >
                <option value="staff">Staff can only look</option>
                {isCurrentUserManager ? null : (
                  <option value="manager">Manager can change the shelf</option>
                )}
              </select>
            </label>

            <button className="btn btn--primary" type="submit" disabled={busy}>
              {busy ? "Creating…" : "Invite by email"}
            </button>
          </form>
        ) : null}

        {/* "Add by sign-in code" secondary option */}
        <div className="team__secondary-option">
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              setUid("");
              setLocalError(null);
            }}
          >
            Add by sign-in code
          </a>
        </div>

        {/* Pending invites list */}
        {pendingInvites && pendingInvites.length > 0 && (isCurrentUserManager || ownerId === me) ? (
          <div className="team__pending-list">
            <h3>Pending invites</h3>
            {pendingInvites.map((invite) => (
              <div key={invite.id} className="team__pending-item">
                <span>{invite.email}</span>
                <span>{ROLE_LABEL[invite.role]}</span>
                <button
                  type="button"
                  className="icon-btn icon-btn--small"
                  onClick={() => {
                    if (onCancelInvite) {
                      onCancelInvite(invite.id);
                    }
                  }}
                >
                  Cancel
                </button>
              </div>
            ))}
            <button
              type="button"
              className="btn btn--danger"
              onClick={async () => {
                setBusy(true);
                try {
                  for (const invite of pendingInvites) {
                    if (onCancelInvite) {
                      await onCancelInvite(invite.id);
                    }
                  }
                  setBusy(false);
                } catch (caught) {
                  setLocalError(friendlyError(caught));
                  setBusy(false);
                }
              }}
            >
              Cancel selected
            </button>
          </div>
        ) : null}

        {createNotice ? <p className="alert alert--ok">{createNotice}</p> : null}

        {localError ?? error ? (
          <p className="alert alert--error">{localError ?? error}</p>
        ) : null}

        <p className="note">
          Only the owner can add people, change roles, or remove members.
          Managers can add staff members and view the team list.
          Staff can only view the shelf.
        </p>
      </section>

      {canSeeLogins ? (
        <section className="card">
          <header className="card__head">
            <h2>Logins</h2>
            <span className="muted small">recent sign-ins</span>
          </header>
          {loginList.length === 0 ? (
            <p className="empty">No sign-ins recorded yet.</p>
          ) : (
            <ul className="team">
              {loginList.map((entry, index) => {
                const name = (entry as LoginRow).name ?? "";
                const role = (entry as LoginRow).role ?? "";
                const when =
                  (entry as LoginRow).signedInAt ??
                  (entry as LoginRow).signed_in_at ??
                  (entry as LoginRow).when ??
                  null;
                const device = (entry as LoginRow).device ?? "";
                return (
                  <li key={index}>
                    <div>
                      <strong>{name}</strong>
                      <small>{role}</small>
                      <small>{formatLastLogin(when)}</small>
                      <small>{device}</small>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}