import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { supabase } from '../lib/supabaseClient';
import { ENDED_EVENT, whatChanged } from '../lib/session';
import { settleAccounts } from '../lib/savedAccounts';
import SignInEnded from '../components/SignInEnded';

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  loading: boolean;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [ended, setEnded] = useState(false);          // the page is open but the sign-in is over
  const leaving = useRef(false);                      // the person pressed Sign out here: the page goes to the login by itself

  useEffect(() => {
    // Same reasoning as the old dashboard.html: a user arriving via
    // "Continue with Google" lands here with tokens still in the URL
    // fragment, which Supabase parses ASYNCHRONOUSLY. A bare getSession()
    // call on mount can race that parsing and bounce a freshly-logged-in
    // user back to login.
    //
    // THE FIX (2026-10-01): this used to trust the FIRST onAuthStateChange
    // event unconditionally, setting loading=false right away. That first
    // event is usually INITIAL_SESSION, which fires with session=null
    // BEFORE the SDK has finished parsing #access_token=... out of the
    // URL — RequireAuth.tsx then saw loading=false + no user and bounced
    // straight back to LOGIN_URL, which is exactly the "select a Google
    // account, then back to login" bug. A null/undefined session on its
    // own is no longer treated as definitive; only a truthy session, or
    // an explicit SIGNED_OUT, stops loading immediately. Anything else
    // keeps waiting (up to 3s) for a real event, with one direct
    // getSession() call as a last-resort fallback.
    let settled = false;
    let known: string | null = null;                 // whose page this is
    const timer = setTimeout(async () => {
      if (settled) return;
      const { data: { session: current } } = await supabase.auth.getSession();
      settled = true;
      known = current?.user.id ?? null;
      settleAccounts(known);
      setSession(current);
      setLoading(false);
    }, 3000);

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, newSession) => {
      if (settled) {
        // The page used to stop listening here, so it stayed up looking signed in after the sign-in was over and its buttons just failed.
        const change = whatChanged(event, known, newSession?.user.id ?? null, leaving.current);
        if (change === 'ended') setEnded(true);
        else if (change === 'other') window.location.reload();       // another account signed in in another tab: never mix two accounts in one page
        else if (change === 'same') { setSession(newSession); setEnded(false); }
        return;
      }
      if (newSession || event === 'SIGNED_OUT') {
        settled = true;
        known = newSession?.user.id ?? null;
        settleAccounts(known);                         // an account added with Google comes back here: the one before it is kept to switch to
        clearTimeout(timer);
        setSession(newSession);
        setLoading(false);
      }
    });

    const onEnded = () => { if (known && !leaving.current) setEnded(true); };
    window.addEventListener(ENDED_EVENT, onEnded);
    return () => { clearTimeout(timer); subscription.unsubscribe(); window.removeEventListener(ENDED_EVENT, onEnded); };
  }, []);

  // The sign-in is renewed every hour and announced on every return to the tab: the same person stays the same object, so no screen loads again for it.
  const userNow = session?.user ?? null;
  const user = useMemo(() => userNow, [userNow?.id, userNow?.updated_at, userNow?.email]);   // eslint-disable-line react-hooks/exhaustive-deps

  const signOut = async () => {
    leaving.current = true;
    await supabase.auth.signOut({ scope: 'local' });        // only this browser: without it the phone and the PC app are signed out too
    window.location.href = 'https://shoonyaorigins.com/ventures/raptor/';
  };

  return (
    <AuthContext.Provider value={{ session, user, loading, signOut }}>
      {children}
      {ended && <SignInEnded />}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
