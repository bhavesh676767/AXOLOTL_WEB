import React, { useState, useEffect } from 'react';
import SitePreloader from './components/SitePreloader';
import HeroSection from './components/HeroSection';
import SecondSection from './components/SecondSection';
import HowToWinSection from './components/HowToWinSection';
import LootSection from './components/LootSection';
import SponsorsSection from './components/SponsorsSection';
import Footer from './components/Footer';
import RegisterPage from './components/RegisterPage';
import AccountPage from './components/AccountPage';
import DashboardPage from './components/DashboardPage';
import FaqSection from './components/FaqSection';
import { isSupabaseConfigured, supabase } from './lib/supabase';
import { signOut } from './lib/auth';
import { navigateTo } from './utils/navigation';

function App() {
  const [route, setRoute] = useState(window.location.hash);
  const [transitioning, setTransitioning] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [user, setUser] = useState(null);

  useEffect(() => {
    const handleHashChange = () => {
      setRoute(window.location.hash);
      window.setTimeout(() => setTransitioning(false), 260);
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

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
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setUser(data.session?.user ?? null);
      setAuthReady(true);
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setUser(nextSession?.user ?? null);
      setAuthReady(true);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (authReady && route === '#projects' && !user) navigateTo('#sign-in');
  }, [authReady, route, user]);

  const backHome = () => { window.location.hash = ''; };
  const openProjects = () => navigateTo('#projects');
  const handleSignOut = async () => {
    const result = await signOut();
    if (!result.error) {
      setUser(null);
      window.location.hash = '';
    }
    return result;
  };
  const page = route === '#register' && !user ? <RegisterPage onBack={backHome} onAuthenticated={openProjects} /> : route === '#sign-in' && !user ? <AccountPage onBack={backHome} onAuthenticated={openProjects} user={user} /> : route === '#forgot-password' ? <AccountPage mode="forgot" onBack={backHome} onAuthenticated={openProjects} user={user} /> : route === '#reset-password' ? <AccountPage mode="reset" onBack={backHome} onAuthenticated={openProjects} user={user} /> : (route === '#projects' || (user && (route === '#sign-in' || route === '#register'))) && user ? <DashboardPage user={user} onSignOut={handleSignOut} /> : <main className="w-full min-h-screen bg-black"><HeroSection user={user} onSignOut={handleSignOut} /><SecondSection /><HowToWinSection /><LootSection /><SponsorsSection /><FaqSection /><Footer /></main>;

  return <>{page}<div aria-hidden="true" className={`pointer-events-none fixed inset-0 z-[100] bg-[#07090e] transition-all duration-300 ${transitioning ? 'scale-100 opacity-80' : 'scale-110 opacity-0'}`} />{isLoading && <SitePreloader onComplete={() => setIsLoading(false)} minimumDuration={route === '' ? 1050 : 700} />}</>;
}

export default App;
