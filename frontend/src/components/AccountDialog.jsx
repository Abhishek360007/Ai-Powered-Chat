import { useEffect, useRef, useState } from 'react';
import { FiX } from 'react-icons/fi';
import { accountRequest } from '../api.js';

export default function AccountDialog({ onClose, onSignIn }) {
  const dialog = useRef(null);
  const [registering, setRegistering] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  const submit = async (event) => {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    setBusy(true);
    setError('');
    try {
      const { username } = await accountRequest(registering ? '/register' : '/login', {
        method: 'POST',
        body: { username: fields.get('username'), password: fields.get('password') },
      });
      onSignIn(username);
    } catch (failure) {
      setError(failure.message);
      setBusy(false);
    }
  };

  return (
    <dialog ref={dialog} className="account-dialog" aria-labelledby="account-title" onCancel={(event) => {
      event.preventDefault();
      if (!busy) onClose();
    }}>
      <div className="account-heading">
        <h2 id="account-title">{registering ? 'Create an account' : 'Sign in to Nova'}</h2>
        <button className="icon-btn" type="button" aria-label="Close" disabled={busy} onClick={onClose}><FiX /></button>
      </div>
      <p>Keep your chats in sync across browsers and devices.</p>
      <form className="account-form" onSubmit={submit}>
        <label>Username
          <input name="username" autoComplete="username" autoCapitalize="none"
            required minLength={3} maxLength={32} pattern="[a-zA-Z0-9_\-]{3,32}" />
        </label>
        <label>Password
          <input type="password" name="password" required minLength={12} maxLength={128}
            autoComplete={registering ? 'new-password' : 'current-password'} />
          {registering && <small>Use at least 12 characters.</small>}
        </label>
        {error && <p role="alert" className="account-error">{error}</p>}
        <button className="new-chat" disabled={busy}>
          {busy ? 'Please wait…' : registering ? 'Create account' : 'Sign in'}
        </button>
      </form>
      <button type="button" className="account-link" disabled={busy} onClick={() => {
        setRegistering(!registering);
        setError('');
      }}>{registering ? 'Already have an account? Sign in' : 'New to Nova? Create an account'}</button>
    </dialog>
  );
}
