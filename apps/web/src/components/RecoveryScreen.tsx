import { APP_NAME } from "../settings/settings";
import { NewPasswordForm } from "./NewPasswordForm";

type Props = {
  /** Leaves the reset screen and opens the shop. */
  onClose: () => void;
};

/** The one screen a reset mail opens: a new password, typed twice. */
export function RecoveryScreen({ onClose }: Props) {
  return (
    <main className="auth">
      <div className="auth__card">
        <div className="brand">
          <span className="brand__mark" aria-hidden="true">
            M
          </span>
          <div>
            <h1>{APP_NAME}</h1>
            <p>New password</p>
          </div>
        </div>

        <p className="note">Set a new password for your shop account.</p>

        <NewPasswordForm onDone={() => window.setTimeout(onClose, 1500)} />

        <button className="link" type="button" onClick={onClose}>
          Back to sign in
        </button>
      </div>
    </main>
  );
}
