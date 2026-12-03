import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { Spinner, Label } from '../../styles/shared';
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
} from './styledComponents';

// Eye icons for the show / hide password button
const EyeIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const EyeOffIcon = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M17.94 17.94A10.94 10.94 0 0112 19C5 19 1 12 1 12a18.5 18.5 0 015.06-5.94" />
    <path d="M9.9 4.24A10.9 10.9 0 0112 4c7 0 11 8 11 8a18.5 18.5 0 01-2.16 3.19" />
    <path d="M14.12 14.12a3 3 0 11-4.24-4.24" />
    <line x1="1" y1="1" x2="23" y2="23" />
  </svg>
);

const LoginForm = () => {
  const { login, error, loading } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false); // only changes how the field is shown

  const handleSubmit = (e) => {
    e.preventDefault();
    login(username, password);
  };

  return (
    <LoginPage>
      <LoginCard>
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
                type={showPassword ? 'text' : 'password'}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                $error={!!error}
                autoComplete="current-password"
                required
                style={{ paddingRight: '2.9rem' }}
              />
              <EyeButton
                type="button"
                onClick={() => setShowPassword((shown) => !shown)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                aria-pressed={showPassword}
              >
                {showPassword ? <EyeOffIcon /> : <EyeIcon />}
              </EyeButton>
            </PasswordWrapper>
          </FormGroup>

          <LoginButton type="submit" disabled={loading || !username || !password}>
            {loading ? (
              <>
                <Spinner />
                Authenticating
              </>
            ) : (
              'Sign In'
            )}
          </LoginButton>
        </form>
      </LoginCard>
    </LoginPage>
  );
};

export default LoginForm;
