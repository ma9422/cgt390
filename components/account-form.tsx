'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { createClient } from '@/lib/supabase/client';

type ProfileSection = 'overview' | 'details' | 'addresses' | 'preferences';
type AccountMode = 'login' | 'signup';

type ProfileData = {
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  birthday: string;
  address1: string;
  address2: string;
  city: string;
  state: string;
  postalCode: string;
  emailUpdates: boolean;
  smsUpdates: boolean;
};

const initialProfile: ProfileData = {
  firstName: '',
  lastName: '',
  email: '',
  phone: '',
  birthday: '',
  address1: '',
  address2: '',
  city: '',
  state: '',
  postalCode: '',
  emailUpdates: true,
  smsUpdates: false,
};

export function AccountForm() {
  const [supabase, setSupabase] = useState<ReturnType<typeof createClient> | null>(null);
  const [isSignedIn, setIsSignedIn] = useState<boolean | null>(null);
  const [accountMode, setAccountMode] = useState<AccountMode>('login');
  const [section, setSection] = useState<ProfileSection>('overview');
  const [message, setMessage] = useState('');
  const [profile, setProfile] = useState<ProfileData>(initialProfile);
  const [profileDraft, setProfileDraft] = useState<ProfileData>(initialProfile);
  const [profileLoadFailed, setProfileLoadFailed] = useState(false);

  async function loadProfile() {
    setProfileLoadFailed(false);

    let response: Response;
    try {
      response = await fetch('/api/profile', { cache: 'no-store' });
    } catch {
      setProfile(initialProfile);
      setProfileDraft(initialProfile);
      setProfileLoadFailed(true);
      setMessage('Could not reach the profile service. Saving is disabled until it loads successfully.');
      setIsSignedIn(true);
      return;
    }
    if (response.status === 401) {
      setIsSignedIn(false);
      return;
    }

    if (!response.ok) {
      setProfile(initialProfile);
      setProfileDraft(initialProfile);
      setProfileLoadFailed(true);
      setMessage('Could not load your profile. Saving is disabled until it loads successfully.');
      setIsSignedIn(true);
      return;
    }

    let data: { profile?: Partial<ProfileData> };
    try {
      data = await response.json() as { profile?: Partial<ProfileData> };
    } catch {
      setProfile(initialProfile);
      setProfileDraft(initialProfile);
      setProfileLoadFailed(true);
      setMessage('Could not read your profile. Saving is disabled until it loads successfully.');
      setIsSignedIn(true);
      return;
    }
    const loadedProfile = { ...initialProfile, ...(data.profile ?? {}) };
    setProfile(loadedProfile);
    setProfileDraft(loadedProfile);
    setProfileLoadFailed(false);
    setMessage('');
    setIsSignedIn(true);
  }

  useEffect(() => {
    let mounted = true;
    let client: ReturnType<typeof createClient>;

    try {
      client = createClient();
    } catch (error) {
      setIsSignedIn(false);
      setMessage(error instanceof Error ? error.message : 'Supabase is not configured.');
      return () => {
        mounted = false;
      };
    }

    setSupabase(client);

    client.auth.getUser().then(({ data, error }) => {
      if (!mounted) return;
      if (error || !data.user) {
        setIsSignedIn(false);
      } else {
        void loadProfile();
      }
    });

    const { data: subscription } = client.auth.onAuthStateChange((event) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT') {
        setProfile(initialProfile);
        setProfileDraft(initialProfile);
        setIsSignedIn(false);
      } else if (event === 'SIGNED_IN') {
        void loadProfile();
      }
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const fullName = `${profile.firstName} ${profile.lastName}`;
  const initials = `${profile.firstName.charAt(0)}${profile.lastName.charAt(0)}`.toUpperCase();

  async function handleAuthSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!supabase) {
      setMessage('Account services are still loading. Please try again.');
      return;
    }
    const formData = new FormData(event.currentTarget);

    if (accountMode === 'signup' && formData.get('password') !== formData.get('confirm-password')) {
      setMessage('Those passwords do not match. Please try again.');
      return;
    }

    const email = String(formData.get('email') ?? '').trim();
    const password = String(formData.get('password') ?? '');

    if (accountMode === 'signup') {
      const name = String(formData.get('name') ?? '').trim();
      const nameParts = name.split(/\s+/).filter(Boolean);
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            first_name: nameParts[0] ?? '',
            last_name: nameParts.slice(1).join(' '),
          },
        },
      });

      if (error) {
        setMessage(error.message);
        return;
      }

      setMessage('Check your email to confirm your account, then sign in.');
      setAccountMode('login');
      return;
    }

    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      setMessage(error.message);
      return;
    }

    setMessage('');
    await loadProfile();
  }

  async function saveProfile(sectionName: 'details' | 'addresses' | 'preferences') {
    if (profileLoadFailed) {
      setMessage('Could not save: reload your profile before making changes.');
      return;
    }

    const emailChanged = sectionName === 'details'
      && profileDraft.email.trim() !== profile.email.trim();
    const payload = sectionName === 'details'
      ? {
          section: 'details',
          firstName: profileDraft.firstName,
          lastName: profileDraft.lastName,
          email: profileDraft.email,
          phone: profileDraft.phone,
          birthday: profileDraft.birthday,
        }
      : sectionName === 'addresses'
        ? {
            section: 'addresses',
            address1: profileDraft.address1,
            address2: profileDraft.address2,
            city: profileDraft.city,
            state: profileDraft.state,
            postalCode: profileDraft.postalCode,
          }
        : {
            section: 'preferences',
            emailUpdates: profileDraft.emailUpdates,
            smsUpdates: profileDraft.smsUpdates,
          };

    let response: Response;
    try {
      response = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
    } catch {
      setMessage('Network error. Your changes were not saved.');
      return;
    }

    let data: { error?: string; issues?: Record<string, string[]> };
    try {
      data = await response.json() as { error?: string; issues?: Record<string, string[]> };
    } catch {
      setMessage('The server returned an unreadable error. Your changes were not saved.');
      return;
    }

    if (!response.ok) {
      setMessage(data.error ?? 'Could not save profile changes.');
      return;
    }

    await loadProfile();
    if (emailChanged) {
      setMessage('Check your inbox to confirm your new email.');
    } else {
      setMessage(sectionName === 'preferences' ? 'Your preferences have been saved.' : 'Your changes have been saved.');
    }
  }

  function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void saveProfile(section === 'details' ? 'details' : 'addresses');
  }

  function handlePreferencesSave() {
    void saveProfile('preferences');
  }

  async function handleSignOut() {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSection('overview');
    setMessage('');
    setIsSignedIn(false);
  }

  if (isSignedIn === null) {
    return <main className="account-page"><p className="checkout-loading">Loading account...</p></main>;
  }

  if (!isSignedIn) {
    const isSignup = accountMode === 'signup';

    return (
      <section className="auth-page">
        <div className="account-art" aria-label="Styled for your next chapter">
          <p className="eyebrow">Your style, your rules</p>
          <h1>Good looks.<span>Good to go.</span></h1>
          <p>Sign in or join the club for a little more you.</p>
          <span className="account-art-mark" aria-hidden="true">s.</span>
        </div>
        <div className="account-panel" aria-labelledby="account-heading">
          <p className="eyebrow">Welcome to Styled</p>
          <h2 id="account-heading">{isSignup ? 'Create your account' : 'Welcome back'}</h2>
          <p className="account-description">
            {isSignup ? 'Join us for first dibs on new drops and more.' : 'Sign in to pick up right where you left off.'}
          </p>
          <div className="account-tabs" role="group" aria-label="Choose an account action">
            <button type="button" aria-pressed={!isSignup} onClick={() => { setAccountMode('login'); setMessage(''); }}>Sign in</button>
            <button type="button" aria-pressed={isSignup} onClick={() => { setAccountMode('signup'); setMessage(''); }}>Create account</button>
          </div>
          <form className="account-form" onSubmit={handleAuthSubmit}>
            {isSignup && (
              <label>Name<input type="text" name="name" autoComplete="name" placeholder="Your name" required /></label>
            )}
            <label>Email address<input type="email" name="email" autoComplete="email" placeholder="you@example.com" required /></label>
            <label>Password<input type="password" name="password" autoComplete={isSignup ? 'new-password' : 'current-password'} placeholder="At least 8 characters" minLength={isSignup ? 8 : undefined} required /></label>
            {isSignup && (
              <label>Confirm password<input type="password" name="confirm-password" autoComplete="new-password" placeholder="Enter your password again" minLength={8} required /></label>
            )}
            <button className="primary-button account-submit" type="submit">{isSignup ? 'Create account' : 'Sign in'}</button>
            {message && <p className="account-message account-message-error" role="alert">{message}</p>}
          </form>
        </div>
      </section>
    );
  }

  return (
    <section className="profile-page" aria-label="Account profile">
      <aside className="profile-sidebar">
        <div className="profile-avatar" aria-hidden="true">{initials}</div>
        <div>
          <p className="eyebrow">Styled member</p>
          <h1>{fullName}</h1>
          <p>{profile.email}</p>
        </div>
        <nav className="profile-nav" aria-label="Profile sections">
          {([
            ['overview', 'Overview'],
            ['details', 'Personal details'],
            ['addresses', 'Addresses'],
            ['preferences', 'Preferences'],
          ] as const).map(([value, label]) => (
            <button
              type="button"
              key={value}
              aria-current={section === value ? 'page' : undefined}
              onClick={() => {
                setProfileDraft(profile);
                setSection(value);
                setMessage('');
              }}
            >
              {label}
            </button>
          ))}
        </nav>
        <button
          type="button"
          className="profile-sign-out"
          onClick={() => void handleSignOut()}
        >
          Sign out
        </button>
      </aside>

      <div className="profile-content">
        {section === 'overview' && (
          <>
            <header className="profile-heading">
              <p className="eyebrow">Member dashboard</p>
              <h2>Hey, {profile.firstName}.</h2>
              <p>Here is what is happening with your Styled account.</p>
            </header>

            <p className="profile-card-label">Sample account data</p>
            <div className="profile-stats" aria-label="Sample account summary">
              <div><strong>3</strong><span>Orders</span></div>
              <div><strong>8</strong><span>Wishlist items</span></div>
              <div><strong>240</strong><span>Style points</span></div>
            </div>

            <div className="profile-grid">
              <article className="profile-card profile-order">
                <p className="profile-card-label">Sample order</p>
                <p className="profile-card-label">Latest order</p>
                <h3>Order #SLY-10482</h3>
                <p>Placed December 10, 2026</p>
                <div className="profile-status-row">
                  <span className="profile-status">On the way</span>
                  <span>$124.00</span>
                </div>
                <button type="button" className="secondary-button">View order</button>
              </article>

              <article className="profile-card">
                <p className="profile-card-label">Saved address</p>
                <h3>Home</h3>
                <p>{fullName}<br />{profile.address1}{profile.address2 ? `, ${profile.address2}` : ''}<br />{profile.city}, {profile.state} {profile.postalCode}</p>
                <button type="button" className="text-button" onClick={() => setSection('addresses')}>Edit address</button>
              </article>

              <article className="profile-card profile-membership">
                <p className="profile-card-label">Sample rewards data</p>
                <p className="profile-card-label">Styled rewards</p>
                <h3>Keep it moving.</h3>
                <p>60 points until your next $10 reward.</p>
                <div className="profile-progress" aria-label="240 of 300 points"><span /></div>
              </article>
            </div>
          </>
        )}

        {section === 'details' && (
          <div className="profile-panel">
            <header className="profile-heading">
              <p className="eyebrow">Account</p>
              <h2>Personal details</h2>
            </header>
            <form className="profile-form" onSubmit={handleProfileSubmit}>
              <div className="profile-form-row">
                <label>First name<input name="firstName" value={profileDraft.firstName} onChange={(event) => setProfileDraft((current) => ({ ...current, firstName: event.target.value }))} required /></label>
                <label>Last name<input name="lastName" value={profileDraft.lastName} onChange={(event) => setProfileDraft((current) => ({ ...current, lastName: event.target.value }))} required /></label>
              </div>
              <label>Email address<input type="email" name="email" value={profileDraft.email} onChange={(event) => setProfileDraft((current) => ({ ...current, email: event.target.value }))} required /></label>
              <label>Phone number<input type="tel" name="phone" value={profileDraft.phone} onChange={(event) => setProfileDraft((current) => ({ ...current, phone: event.target.value }))} /></label>
              <label>Date of birth<input type="date" name="birthday" value={profileDraft.birthday} onChange={(event) => setProfileDraft((current) => ({ ...current, birthday: event.target.value }))} /></label>
              <button type="submit" className="primary-button" disabled={profileLoadFailed}>Save details</button>
              {message && <p className="profile-message" role="status">{message}</p>}
            </form>
          </div>
        )}

        {section === 'addresses' && (
          <div className="profile-panel">
            <header className="profile-heading">
              <p className="eyebrow">Shipping</p>
              <h2>Addresses</h2>
            </header>
            <form className="profile-form" onSubmit={handleProfileSubmit}>
              <label>Address line 1<input name="address1" value={profileDraft.address1} onChange={(event) => setProfileDraft((current) => ({ ...current, address1: event.target.value }))} required /></label>
              <label>Address line 2<input name="address2" value={profileDraft.address2} onChange={(event) => setProfileDraft((current) => ({ ...current, address2: event.target.value }))} /></label>
              <div className="profile-form-row">
                <label>City<input name="city" value={profileDraft.city} onChange={(event) => setProfileDraft((current) => ({ ...current, city: event.target.value }))} required /></label>
                <label>State<input name="state" value={profileDraft.state} onChange={(event) => setProfileDraft((current) => ({ ...current, state: event.target.value }))} required /></label>
              </div>
              <label>Postal code<input name="postalCode" value={profileDraft.postalCode} onChange={(event) => setProfileDraft((current) => ({ ...current, postalCode: event.target.value }))} required /></label>
              <button type="submit" className="primary-button" disabled={profileLoadFailed}>Save address</button>
              {message && <p className="profile-message" role="status">{message}</p>}
            </form>
          </div>
        )}

        {section === 'preferences' && (
          <div className="profile-panel">
            <header className="profile-heading">
              <p className="eyebrow">Updates</p>
              <h2>Communication preferences</h2>
            </header>
            <div className="profile-toggles">
              <label>
                <span><strong>Email updates</strong><small>New drops, offers, and order updates</small></span>
                <input type="checkbox" checked={profileDraft.emailUpdates} onChange={(event) => setProfileDraft((current) => ({ ...current, emailUpdates: event.target.checked }))} />
              </label>
              <label>
                <span><strong>SMS updates</strong><small>Delivery alerts and exclusive offers</small></span>
                <input type="checkbox" checked={profileDraft.smsUpdates} onChange={(event) => setProfileDraft((current) => ({ ...current, smsUpdates: event.target.checked }))} />
              </label>
            </div>
            <button type="button" className="primary-button" onClick={handlePreferencesSave} disabled={profileLoadFailed}>Save preferences</button>
            {message && <p className="profile-message" role="status">{message}</p>}
          </div>
        )}
      </div>
    </section>
  );
}
