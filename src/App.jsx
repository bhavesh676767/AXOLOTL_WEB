import React, { Suspense, useCallback, useState, useEffect } from 'react';
import SitePreloader from './components/SitePreloader';
import HeroSection from './components/HeroSection';
import SecondSection from './components/SecondSection';
import VenueSection from './components/VenueSection';
import HowToWinSection from './components/HowToWinSection';
import LootSection from './components/LootSection';
import SponsorsSection from './components/SponsorsSection';
import Footer from './components/Footer';
import FaqSection from './components/FaqSection';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { signOut } from './lib/auth';
import { loadMyProfile } from './lib/profile';
import { navigateTo } from './utils/navigation';
import { captureReferralLink } from './lib/referrals';
import { queryClient } from './lib/queryClient';

const RegisterPage = React.lazy(() => import('./components/RegisterPage'));
const AccountPage = React.lazy(() => import('./components/AccountPage'));
const DashboardPage = React.lazy(() => import('./components/DashboardPage'));
const ProfileSetupPage = React.lazy(() => import('./components/ProfileSetupPage'));
const RegistrationPayment = React.lazy(() => import('./components/RegistrationPayment'));

function App() {
  useEffect(() => { captureReferralLink(); }, []);
  const [route, setRoute] = useState(window.location.hash);
  const [transitioning, setTransitioning] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [user, setUser] = useState(null);
  const [member, setMember] = useState(null);
  const [profileReady, setProfileReady] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [profileAttempt, setProfileAttempt] = useState(0);
  const cachedUserId = React.useRef(null);
  const completeLoading = useCallback(() => setIsLoading(false), []);

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(window.location.hash);
      window.setTimeout(() => setTransitioning(false), 260);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  useEffect(() => {
    if (!user?.id) { setMember(null); setProfileReady(true); setProfileError(''); return undefined; }
    let active = true;
    setProfileReady(false);
    loadMyProfile(user.id).then((details) => {
      if (!active) return;
      setMember(details);
      setProfileError('');
      setProfileReady(true);
    }).catch((error) => {
      if (!active) return;
      setProfileError(error.message);
      setProfileReady(true);
    });
    return () => { active = false; };
  }, [user?.id, profileAttempt]);

  useEffect(() => {
    const start = () => {
      setTransitioning(true);
      setIsLoading(true);
    };
    window.addEventListener('axolotl:route-transition', start);
    return () => window.removeEventListener('axolotl:route-transition', start);
  }, []);

  useEffect(() => {
    if (!supabase) return undefined;

    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      if (data.session) {
        const { error } = await supabase.auth.getUser();
        if (!active) return;
        if (error?.status === 401 || error?.status === 403) {
          await supabase.auth.signOut({ scope: 'local' });
          if (!active) return;
          setUser(null);
          setAuthReady(true);
          return;
        }
      }
      cachedUserId.current = data.session?.user?.id ?? null;
      setUser(data.session?.user ?? null);
      setAuthReady(true);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === 'INITIAL_SESSION') return;
      const nextId = nextSession?.user?.id ?? null;
      if (cachedUserId.current && cachedUserId.current !== nextId) queryClient.clear();
      cachedUserId.current = nextId;
      setUser(nextSession?.user ?? null);
      setAuthReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (authReady && (['#projects', '#assembly', '#submission', '#setup', '#admin', '#payment', '#prompt'].includes(route) || route.startsWith('#questions')) && !user) navigateTo('#sign-in');
  }, [authReady, route, user]);

  const backHome = () => { window.location.hash = ''; };
  const openProjects = () => navigateTo('#projects');
  const handleSignOut = async () => {
    const result = await signOut();
    if (!result.error) {
      queryClient.clear();
      setUser(null);
      setMember(null);
      window.location.hash = '';
    }
    return result;
  };
  const accountRoute = ['#projects', '#assembly', '#submission', '#setup', '#admin', '#payment', '#prompt', '#sign-in', '#register'].includes(route) || route.startsWith('#questions');
  const completedProfile = Boolean(member?.profile && member?.privateDetails);
  useEffect(() => {
    if (profileReady && route === '#admin' && completedProfile && !member.profile.is_admin) navigateTo('#projects');
  }, [profileReady, route, completedProfile, member?.profile?.is_admin]);
  useEffect(() => {
    if (profileReady && route === '#payment' && member?.profile?.is_admin) navigateTo('#projects');
  }, [profileReady, route, member?.profile?.is_admin]);
  const accountPage = !profileReady ? <main className="min-h-screen bg-[#f9f7eb]" />
    : profileError ? <main className="grid min-h-screen place-items-center bg-[#f9f7eb] p-6 text-[#07090e]"><div className="rounded-2xl bg-white p-8 text-center"><p className="font-semibold">{profileError}</p><button type="button" onClick={() => setProfileAttempt((value) => value + 1)} className="mt-4 rounded-xl bg-[#0b6a6d] px-5 py-3 font-bold text-white">Retry</button></div></main>
    : !completedProfile || route === '#setup' ? <ProfileSetupPage key={user?.id + (route === '#setup' ? '-edit' : '-new')} user={user} profile={member?.profile} privateDetails={member?.privateDetails} onSaved={(details) => { setMember(details); queryClient.invalidateQueries({ queryKey: ['assembly', user.id] }); queryClient.invalidateQueries({ queryKey: ['showdown', user.id] }); }} />
    : route === '#payment' ? <main className="flex min-h-screen flex-col items-center justify-center bg-[#f8f4eb] px-4 py-10"><RegistrationPayment user={user} onPaid={() => { queryClient.invalidateQueries({ queryKey: ['assembly', user.id] }); queryClient.invalidateQueries({ queryKey: ['showdown', user.id] }); setProfileAttempt((value) => value + 1); navigateTo('#projects'); }} /></main>
    : <DashboardPage user={user} profile={member.profile} payment={member.payment} onPaymentConfirmed={() => { queryClient.invalidateQueries({ queryKey: ['assembly', user.id] }); queryClient.invalidateQueries({ queryKey: ['showdown', user.id] }); setProfileAttempt((value) => value + 1); }} route={route} onSignOut={handleSignOut}
      introSeen={member.privateDetails.dashboard_intro_seen}
      onIntroSeen={() => setMember((current) => ({ ...current, privateDetails: { ...current.privateDetails, dashboard_intro_seen: true } }))} />;
  const page = user && accountRoute ? accountPage
    : route === '#register' && !user ? <RegisterPage onBack={backHome} onAuthenticated={openProjects} />
    : route === '#sign-in' && !user ? <AccountPage onBack={backHome} onAuthenticated={openProjects} user={user} />
    : route === '#forgot-password' ? <AccountPage mode="forgot" onBack={backHome} onAuthenticated={openProjects} user={user} />
    : route === '#reset-password' ? <AccountPage mode="reset" onBack={backHome} onAuthenticated={openProjects} user={user} />
    : <main className="w-full min-h-screen bg-black"><HeroSection user={user} onSignOut={handleSignOut} /><SecondSection /><VenueSection /><HowToWinSection /><LootSection /><SponsorsSection /><FaqSection /><Footer /></main>;

  return <><Suspense fallback={<main className="min-h-screen bg-[#f8f4eb]" />}>{page}</Suspense><div aria-hidden="true" className={`pointer-events-none fixed inset-0 z-[100] bg-[#07090e] transition-all duration-300 ${transitioning ? 'scale-100 opacity-80' : 'scale-110 opacity-0'}`} />{isLoading && <SitePreloader onComplete={completeLoading} minimumDuration={route === '' ? 1050 : 700} />}</>;
}

export default App;
