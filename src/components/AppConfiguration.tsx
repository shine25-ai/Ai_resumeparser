import React, { useState, useEffect } from 'react';
import { Save, AlertCircle, CheckCircle2, Box } from 'lucide-react';
import { SETTINGS_APP, apiFetch } from "../utils/Api";
import { Button, Card, CardFooter, CardHeader } from './ui';

export default function AppConfiguration() {
  const [config, setConfig] = useState({
    enable_bulk_parsing: true,
    bulk_parsing_limit: 5,
    enable_meaning_search: false
  });
  
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  useEffect(() => {
    fetchConfig();
  }, []);

  const fetchConfig = async () => {
    setLoading(true);
    try {
      const response = await apiFetch(SETTINGS_APP);
      if (response.ok) {
        const data = await response.json();
        setConfig({ 
          enable_bulk_parsing: data.enable_bulk_parsing ?? true,
          bulk_parsing_limit: data.bulk_parsing_limit ?? 5,
          enable_meaning_search: data.enable_meaning_search ?? false
        });
      }
    } catch (error) {
      console.error('Failed to fetch App settings:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage({ type: '', text: '' });
    try {
      const payload = {
        enable_bulk_parsing: config.enable_bulk_parsing,
        bulk_parsing_limit: config.bulk_parsing_limit,
        enable_meaning_search: config.enable_meaning_search,
      };
      const response = await apiFetch(SETTINGS_APP, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!response.ok) throw new Error('Failed to save App configuration');
      const data = await response.json();
      setConfig(data);
      setMessage({ type: 'success', text: 'App configuration saved successfully.' });
    } catch (error) {
      setMessage({ type: 'error', text: 'Failed to save configuration.' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="flex justify-center items-center h-40"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-indigo-500"></div></div>;
  }

  return (
    <Card>
      <CardHeader
        title="App Configuration"
        subtitle="Manage bulk resume parsing limits and semantic JD search behavior."
      />

      {message.text && (
        <div className={`p-3.5 rounded-xl mb-5 flex items-center gap-3 text-sm ${message.type === 'success' ? 'bg-emerald-50 border border-emerald-200 text-emerald-700' : 'bg-rose-50 border border-rose-200 text-rose-700'}`}>
          {message.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
          {message.text}
        </div>
      )}

      <form onSubmit={handleSave}>
        <div className="divide-y divide-[var(--line)]">
          <div className="flex items-center justify-between gap-4 py-4 first:pt-0">
            <div>
              <h3 className="text-sm font-medium text-[var(--ink)]">Enable Bulk Parsing</h3>
              <p className="text-xs text-[var(--muted)] mt-1">Allow users to select and parse multiple resumes at once.</p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input 
                type="checkbox" 
                className="sr-only peer" 
                checked={config.enable_bulk_parsing}
                onChange={(e) => setConfig({...config, enable_bulk_parsing: e.target.checked})}
              />
              <div className="w-11 h-6 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-slate-300/40 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--brand)]"></div>
            </label>
          </div>

          <div className="py-4">
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_220px] items-center gap-3">
              <div>
                <label className="block text-sm font-medium text-[var(--ink)]">Max Bulk Files Limit</label>
                <p className="text-xs text-[var(--muted)] mt-1">The maximum number of resumes that can be selected in a single batch.</p>
              </div>
              <div className="relative">
                <Box className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--muted)]" />
                <input
                  type="number"
                  min="1"
                  max="50"
                  required
                  value={config.bulk_parsing_limit}
                  onChange={e => setConfig({...config, bulk_parsing_limit: parseInt(e.target.value) || 5})}
                  className="w-full bg-[var(--app-bg)]/60 border border-[var(--line)] rounded-xl py-2 pl-9 pr-3 text-sm text-[var(--ink)] focus:bg-[var(--surface)] focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-[var(--brand)] transition-colors disabled:opacity-50"
                  disabled={!config.enable_bulk_parsing}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-4 py-4">
            <div className="pr-4">
              <h3 className="text-sm font-medium text-[var(--ink)]">Meaning-based search in JD Match</h3>
              <p className="text-xs text-[var(--muted)] mt-1 leading-relaxed">
                When on, "Describe the role" also matches resumes by meaning, not only by exact words (for example "payments" finds "UPI" or "card processing"), and can add candidates the keyword search missed. Recruiters can still leave it out of a single search. The first search after turning it on takes a few extra seconds while every resume is prepared once.
              </p>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                className="sr-only peer"
                aria-label="Meaning-based search in JD Match"
                checked={config.enable_meaning_search}
                onChange={(e) => setConfig({...config, enable_meaning_search: e.target.checked})}
              />
              <div className="w-11 h-6 bg-slate-200 dark:bg-slate-700 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-slate-300/40 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[var(--brand)]"></div>
            </label>
          </div>
        </div>

        <CardFooter className="justify-end mt-2">
          <Button type="button" variant="secondary" size="sm" onClick={fetchConfig} disabled={saving}>
            Discard changes
          </Button>
          <Button type="submit" variant="primary" size="sm" disabled={saving}>
            {saving ? <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div> : <Save className="w-4 h-4" />}
            {saving ? 'Saving...' : 'Save changes'}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
