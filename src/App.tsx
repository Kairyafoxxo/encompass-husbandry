import { useCallback, useState } from 'react';
import { HashRouter, Route, Routes } from 'react-router-dom';
import type { EventType } from './db';
import { LogSheet } from './components/LogSheet';
import { TabBar } from './components/TabBar';
import { ToastProvider } from './components/ui';
import { AnimalDetail } from './screens/AnimalDetail';
import { AnimalForm } from './screens/AnimalForm';
import { Animals } from './screens/Animals';
import { Labels, Racks } from './screens/Racks';
import { Settings } from './screens/Settings';
import { Today } from './screens/Today';
import { Welcome } from './screens/Welcome';
import { useData } from './useData';

export function App() {
  const data = useData();
  const [log, setLog] = useState<{ animalId?: string; type?: EventType } | null>(null);
  const openLog = useCallback((animalId?: string, type?: EventType) => setLog({ animalId, type }), []);

  if (!data.loaded) return null;
  if (!data.profile.onboarded) return <ToastProvider><Welcome profile={data.profile} /></ToastProvider>;

  return (
    <ToastProvider>
      <HashRouter>
        <div className="app">
          <Routes>
            <Route path="/" element={<Today data={data} openLog={openLog} />} />
            <Route path="/animals" element={<Animals data={data} />} />
            <Route path="/new" element={<AnimalForm data={data} />} />
            <Route path="/animal/:id" element={<AnimalDetail data={data} openLog={openLog} />} />
            <Route path="/animal/:id/edit" element={<AnimalForm data={data} />} />
            <Route path="/racks" element={<Racks data={data} />} />
            <Route path="/labels" element={<Labels data={data} />} />
            <Route path="/settings" element={<Settings data={data} />} />
          </Routes>
          <TabBar onLog={() => openLog()} />
        </div>
        {log && <LogSheet animalId={log.animalId} initialType={log.type} onClose={() => setLog(null)} />}
      </HashRouter>
    </ToastProvider>
  );
}
