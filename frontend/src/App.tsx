import { useState } from 'react';
import Login from './Login';
import Hero from './Hero';
import Dashboard from './Dashboard';

type Screen = 'login' | 'hero' | 'dashboard';

function App() {
  const [screen, setScreen] = useState<Screen>('login');
  const [userName, setUserName] = useState('');

  const handleLogin = (_token: string, name: string) => {
    setUserName(name);
    setScreen('hero');
  };

  const handleLogout = () => {
    localStorage.removeItem('ownerToken');
    localStorage.removeItem('userName');
    setScreen('login');
  };

  if (screen === 'login') return <Login onLogin={handleLogin} />;
  if (screen === 'hero') return <Hero onEnter={() => setScreen('dashboard')} />;
  return <Dashboard userName={userName} onLogout={handleLogout} />;
}

export default App;
