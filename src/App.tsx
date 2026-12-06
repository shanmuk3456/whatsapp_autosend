import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { AppProvider } from './contexts/AppContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DashboardLayout } from './layouts/DashboardLayout';

// Import Pages
import { Dashboard } from './pages/Dashboard';
import { Campaigns } from './pages/Campaigns';
import { GoogleSheet } from './pages/GoogleSheet';
import { ExcelContacts } from './pages/ExcelContacts';
import { VoiceBroadcast } from './pages/VoiceBroadcast';
import { Queue } from './pages/Queue';
import { Logs } from './pages/Logs';
import { Settings } from './pages/Settings';
import { NotFound } from './pages/NotFound';

export const App: React.FC = () => {
  return (
    <ErrorBoundary>
      <AppProvider>
          <Router>
            <DashboardLayout>
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/campaigns" element={<Campaigns />} />
                <Route path="/sheet" element={<GoogleSheet />} />
                <Route path="/excel" element={<ExcelContacts />} />
                <Route path="/voice" element={<VoiceBroadcast />} />
                <Route path="/queue" element={<Queue />} />
                <Route path="/logs" element={<Logs />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </DashboardLayout>
          </Router>
        </AppProvider>
    </ErrorBoundary>
  );
};

export default App;
