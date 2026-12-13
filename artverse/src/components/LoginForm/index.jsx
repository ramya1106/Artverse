import { useEffect, useRef, useState } from "react";
import { useAuth } from "../../context/AuthContext";
import { Spinner, Label } from "../../styles/shared";
import {
  LoginPage,
  LoginCard,
  LoginEyebrow,
  LoginTitle,
  LoginSub,
  Divider,
  FormGroup,
  Input,
  PasswordWrapper,
  EyeButton,
  ErrorMessage,
  LoginButton,
  CharacterPanel,
  CharacterFrame,
  CharacterStill,
  CharacterVideo,
  WelcomeCaption,
} from "./styledComponents";

// Eye icons for the show / hide password button
const EyeIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EyeOffIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.7"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d="M17.94 17.94A10.94 10.94 0 0112 19C5 19 1 12 1 12a18.5 18.5 0 015.06-5.94" />
    <path d="M9.9 4.24A10.9 10.9 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
    <path d="M14.12 14.12a3 3 0 11-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

// Artwork for the sign-in screen (hosted on Cloudinary)
const STILL_URL =
  "https://res.cloudinary.com/bjcqidcr/image/upload/v1797169185/Eren_s_JPG.jpg";
const VIDEO_URL =
  "https://res.cloudinary.com/bjcqidcr/video/upload/v1797170168/Eren_s_Animated_Bow_Sequence_2.mp4";
const WELCOME_TEXT = "WELCOME CHANDAN!";
const TYPE_DELAY_MS = 100; // one letter every 100 ms
const HOLD_MS = 1500; // pause on the still image before the dashboard shows
const VIDEO_START_LIMIT_MS = 6000; // give up if the video has not started by then

// `celebrate` is true only after the server accepted the login. The dashboard is held back by the
// Admin page until `onComplete` is called, which happens when the sequence ends, or at once
// if the video or image cannot be played, so the admin is never stuck here.
const LoginForm = ({ celebrate = false, onComplete = () => {} }) => {
  const { login, error, loading } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false); // only changes how the field is shown

  const [typed, setTyped] = useState("");
  const [videoOn, setVideoOn] = useState(false);
  const [stillFailed, setStillFailed] = useState(false);
  const videoRef = useRef(null);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  // The welcome sequence. Runs once, only when the login really succeeded.
  useEffect(() => {
    if (!celebrate) return undefined;

    const timers = [];
    let finished = false;
    const later = (fn, ms) => {
      const id = setTimeout(fn, ms);
      timers.push(id);
      return id;
    };

    const finish = () => {
      if (finished) return;
      finished = true;
      onCompleteRef.current();
    };
    // Back to the still image, wait, then let the dashboard in
    const endVideo = () => {
      if (finished) return;
      const v = videoRef.current;
      if (v) {
        try {
          v.pause();
        } catch {
          /* ignore */
        }
      }
      setVideoOn(false);
      later(finish, HOLD_MS);
    };

    // Welcome message, letter by letter
    let i = 0;
    const typeNext = () => {
      i += 1;
      setTyped(WELCOME_TEXT.slice(0, i));
      if (i < WELCOME_TEXT.length) later(typeNext, TYPE_DELAY_MS);
    };
    typeNext();

    // Bow video, exactly once
    const v = videoRef.current;
    const reduceMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (!v || reduceMotion) {
      later(finish, HOLD_MS + WELCOME_TEXT.length * TYPE_DELAY_MS);
    } else {
      v.loop = false;
      let ended = false;
      const onEnded = () => {
        if (!ended) {
          ended = true;
          endVideo();
        }
      };
      const onFail = () => {
        if (!ended) {
          ended = true;
          setVideoOn(false);
          later(finish, 600);
        }
      };
      const onPlaying = () => {
        clearTimeout(startGuard);
        // Safety net in case "ended" never arrives
        later(
          onEnded,
          (v.duration && isFinite(v.duration) ? v.duration : 15) * 1000 + 3000,
        );
      };
      v.addEventListener("ended", onEnded);
      v.addEventListener("error", onFail);
      v.addEventListener("playing", onPlaying, { once: true });
      const startGuard = later(onFail, VIDEO_START_LIMIT_MS);
      try {
        v.currentTime = 0;
      } catch {
        /* ignore */
      }
      const p = v.play();
      if (p && p.then) {
        p.then(() => setVideoOn(true)).catch(onFail);
      } else {
        setVideoOn(true);
      }
    }

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [celebrate]);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (celebrate) return;
    login(username, password);
  };

  return (
    <LoginPage>
      <LoginCard $dimmed={celebrate}>
        <LoginEyebrow>Restricted Access</LoginEyebrow>
        <LoginTitle>Admin Portal</LoginTitle>
        <LoginSub>Sign in to manage artverse content</LoginSub>
        <Divider />

        <form onSubmit={handleSubmit} noValidate>
          {error && <ErrorMessage>{error}</ErrorMessage>}

          <FormGroup>
            <Label htmlFor="username">Username</Label>
            <Input
              id="username"
              type="text"
              placeholder="Username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              $error={!!error}
              autoComplete="username"
              required
            />
          </FormGroup>

          <FormGroup>
            <Label htmlFor="password">Password</Label>
            <PasswordWrapper>
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                $error={!!error}
                autoComplete="current-password"
                required
                style={{ paddingRight: "2.9rem" }}
              />
              <EyeButton
                type="button"
                onClick={() => setShowPassword((shown) => !shown)}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOffIcon /> : <EyeIcon />}
              </EyeButton>
            </PasswordWrapper>
          </FormGroup>

          <LoginButton
            type="submit"
            disabled={celebrate || loading || !username || !password}
          >
            {celebrate ? (
              "Access Granted"
            ) : loading ? (
              <>
                <Spinner />
                Authenticating
              </>
            ) : (
              "Sign In"
            )}
          </LoginButton>
        </form>
      </LoginCard>

      <CharacterPanel>
        <CharacterFrame>
          <CharacterStill
            src={STILL_URL}
            alt="Eren Yeager standing"
            $visible={!videoOn}
            onError={() => setStillFailed(true)}
            style={stillFailed ? { minWidth: 240, minHeight: 240 } : undefined}
          />
          {/* Loaded in the background; only shown while the bow plays. If it fails, the
              sequence ends and the dashboard opens anyway. */}

          <CharacterVideo
            ref={videoRef}
            src={VIDEO_URL}
            muted
            playsInline
            preload="auto"
            aria-hidden="true"
            $visible={videoOn}
          />
        </CharacterFrame>
        <WelcomeCaption aria-live="polite" $typing={celebrate}>
          {celebrate ? typed : ""}
        </WelcomeCaption>
      </CharacterPanel>
    </LoginPage>
  );
};

export default LoginForm;
