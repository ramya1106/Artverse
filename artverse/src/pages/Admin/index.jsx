import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import AdminNav from '../../components/AdminNav';
import LoginForm from '../../components/LoginForm';
import UploadPost from '../../components/UploadPost';
import BulkUpload from '../../components/BulkUpload';
import PricingManager from '../../components/PricingManager';
import UpdateFollowers from '../../components/UpdateFollowers';
import AdminGallery from '../../components/AdminGallery';
import RevenueStats from '../../components/RevenueStats';
import {
  DashboardPage,
  DashboardMain,
  DashboardHeading,
  DashboardEyebrow,
  DashboardTitle,
  TabRow,
  Tab,
  ContentCard,
} from './styledComponents';

const TABS = [
  { id: 'upload', label: 'Upload Post' },
  { id: 'bulk', label: 'Bulk Upload' },
  { id: 'gallery', label: 'Gallery' },
  { id: 'pricing', label: 'Pricing' },
  { id: 'followers', label: 'Update Followers' },
];

const AdminDashboard = () => {
  const [activeTab, setActiveTab] = useState('upload');
  // The bulk screen holds a whole batch the admin is working on. Once opened it stays mounted (hidden) when
  // another tab is chosen, so switching tabs never loses the batch.
  const [bulkOpened, setBulkOpened] = useState(false);
  useEffect(() => { if (activeTab === 'bulk') setBulkOpened(true); }, [activeTab]);

  return (
    <DashboardPage>
      <AdminNav showLogout />
      <DashboardMain>
        <DashboardHeading>
          <DashboardEyebrow>Content Management</DashboardEyebrow>
          <DashboardTitle>Dashboard</DashboardTitle>
        </DashboardHeading>

        <RevenueStats />

        <TabRow>
          {TABS.map((tab) => (
            <Tab
              key={tab.id}
              $active={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
            </Tab>
          ))}
        </TabRow>

        {activeTab !== 'gallery' && activeTab !== 'bulk' && (
          <ContentCard>
            {activeTab === 'upload' && <UploadPost />}
            {activeTab === 'pricing' && <PricingManager />}
            {activeTab === 'followers' && <UpdateFollowers />}
          </ContentCard>
        )}
      </DashboardMain>

      {/* Gallery is full-width (same layout as the public site), so it sits
          outside the narrow DashboardMain column. */}
      {activeTab === 'gallery' && <AdminGallery />}

      {/* The bulk review screen needs the full width too */}
      {bulkOpened && <div style={{ display: activeTab === 'bulk' ? 'block' : 'none' }}><BulkUpload /></div>}
    </DashboardPage>
  );
};

// Shows the login page until the admin is signed in
const Admin = () => {
  const { isAuthenticated, checking } = useAuth();
  // The welcome animation only plays when the login screen was actually shown and then the
  // sign-in succeeded. A session restored after a refresh goes straight to the dashboard.
  const [sawLogin, setSawLogin] = useState(false);
  const [welcomeDone, setWelcomeDone] = useState(false);
  const finishWelcome = useCallback(() => setWelcomeDone(true), []);

  useEffect(() => {
    if (!checking && !isAuthenticated) {
      setSawLogin(true);
      setWelcomeDone(false);
    }
  }, [checking, isAuthenticated]);

  if (checking) return <AdminNav showLogout={false} />; // restoring saved session

  const welcoming = isAuthenticated && sawLogin && !welcomeDone;

  if (!isAuthenticated || welcoming) {
    return (
      <>
        <AdminNav showLogout={false} />
        <LoginForm celebrate={welcoming} onComplete={finishWelcome} />
      </>
    );
  }

  return <AdminDashboard />;
};

export default Admin;
