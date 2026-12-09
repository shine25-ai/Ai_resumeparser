import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Mail, Save, Server, Key, User, ToggleLeft, ToggleRight, CheckCircle2, AlertCircle } from 'lucide-react';
import { SETTINGS_EMAIL, SETTINGS_EMAIL_TEST, apiFetch } from "../utils/Api";
import { Button, Card, CardFooter, CardHeader } from '../components/ui';
import MailTemplates from '../components/MailTemplates';
import RoleManagement from '../components/RoleManagement';
import AIConfiguration from '../components/AIConfiguration';
import AppConfiguration from '../components/AppConfiguration';
import InterviewTypeManagement from '../components/InterviewTypeManagement';
import IntegrationApiSettings from '../components/IntegrationApiSettings';
import MasterDataManager from '../components/MasterDataManager';
import BrandingSettings from '../components/BrandingSettings';
import CompanySettings from '../components/CompanySettings';
import PlatformSettingsView from '../components/PlatformSettingsView';
import UsersOverview from '../components/UsersOverview';

type SettingsTab =
  | 'company'
  | 'branding'
  | 'app_config'
  | 'config'
  | 'templates'
  | 'ai_config'
  | 'interviewTypes'
  | 'masters'
  | 'roles'
  | 'integration';

const VALID_TABS: SettingsTab[] = [
  'company',
  'branding',
  'app_config',
  'config',
  'templates',
  'ai_config',
  'interviewTypes',
  'masters',
  'roles',
  'integration',
];

