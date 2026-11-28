
import { useState, type FormEvent } from "react";
import {
  checkUsername,
  login,
  setupPassword,
  type AppUser,
} from "../api";

interface UserPickerProps {
  onAuthenticated: (user: AppUser) => void;
}

const USERS: AppUser[] = ["Icefox", "Damian", "Odin"];

function UserPicker({ onAuthenticated }: UserPickerProps) {
  const [username, setUsername] = useState("");
  const [authenticatedUsername, setAuthenticatedUsername] =
    useState<AppUser | null>(null);

  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [step, setStep] = useState<"username" | "password">("username");
  const [setupMode, setSetupMode] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleUsernameSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    const normalizedUsername = USERS.find(
      (user) => user.toLowerCase() === username.trim().toLowerCase()
    );

    if (!normalizedUsername) {
      setError("Account not found. Please check your username.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const result = await checkUsername(normalizedUsername);

      setAuthenticatedUsername(normalizedUsername);
      setSetupMode(result.setupRequired);
      setPassword("");
      setConfirmPassword("");
      setStep("password");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not verify username."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handlePasswordSubmit(
    event: FormEvent<HTMLFormElement>
  ) {
    if (!authenticatedUsername) return;

    event.preventDefault();
    setError("");
    setLoading(true);

    try {
      if (setupMode) {
        if (password.length < 8) {
          setError("Password must be at least 8 characters.");
          return;
        }

        if (password !== confirmPassword) {
          setError("Passwords do not match.");
          return;
        }

        const result = await setupPassword(
          authenticatedUsername,
          password
        );

        onAuthenticated(result.user);
      } else {
        const result = await login(
          authenticatedUsername,
          password
        );

        onAuthenticated(result.user);
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Authentication failed."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleBack() {
    setStep("username");
    setAuthenticatedUsername(null);
    setPassword("");
    setConfirmPassword("");
    setError("");
  }

  return (
    <main className="app">
      <section
        className="user-picker panel-enter"
        aria-labelledby="auth-title"
      >
        <img
          src="/favicon.svg"
          alt="DualRep"
          className="logo-image"
        />

        <h1 id="auth-title">DualRep</h1>
        <p>Push together. Stay consistent.</p>

        {step === "username" ? (
          <>
            <h2>Welcome</h2>

            <form
              className="auth-form"
              onSubmit={handleUsernameSubmit}
            >
              <input
                className="auth-input"
                type="text"
                placeholder="Username"
                value={username}
                onChange={(event) => {
                  setUsername(event.target.value);
                  setError("");
                }}
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                autoFocus
                required
              />

              {error && <p className="auth-error">{error}</p>}

              <button
                type="submit"
                disabled={loading || !username.trim()}
              >
                {loading ? "Checking..." : "Continue"}
              </button>
            </form>
          </>
        ) : (
          <>
            <h2>
              {setupMode ? "Create your password" : "Welcome back"}
            </h2>

            <p>
              {setupMode
                ? `Create a password for ${authenticatedUsername}.`
                : `Signing in as ${authenticatedUsername}.`}
            </p>

            <form
              className="auth-form"
              onSubmit={handlePasswordSubmit}
            >
              <input
                className="auth-input"
                type="password"
                placeholder={
                  setupMode ? "Create password" : "Password"
                }
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={
                  setupMode ? "new-password" : "current-password"
                }
                minLength={setupMode ? 8 : undefined}
                autoFocus
                required
              />

              {setupMode && (
                <input
                  className="auth-input"
                  type="password"
                  placeholder="Confirm password"
                  value={confirmPassword}
                  onChange={(event) =>
                    setConfirmPassword(event.target.value)
                  }
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              )}

              {error && <p className="auth-error">{error}</p>}

              <button type="submit" disabled={loading}>
                {loading
                  ? "Please wait..."
                  : setupMode
                    ? "Set password"
                    : "Login"}
              </button>

              <button
                type="button"
                className="auth-secondary"
                onClick={handleBack}
                disabled={loading}
              >
                Back
              </button>
            </form>
          </>
        )}
      </section>
    </main>
  );
}

export default UserPicker;