export default function Settings() {
  const [searchParams, setSearchParams] = useSearchParams();
  // The super admin in the platform workspace has Platform Settings instead of a company profile.
  const isPlatformAdmin = (() => {
    try {
      const u = JSON.parse(localStorage.getItem('user') || '{}');
      return (u.is_superadmin || u.role === 'superadmin') && (!u.company_id || u.company_id === 'default');
    } catch {
      return false;
    }
  })();
  const tabQuery = searchParams.get('tab') as SettingsTab | null;
  const initialTab: SettingsTab = tabQuery && VALID_TABS.includes(tabQuery) ? tabQuery : 'company';
  const [activeTab, setActiveTab] = useState<SettingsTab>(initialTab);
  const [config, setConfig] = useState({
    smtp_server: '',
    smtp_port: 587,
    smtp_username: '',
    smtp_password: '',
    sender_name: '',
    sender_email: '',
    use_tls: true,
    use_ssl: false,
    smtp_password_set: false
  });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    const tabParam = searchParams.get('tab') as SettingsTab | null;
    if (tabParam && VALID_TABS.includes(tabParam)) {
      setActiveTab(tabParam);
    } else if (!tabParam) {
      setActiveTab('company');
    }
  }, [searchParams]);

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    setLoading(true);
    try {
      // Create a fetch or axios call depending on what's available
      const response = await apiFetch(SETTINGS_EMAIL);
      if (response.ok) {
        const data = await response.json();
        setConfig(prev => ({ ...prev, ...data }));
      }
    } catch (error) {
      console.error('Failed to fetch settings:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage({ type: '', text: '' });
    try {
      const response = await apiFetch(SETTINGS_EMAIL, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config)
      });
      if (!response.ok) throw new Error('Failed to save configuration');
      const data = await response.json();
      setConfig(prev => ({ ...prev, ...data, smtp_password: '' })); // clear password field
      setMessage({ type: 'success', text: 'Email configuration saved successfully.' });
    } catch (error) {
      console.error('Failed to save configuration:', error);
      setMessage({ type: 'error', text: 'Failed to save configuration.' });
    } finally {
      setSaving(false);
    }
  };

  const handleTestEmail = async () => {
    if (!testEmail) {
      setMessage({ type: 'error', text: 'Please enter a test email address.' });
      return;
    }
    setTesting(true);
    setMessage({ type: '', text: '' });
    try {
      const response = await apiFetch(SETTINGS_EMAIL_TEST, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: testEmail })
      });
      if (!response.ok) {
        const errData = await response.json();
        throw new Error(errData.detail || 'Failed to send test email');
      }
      setMessage({ type: 'success', text: 'Test email sent successfully!' });
    } catch (error: any) {
      setMessage({ type: 'error', text: error.message });
    } finally {
      setTesting(false);
    }
  };

  const selectTab = (tab: SettingsTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const navGroups: Array<{ label: string; items: Array<{ id: SettingsTab; label: string }> }> = [
    {
      label: 'General',
      items: [
        { id: 'company', label: isPlatformAdmin ? 'Platform' : 'Company' },
        { id: 'branding', label: isPlatformAdmin ? 'Platform Branding' : 'Branding' },
        { id: 'app_config', label: 'App Configuration' },
      ],
    },
    {
      label: 'Communication',
      items: [
        { id: 'config', label: 'Email Configuration' },
        { id: 'templates', label: 'Mail Templates' },
      ],
    },
    {
      label: 'Recruitment & AI',
      items: [
        { id: 'ai_config', label: 'AI Configuration' },
        { id: 'interviewTypes', label: 'Interview Types' },
        { id: 'masters', label: 'Master Data' },
      ],
    },
    {
      label: 'Administration',
      items: [
        { id: 'roles', label: 'Roles & Access Control' },
        { id: 'integration', label: 'API Integration' },
      ],
    },
  ];

  return (
    <div className="w-full lg:h-full pb-6 lg:pb-0">
      <div className="flex flex-col lg:flex-row gap-5 items-start lg:h-full lg:overflow-hidden">
        <aside
          aria-label="Settings navigation"
          className="w-full lg:w-[216px] shrink-0 rounded-[var(--card-radius)] border border-[var(--line)] bg-[var(--surface)] p-2.5 shadow-[var(--card-shadow)] lg:max-h-full lg:overflow-y-auto"
        >
          <nav className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-x-4">
            {navGroups.map((group, groupIdx) => (
              <div key={group.label} className={groupIdx > 0 ? 'lg:mt-2' : ''}>
                <div className="px-3 pt-1.5 pb-1 text-[11px] font-medium text-[var(--muted)] tracking-wide">
                  {group.label}
                </div>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const isActive = activeTab === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => selectTab(item.id)}
                        aria-current={isActive ? 'page' : undefined}
                        className={`w-full text-left px-3 py-1.5 rounded-[10px] text-[13.5px] leading-snug transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[var(--dark-pill)] text-white font-medium'
                            : 'text-[var(--ink-2)] hover:bg-[var(--hover-bg)] hover:text-[var(--ink)] font-normal'
                        }`}
                      >
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </nav>
        </aside>

        <div className="flex-1 min-w-0 w-full lg:h-full lg:overflow-y-auto lg:pr-1 pb-6">
          {activeTab === 'company' ? (
            isPlatformAdmin ? <PlatformSettingsView /> : <CompanySettings />
          ) : activeTab === 'config' ? (
            loading ? (
              <div className="flex justify-center items-center py-20">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div>
              </div>
            ) : (
              <div className="space-y-6">
                <Card>
                  <CardHeader
                    title="Email Configuration"
                    subtitle="Configure your outgoing SMTP server and sender identity."
                  />

                  {message.text && (
                    <div className={`p-3.5 rounded-xl mb-5 flex items-center gap-3 text-sm ${message.type === 'success' ? 'bg-emerald-50 border border-emerald-200 text-emerald-700' : 'bg-rose-50 border border-rose-200 text-rose-700'}`}>
                      {message.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                      {message.text}
                    </div>
                  )}

                  <form onSubmit={handleSave}>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                      <div>
                        <label className="block text-sm font-medium text-[var(--ink-2)] mb-1.5">SMTP Server</label>
                        <div className="relative">
                          <Server className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)]" />
                          <input
                            type="text"
                            required
                            value={config.smtp_server}
                            onChange={e => setConfig({ ...config, smtp_server: e.target.value })}
                            className="w-full bg-[var(--app-bg)]/60 border border-[var(--line)] rounded-xl py-2 pl-9 pr-4 text-sm text-[var(--ink)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-[var(--brand)] transition-colors"
                            placeholder="smtp.gmail.com"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-[var(--ink-2)] mb-1.5">SMTP Port</label>
                        <div className="relative">
                          <Server className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)]" />
                          <input
                            type="number"
                            required
                            value={config.smtp_port}
                            onChange={e => setConfig({ ...config, smtp_port: parseInt(e.target.value) })}
                            className="w-full bg-[var(--app-bg)]/60 border border-[var(--line)] rounded-xl py-2 pl-9 pr-4 text-sm text-[var(--ink)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-[var(--brand)] transition-colors"
                            placeholder="587"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-[var(--ink-2)] mb-1.5">Username / Email</label>
                        <div className="relative">
                          <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)]" />
                          <input
                            type="text"
                            required
                            value={config.smtp_username}
                            onChange={e => setConfig({ ...config, smtp_username: e.target.value })}
                            className="w-full bg-[var(--app-bg)]/60 border border-[var(--line)] rounded-xl py-2 pl-9 pr-4 text-sm text-[var(--ink)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-[var(--brand)] transition-colors"
                            placeholder="hr@company.com"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-[var(--ink-2)] mb-1.5">
                          Password {config.smtp_password_set && <span className="text-emerald-600 text-xs ml-2 font-semibold">(Saved)</span>}
                        </label>
                        <div className="relative">
                          <Key className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)]" />
                          <input
                            type="password"
                            required={!config.smtp_password_set}
                            value={config.smtp_password}
                            onChange={e => setConfig({ ...config, smtp_password: e.target.value })}
                            className="w-full bg-[var(--app-bg)]/60 border border-[var(--line)] rounded-xl py-2 pl-9 pr-4 text-sm text-[var(--ink)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-[var(--brand)] transition-colors"
                            placeholder={config.smtp_password_set ? "Enter new password to change" : "Enter SMTP password"}
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-[var(--ink-2)] mb-1.5">Sender Name</label>
                        <div className="relative">
                          <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)]" />
                          <input
                            type="text"
                            required
                            value={config.sender_name}
                            onChange={e => setConfig({ ...config, sender_name: e.target.value })}
                            className="w-full bg-[var(--app-bg)]/60 border border-[var(--line)] rounded-xl py-2 pl-9 pr-4 text-sm text-[var(--ink)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-[var(--brand)] transition-colors"
                            placeholder="HR Department"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-sm font-medium text-[var(--ink-2)] mb-1.5">Sender Email</label>
                        <div className="relative">
                          <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)]" />
                          <input
                            type="email"
                            required
                            value={config.sender_email}
                            onChange={e => setConfig({ ...config, sender_email: e.target.value })}
                            className="w-full bg-[var(--app-bg)]/60 border border-[var(--line)] rounded-xl py-2 pl-9 pr-4 text-sm text-[var(--ink)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-[var(--brand)] transition-colors"
                            placeholder="no-reply@company.com"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-8 py-4 mt-4 border-t border-[var(--line)]">
                      <div className="flex items-center gap-2.5 cursor-pointer" onClick={() => setConfig({ ...config, use_tls: !config.use_tls })}>
                        {config.use_tls ? <ToggleRight className="w-7 h-7 text-[var(--brand)]" /> : <ToggleLeft className="w-7 h-7 text-[var(--muted)]" />}
                        <span className="text-sm text-[var(--ink-2)] font-medium">Use TLS</span>
                      </div>
                      <div className="flex items-center gap-2.5 cursor-pointer" onClick={() => setConfig({ ...config, use_ssl: !config.use_ssl })}>
                        {config.use_ssl ? <ToggleRight className="w-7 h-7 text-[var(--brand)]" /> : <ToggleLeft className="w-7 h-7 text-[var(--muted)]" />}
                        <span className="text-sm text-[var(--ink-2)] font-medium">Use SSL</span>
                      </div>
                    </div>

                    <CardFooter className="justify-end mt-0">
                      <Button type="submit" variant="primary" size="sm" disabled={saving}>
                        {saving ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div> : <Save className="w-4 h-4" />}
                        {saving ? 'Saving...' : 'Save changes'}
                      </Button>
                    </CardFooter>
                  </form>
                </Card>

                <Card>
                  <CardHeader title="Test Configuration" subtitle="Send a test email to verify your SMTP credentials." />
                  <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                    <div className="flex-1">
                      <label className="block text-sm font-medium text-[var(--ink-2)] mb-1.5">Test Email Address</label>
                      <input
                        type="email"
                        value={testEmail}
                        onChange={e => setTestEmail(e.target.value)}
                        className="w-full bg-[var(--app-bg)]/60 border border-[var(--line)] rounded-xl py-2 px-4 text-sm text-[var(--ink)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-[var(--brand)] transition-colors"
                        placeholder="test@example.com"
                      />
                    </div>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={handleTestEmail}
                      disabled={testing || !testEmail}
                    >
                      {testing ? 'Sending...' : 'Send Test Email'}
                    </Button>
                  </div>
                </Card>
              </div>
            )
          ) : activeTab === 'templates' ? (
            <MailTemplates />
          ) : activeTab === 'roles' ? (
            <>
              <UsersOverview />
              <RoleManagement />
            </>
          ) : activeTab === 'ai_config' ? (
            <AIConfiguration />
          ) : activeTab === 'app_config' ? (
            <AppConfiguration />
          ) : activeTab === 'integration' ? (
            <IntegrationApiSettings />
          ) : activeTab === 'masters' ? (
            <MasterDataManager />
          ) : activeTab === 'branding' ? (
            <BrandingSettings />
          ) : (
            <InterviewTypeManagement />
          )}
        </div>
      </div>
    </div>
  );
}
