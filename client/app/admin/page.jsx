'use client';

import React, { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { useAuth } from '../../lib/auth';
import { adminApi, reportsApi } from '../../lib/api';
import VerdictBadge from '../../components/VerdictBadge';
import {
  ShieldCheck,
  BarChart3,
  BookOpen,
  MapPin,
  FileText,
  Users,
  Sparkles,
  CheckCircle2,
  Archive,
  Trash2,
  Plus,
  Download,
  LogIn,
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';

const TABS = [
  { id: 'overview', label: 'Overview', icon: BarChart3 },
  { id: 'rules', label: 'Rules & AI Extraction', icon: BookOpen },
  { id: 'zones', label: 'Zones (GIS)', icon: MapPin },
  { id: 'reports', label: 'All Reports', icon: FileText },
  { id: 'users', label: 'Users', icon: Users },
];

const STATUS_BADGE = {
  active: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  draft: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  archived: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
};

export default function AdminPanelPage() {
  const { isAuthenticated, user, loading: authLoading } = useAuth();
  const [activeTab, setActiveTab] = useState('overview');
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  // Overview
  const [stats, setStats] = useState(null);
  const [statsLoading, setStatsLoading] = useState(false);

  // Rules
  const [rules, setRules] = useState([]);
  const [ruleFilter, setRuleFilter] = useState('');
  const [rulesLoading, setRulesLoading] = useState(false);
  const [bylawText, setBylawText] = useState('');
  const [extractSourceUrl, setExtractSourceUrl] = useState('');
  const [extractSourceReference, setExtractSourceReference] = useState('');
  const [extractEffectiveDate, setExtractEffectiveDate] = useState('');
  const [extracting, setExtracting] = useState(false);
  const [extractedPreview, setExtractedPreview] = useState(null);
  const [showNewRuleForm, setShowNewRuleForm] = useState(false);
  const [newRule, setNewRule] = useState({
    zoneCode: 'IND-1',
    zoneName: 'Industrial Use Zone',
    region: 'Tamil Nadu',
    applicability: 'Green-category agricultural warehouse without refrigeration',
    industryCategory: 'Green industries',
    far: '2',
    farBasis: 'Normally permissible FSI',
    groundCoveragePct: '',
    maxHeightM: '19.5',
    minRoadWidthM: '7.0',
    front: '6.0',
    side: '3.0',
    rear: '2.0',
    permittedUses: 'agricultural_warehouse_non_refrigerated',
    conditionalUses: '',
    source: '',
    sourceUrl: '',
    sourceReference: '',
    effectiveDate: '',
  });

  // Zones
  const [zones, setZones] = useState([]);
  const [zonesLoading, setZonesLoading] = useState(false);
  const [showNewZoneForm, setShowNewZoneForm] = useState(false);
  const [newZone, setNewZone] = useState({
    code: 'IND-1',
    name: '',
    region: 'Tamil Nadu',
    source: '',
    sourceUrl: '',
    sourceReference: '',
    effectiveDate: '',
    coordinatesJson: '',
  });

  // Reports
  const [reports, setReports] = useState([]);
  const [reportsTotal, setReportsTotal] = useState(0);
  const [reportsPage, setReportsPage] = useState(1);
  const [reportsPages, setReportsPages] = useState(1);
  const [verdictFilter, setVerdictFilter] = useState('');
  const [reportsLoading, setReportsLoading] = useState(false);

  // Users
  const [users, setUsers] = useState([]);
  const [usersLoading, setUsersLoading] = useState(false);

  const isAdmin = Boolean(isAuthenticated && user?.role === 'admin');

  const flashNotice = (msg) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 4000);
  };

  const loadStats = useCallback(async () => {
    if (!isAdmin) return;
    setStatsLoading(true);
    try {
      const data = await adminApi.getStats();
      setStats(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setStatsLoading(false);
    }
  }, [isAdmin]);

  const loadRules = useCallback(async () => {
    if (!isAdmin) return;
    setRulesLoading(true);
    try {
      const data = await adminApi.listRules(ruleFilter || undefined);
      setRules(data.rules || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setRulesLoading(false);
    }
  }, [isAdmin, ruleFilter]);

  const loadZones = useCallback(async () => {
    if (!isAdmin) return;
    setZonesLoading(true);
    try {
      const data = await adminApi.listZones();
      setZones(data.zones || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setZonesLoading(false);
    }
  }, [isAdmin]);

  const loadReports = useCallback(async (page = 1) => {
    if (!isAdmin) return;
    setReportsLoading(true);
    try {
      const data = await adminApi.listReports(page, 15, verdictFilter || undefined);
      setReports(data.reports || []);
      setReportsTotal(data.total || 0);
      setReportsPage(data.page || 1);
      setReportsPages(data.pages || 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setReportsLoading(false);
    }
  }, [isAdmin, verdictFilter]);

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    setUsersLoading(true);
    try {
      const data = await adminApi.listUsers();
      setUsers(data.users || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setUsersLoading(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (!isAdmin) return;
    setError(null);
    if (activeTab === 'overview') loadStats();
    if (activeTab === 'rules') loadRules();
    if (activeTab === 'zones') loadZones();
    if (activeTab === 'reports') loadReports(reportsPage);
    if (activeTab === 'users') loadUsers();
  }, [isAdmin, activeTab, loadStats, loadRules, loadZones, loadReports, loadUsers, reportsPage]);

  // ── Rule Actions ──

  const handleExtractRule = async (saveAsDraft) => {
    setError(null);
    setExtracting(true);
    try {
      const extractionRequest = { bylawText, saveAsDraft };
      if (saveAsDraft) {
        extractionRequest.sourceUrl = extractSourceUrl;
        extractionRequest.sourceReference = extractSourceReference;
        extractionRequest.effectiveDate = extractEffectiveDate;
      }
      const data = await adminApi.extractRule(extractionRequest);
      setExtractedPreview(data.extracted);
      if (saveAsDraft && data.savedRule) {
        flashNotice(`Draft rule "${data.savedRule.zoneCode}" saved for review.`);
        setBylawText('');
        loadRules();
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setExtracting(false);
    }
  };

  const handleCreateRule = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const payload = {
        zoneCode: newRule.zoneCode.trim(),
        zoneName: newRule.zoneName.trim(),
        region: newRule.region.trim(),
        applicability: newRule.applicability.trim(),
        industryCategory: newRule.industryCategory.trim(),
        far: parseFloat(newRule.far),
        farBasis: newRule.farBasis.trim(),
        groundCoveragePct: newRule.groundCoveragePct.trim()
          ? parseFloat(newRule.groundCoveragePct)
          : null,
        maxHeightM: parseFloat(newRule.maxHeightM),
        minRoadWidthM: parseFloat(newRule.minRoadWidthM),
        setbacks: {
          front: parseFloat(newRule.front),
          side: parseFloat(newRule.side),
          rear: parseFloat(newRule.rear),
        },
        permittedUses: newRule.permittedUses.split(',').map((s) => s.trim()).filter(Boolean),
        conditionalUses: newRule.conditionalUses.split(',').map((s) => s.trim()).filter(Boolean),
        source: newRule.source.trim(),
        sourceUrl: newRule.sourceUrl.trim(),
        sourceReference: newRule.sourceReference.trim(),
        effectiveDate: newRule.effectiveDate,
      };
      await adminApi.createRule(payload);
      flashNotice(`Rule "${payload.zoneCode}" created.`);
      setShowNewRuleForm(false);
      loadRules();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleApproveRule = async (id) => {
    setError(null);
    try {
      const updated = await adminApi.approveRule(id);
      flashNotice(`Rule "${updated.zoneCode}" approved and set to active.`);
      loadRules();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleRuleStatus = async (id, status) => {
    setError(null);
    try {
      const updated = await adminApi.updateRule(id, { status });
      flashNotice(`Rule "${updated.zoneCode}" marked as ${status}.`);
      loadRules();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleDeleteRule = async (id, zoneCode) => {
    if (!confirm(`Delete rule "${zoneCode}"?`)) return;
    setError(null);
    try {
      await adminApi.deleteRule(id);
      flashNotice(`Rule "${zoneCode}" deleted.`);
      loadRules();
    } catch (err) {
      setError(err.message);
    }
  };

  // ── Zone Actions ──

  const handleCreateZone = async (e) => {
    e.preventDefault();
    setError(null);
    try {
      const coordinates = JSON.parse(newZone.coordinatesJson);
      await adminApi.createZone(
        {
          code: newZone.code.trim(),
          name: newZone.name.trim(),
          region: newZone.region.trim(),
          source: newZone.source.trim(),
          sourceUrl: newZone.sourceUrl.trim(),
          sourceReference: newZone.sourceReference.trim(),
          effectiveDate: newZone.effectiveDate,
          geometry: { type: 'Polygon', coordinates },
        }
      );
      flashNotice(`Zone "${newZone.code}" created.`);
      setShowNewZoneForm(false);
      loadZones();
    } catch (err) {
      setError(err.message || 'Invalid zone payload');
    }
  };

  const handleDeleteZone = async (id, code) => {
    if (!confirm(`Delete zone "${code}"?`)) return;
    setError(null);
    try {
      await adminApi.deleteZone(id);
      flashNotice(`Zone "${code}" deleted.`);
      loadZones();
    } catch (err) {
      setError(err.message);
    }
  };

  const handleApproveZone = async (id, code) => {
    setError(null);
    try {
      await adminApi.approveZone(id);
      flashNotice(`Zone "${code}" approved for automatic lookup.`);
      loadZones();
    } catch (err) {
      setError(err.message);
    }
  };

  // ── Report Actions ──

  const handleDeleteReport = async (id) => {
    if (!confirm('Delete this user report permanently?')) return;
    setError(null);
    try {
      await reportsApi.deleteById(id);
      flashNotice('Report deleted.');
      loadReports(reportsPage);
    } catch (err) {
      setError(err.message);
    }
  };

  // ── User Actions ──

  const handleToggleUserRole = async (targetUser) => {
    const nextRole = targetUser.role === 'admin' ? 'user' : 'admin';
    if (!confirm(`Change ${targetUser.email} role to "${nextRole}"?`)) return;
    setError(null);
    try {
      await adminApi.updateUserRole(targetUser._id, nextRole);
      flashNotice(`Updated ${targetUser.email} to ${nextRole}.`);
      loadUsers();
    } catch (err) {
      setError(err.message);
    }
  };

  // ── Auth Gates ──

  if (authLoading) {
    return (
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="w-8 h-8 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-sm p-8 text-center flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-indigo-50 dark:bg-indigo-950/60 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Admin Sign In Required</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Sign in with an administrator account to manage zoning rules, GIS boundaries, reports, and users.
          </p>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold px-5 py-2.5 rounded-xl shadow-sm transition-all mt-1"
          >
            <LogIn className="w-4 h-4" />
            <span>Sign In</span>
          </Link>
        </div>
      </div>
    );
  }

  if (user?.role !== 'admin') {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white dark:bg-slate-900 rounded-2xl border border-amber-200 dark:border-amber-900/60 shadow-sm p-8 text-center flex flex-col items-center gap-4">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 flex items-center justify-center text-amber-600 dark:text-amber-400">
            <AlertTriangle className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">Access Restricted</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Your account ({user?.email}) has role <span className="font-mono font-semibold">{user?.role}</span>. Administrator privileges are required to access the Admin Panel.
          </p>
          <Link
            href="/"
            className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
          >
            Return to Map Studio &rarr;
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8 flex flex-col gap-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
            Admin Control Panel
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            Manage statutory zoning rules, LLM-extracted drafts, GIS zones, user reports, and access roles.
          </p>
        </div>
      </div>

      {/* Tab Bar */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200 dark:border-slate-800 pb-3">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all ${
                active
                  ? 'bg-indigo-600 text-white shadow-sm'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Alerts */}
      {error && (
        <div className="bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-xs p-3 rounded-lg">
          {error}
        </div>
      )}
      {notice && (
        <div className="bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs p-3 rounded-lg">
          {notice}
        </div>
      )}

      {/* ── TAB 1: OVERVIEW ── */}
      {activeTab === 'overview' && (
        <div className="flex flex-col gap-6">
          {statsLoading || !stats ? (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-10 text-center text-xs text-slate-500">
              Loading platform metrics...
            </div>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <StatCard label="Registered Users" value={stats.users} sub="Active accounts" />
                <StatCard label="Feasibility Reports" value={stats.reports} sub="Saved across all users" />
                <StatCard
                  label="Zoning Rules"
                  value={stats.rules.active}
                  sub={`${stats.rules.draft} drafts · ${stats.rules.archived} archived`}
                />
                <StatCard label="Mapped GIS Zones" value={stats.zones} sub="2dsphere polygons" />
              </div>

              <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5">
                <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 mb-4">
                  Verdict Distribution
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-900">
                    <div className="text-slate-500 dark:text-slate-400">Feasible</div>
                    <div className="text-lg font-bold text-emerald-700 dark:text-emerald-400 mt-1">
                      {stats.verdicts.feasible}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200/70 dark:border-amber-900">
                    <div className="text-slate-500 dark:text-slate-400">Conditionally Feasible</div>
                    <div className="text-lg font-bold text-amber-700 dark:text-amber-400 mt-1">
                      {stats.verdicts.conditionally_feasible}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-red-50/70 dark:bg-red-950/30 border border-red-200/70 dark:border-red-900">
                    <div className="text-slate-500 dark:text-slate-400">Not Feasible</div>
                    <div className="text-lg font-bold text-red-700 dark:text-red-400 mt-1">
                      {stats.verdicts.not_feasible}
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                    <div className="text-slate-500 dark:text-slate-400">Cannot Assess</div>
                    <div className="text-lg font-bold text-slate-700 dark:text-slate-300 mt-1">
                      {stats.verdicts.cannot_assess}
                    </div>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      )}

      {/* ── TAB 2: RULES & AI EXTRACTION ── */}
      {activeTab === 'rules' && (
        <div className="flex flex-col gap-6">
          {/* LLM Bylaw Extractor (Assumption A29) */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-indigo-500" />
                Extract Draft Rule from Gazette / Bylaw Text
              </h2>
              <span className="text-[11px] text-slate-400">Extracted rules remain Draft until approved</span>
            </div>
            <textarea
              rows={4}
              value={bylawText}
              onChange={(e) => setBylawText(e.target.value)}
              placeholder="Paste municipal bylaw excerpt (e.g., TNCDBR Rule 36 text with FSI, setbacks, height, road width, and permitted uses)..."
              className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 text-xs text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="url"
                placeholder="Official source URL (required to save draft)"
                value={extractSourceUrl}
                onChange={(e) => setExtractSourceUrl(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs"
              />
              <input
                placeholder="Exact clause / page citation"
                value={extractSourceReference}
                onChange={(e) => setExtractSourceReference(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs"
              />
              <input
                type="date"
                aria-label="Rule effective date"
                value={extractEffectiveDate}
                onChange={(e) => setExtractEffectiveDate(e.target.value)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                disabled={extracting || bylawText.trim().length < 20}
                onClick={() => handleExtractRule(false)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-50"
              >
                {extracting ? 'Extracting...' : 'Preview Extraction'}
              </button>
              <button
                disabled={extracting || bylawText.trim().length < 20}
                onClick={() => handleExtractRule(true)}
                className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-50"
              >
                {extracting ? 'Extracting...' : 'Extract & Save as Draft'}
              </button>
            </div>
            {extractedPreview && (
              <pre className="bg-slate-900 text-slate-100 text-[11px] p-3 rounded-lg overflow-x-auto">
                {JSON.stringify(extractedPreview, null, 2)}
              </pre>
            )}
          </div>

          {/* Rules Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {['', 'draft', 'active', 'archived'].map((st) => (
                <button
                  key={st || 'all'}
                  onClick={() => setRuleFilter(st)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold capitalize ${
                    ruleFilter === st
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {st || 'All'}
                </button>
              ))}
            </div>
            <button
              onClick={() => setShowNewRuleForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Rule</span>
            </button>
          </div>

          {/* Manual Rule Form */}
          {showNewRuleForm && (
            <form
              onSubmit={handleCreateRule}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs"
            >
              <input
                required
                placeholder="Zone Code (e.g. IND-1)"
                value={newRule.zoneCode}
                onChange={(e) => setNewRule({ ...newRule, zoneCode: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                placeholder="Zone Name"
                value={newRule.zoneName}
                onChange={(e) => setNewRule({ ...newRule, zoneName: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                placeholder="Region"
                value={newRule.region}
                onChange={(e) => setNewRule({ ...newRule, region: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                placeholder="Applicability / use scope"
                value={newRule.applicability}
                onChange={(e) => setNewRule({ ...newRule, applicability: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                placeholder="Industry category"
                value={newRule.industryCategory}
                onChange={(e) => setNewRule({ ...newRule, industryCategory: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                placeholder="Source Citation (e.g. TNCDBR 2019 Rule 36)"
                value={newRule.source}
                onChange={(e) => setNewRule({ ...newRule, source: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                type="url"
                placeholder="Official source URL"
                value={newRule.sourceUrl}
                onChange={(e) => setNewRule({ ...newRule, sourceUrl: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                placeholder="Exact citation covering these fields"
                value={newRule.sourceReference}
                onChange={(e) => setNewRule({ ...newRule, sourceReference: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                type="date"
                aria-label="Rule effective date"
                value={newRule.effectiveDate}
                onChange={(e) => setNewRule({ ...newRule, effectiveDate: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                type="number"
                step="0.01"
                placeholder="FAR / FSI"
                value={newRule.far}
                onChange={(e) => setNewRule({ ...newRule, far: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                placeholder="FSI basis (e.g. normally permissible)"
                value={newRule.farBasis}
                onChange={(e) => setNewRule({ ...newRule, farBasis: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                type="number"
                step="0.1"
                placeholder="Max Height (m)"
                value={newRule.maxHeightM}
                onChange={(e) => setNewRule({ ...newRule, maxHeightM: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                type="number"
                step="0.1"
                placeholder="Min Road Width (m)"
                value={newRule.minRoadWidthM}
                onChange={(e) => setNewRule({ ...newRule, minRoadWidthM: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                type="number"
                step="0.1"
                placeholder="Front Setback (m)"
                value={newRule.front}
                onChange={(e) => setNewRule({ ...newRule, front: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                type="number"
                step="0.1"
                placeholder="Side Setback (m)"
                value={newRule.side}
                onChange={(e) => setNewRule({ ...newRule, side: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                type="number"
                step="0.1"
                placeholder="Rear Setback (m)"
                value={newRule.rear}
                onChange={(e) => setNewRule({ ...newRule, rear: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                type="number"
                min="1"
                max="100"
                step="0.1"
                placeholder="Coverage % (blank if none)"
                value={newRule.groundCoveragePct}
                onChange={(e) => setNewRule({ ...newRule, groundCoveragePct: e.target.value })}
                className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <input
                required
                placeholder="Permitted uses (comma-separated)"
                value={newRule.permittedUses}
                onChange={(e) => setNewRule({ ...newRule, permittedUses: e.target.value })}
                className="sm:col-span-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
              />
              <p className="sm:col-span-3 text-[11px] text-amber-700 dark:text-amber-400">
                New rules are drafts. They become active only after source metadata is reviewed and approved.
              </p>
              <div className="sm:col-span-3 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewRuleForm(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">
                  Create Rule
                </button>
              </div>
            </form>
          )}

          {/* Rules Table */}
          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 uppercase">
                  <tr>
                    <th className="py-3 px-4">Zone</th>
                    <th className="py-3 px-4">FSI / Height</th>
                    <th className="py-3 px-4">Setbacks (F/S/R)</th>
                    <th className="py-3 px-4">Source</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {rulesLoading ? (
                    <tr><td colSpan={6} className="p-6 text-center text-slate-400">Loading rules...</td></tr>
                  ) : rules.length === 0 ? (
                    <tr><td colSpan={6} className="p-6 text-center text-slate-400">No rules found.</td></tr>
                  ) : (
                    rules.map((r) => (
                      <tr key={r._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-800 dark:text-slate-100">{r.zoneCode}</div>
                          <div className="text-[11px] text-slate-500">{r.zoneName}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div>FSI {r.far}</div>
                          <div className="text-[11px] text-slate-400">{r.maxHeightM}m max · {r.groundCoveragePct}% cov</div>
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {r.setbacks?.front}m / {r.setbacks?.side}m / {r.setbacks?.rear}m
                        </td>
                        <td className="py-3 px-4 max-w-[200px] truncate text-slate-500" title={r.source}>
                          {r.source}
                        </td>
                        <td className="py-3 px-4">
                          <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border capitalize ${STATUS_BADGE[r.status] || ''}`}>
                            {r.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {r.status !== 'active' && (
                              <button
                                onClick={() => handleApproveRule(r._id)}
                                title="Approve & Activate"
                                className="p-1.5 rounded-lg text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </button>
                            )}
                            {r.status === 'active' && (
                              <button
                                onClick={() => handleRuleStatus(r._id, 'archived')}
                                title="Archive Rule"
                                className="p-1.5 rounded-lg text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                              >
                                <Archive className="w-4 h-4" />
                              </button>
                            )}
                            <button
                              onClick={() => handleDeleteRule(r._id, r.zoneCode)}
                              title="Delete Rule"
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ── TAB 3: ZONES ── */}
      {activeTab === 'zones' && (
        <div className="flex flex-col gap-4">
          <div className="flex justify-end">
            <button
              onClick={() => setShowNewZoneForm((v) => !v)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Zone Polygon</span>
            </button>
          </div>

          {showNewZoneForm && (
            <form
              onSubmit={handleCreateZone}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col gap-3 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  required
                  placeholder="Zone Code (e.g. IND-1)"
                  value={newZone.code}
                  onChange={(e) => setNewZone({ ...newZone, code: e.target.value })}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
                <input
                  required
                  placeholder="Zone Name"
                  value={newZone.name}
                  onChange={(e) => setNewZone({ ...newZone, name: e.target.value })}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
                <input
                  required
                  placeholder="Region (e.g. Tamil Nadu)"
                  value={newZone.region}
                  onChange={(e) => setNewZone({ ...newZone, region: e.target.value })}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
                <input
                  required
                  placeholder="Source title"
                  value={newZone.source}
                  onChange={(e) => setNewZone({ ...newZone, source: e.target.value })}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
                <input
                  required
                  type="url"
                  placeholder="Official zoning-map URL"
                  value={newZone.sourceUrl}
                  onChange={(e) => setNewZone({ ...newZone, sourceUrl: e.target.value })}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
                <input
                  required
                  placeholder="Map sheet / page / resolution citation"
                  value={newZone.sourceReference}
                  onChange={(e) => setNewZone({ ...newZone, sourceReference: e.target.value })}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
                <input
                  required
                  type="date"
                  aria-label="Map effective date"
                  value={newZone.effectiveDate}
                  onChange={(e) => setNewZone({ ...newZone, effectiveDate: e.target.value })}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-2"
                />
              </div>
              <p className="text-[11px] text-amber-700 dark:text-amber-400">
                New polygons are drafts. Only approve a geometry digitized from the cited official plan.
              </p>
              <textarea
                rows={3}
                required
                placeholder="GeoJSON Polygon coordinates array [[[lng, lat], ...]]"
                value={newZone.coordinatesJson}
                onChange={(e) => setNewZone({ ...newZone, coordinatesJson: e.target.value })}
                className="font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 p-3"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNewZoneForm(false)}
                  className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700"
                >
                  Cancel
                </button>
                <button type="submit" className="px-4 py-1.5 rounded-lg bg-blue-600 text-white font-semibold">
                  Save Zone
                </button>
              </div>
            </form>
          )}

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/80 text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 uppercase">
                <tr>
                  <th className="py-3 px-4">Code</th>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Region</th>
                  <th className="py-3 px-4">Vertices</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {zonesLoading ? (
                  <tr><td colSpan={5} className="p-6 text-center text-slate-400">Loading zones...</td></tr>
                ) : zones.length === 0 ? (
                  <tr><td colSpan={5} className="p-6 text-center text-slate-400">No mapped zones in database.</td></tr>
                ) : (
                  zones.map((z) => (
                    <tr key={z._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-bold">{z.code}</td>
                      <td className="py-3 px-4">{z.name}</td>
                      <td className="py-3 px-4 text-slate-500">{z.region}</td>
                      <td className="py-3 px-4 font-mono">{z.geometry?.coordinates?.[0]?.length || 0}</td>
                      <td className="py-3 px-4 text-right">
                        {z.status === 'draft' && (
                          <button
                            onClick={() => handleApproveZone(z._id, z.code)}
                            className="mr-2 px-2 py-1 rounded bg-emerald-600 text-white"
                          >
                            Approve sourced map
                          </button>
                        )}
                        <button
                          onClick={() => handleDeleteZone(z._id, z.code)}
                          className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── TAB 4: ALL REPORTS ── */}
      {activeTab === 'reports' && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5">
              {['', 'feasible', 'conditionally_feasible', 'not_feasible', 'cannot_assess'].map((v) => (
                <button
                  key={v || 'all'}
                  onClick={() => { setVerdictFilter(v); setReportsPage(1); }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    verdictFilter === v
                      ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800'
                  }`}
                >
                  {v ? v.replace('_', ' ') : 'All Verdicts'}
                </button>
              ))}
            </div>
            <span className="text-xs text-slate-500">{reportsTotal} total reports</span>
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/80 text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 uppercase">
                  <tr>
                    <th className="py-3 px-4">User</th>
                    <th className="py-3 px-4">Use / Zone</th>
                    <th className="py-3 px-4">Plot Area</th>
                    <th className="py-3 px-4">Verdict</th>
                    <th className="py-3 px-4">Created</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {reportsLoading ? (
                    <tr><td colSpan={6} className="p-6 text-center text-slate-400">Loading reports...</td></tr>
                  ) : reports.length === 0 ? (
                    <tr><td colSpan={6} className="p-6 text-center text-slate-400">No reports found.</td></tr>
                  ) : (
                    reports.map((rep) => (
                      <tr key={rep._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                        <td className="py-3 px-4">
                          <div className="font-semibold">{rep.userId?.name || 'Unknown'}</div>
                          <div className="text-[11px] text-slate-400">{rep.userId?.email || '—'}</div>
                        </td>
                        <td className="py-3 px-4">
                          <div className="capitalize font-medium">{rep.intendedUse?.replace('_', ' ')}</div>
                          <div className="text-[11px] text-slate-400">{rep.zoneCode || 'Outside coverage'}</div>
                        </td>
                        <td className="py-3 px-4 font-mono">
                          {rep.plotAreaSqM ? `${Math.round(rep.plotAreaSqM)} sq m` : '—'}
                        </td>
                        <td className="py-3 px-4">
                          <VerdictBadge verdict={rep.verdict} />
                        </td>
                        <td className="py-3 px-4 text-slate-500">
                          {new Date(rep.createdAt).toLocaleDateString()}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              onClick={() => reportsApi.downloadPdf(rep._id)}
                              title="Download PDF"
                              className="p-1.5 rounded-lg text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteReport(rep._id)}
                              title="Delete Report"
                              className="p-1.5 rounded-lg text-red-600 hover:bg-red-50 dark:hover:bg-red-950/40"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {reportsPages > 1 && (
              <div className="flex items-center justify-between px-4 py-3 border-t border-slate-100 dark:border-slate-800 text-xs">
                <span className="text-slate-500">Page {reportsPage} of {reportsPages}</span>
                <div className="flex gap-1.5">
                  <button
                    disabled={reportsPage <= 1}
                    onClick={() => setReportsPage((p) => p - 1)}
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    disabled={reportsPage >= reportsPages}
                    onClick={() => setReportsPage((p) => p + 1)}
                    className="p-1.5 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ── TAB 5: USERS ── */}
      {activeTab === 'users' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/80 text-[11px] font-semibold text-slate-500 dark:text-slate-400 border-b border-slate-200 dark:border-slate-800 uppercase">
              <tr>
                <th className="py-3 px-4">Name</th>
                <th className="py-3 px-4">Email</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Joined</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {usersLoading ? (
                <tr><td colSpan={5} className="p-6 text-center text-slate-400">Loading users...</td></tr>
              ) : users.length === 0 ? (
                <tr><td colSpan={5} className="p-6 text-center text-slate-400">No users found.</td></tr>
              ) : (
                users.map((u) => {
                  const isSelf = u._id === user?.id;
                  return (
                    <tr key={u._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                      <td className="py-3 px-4 font-semibold">{u.name}</td>
                      <td className="py-3 px-4 text-slate-500">{u.email}</td>
                      <td className="py-3 px-4">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                            u.role === 'admin'
                              ? 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800'
                              : 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700'
                          }`}
                        >
                          {u.role}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-slate-500">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          disabled={isSelf}
                          onClick={() => handleToggleUserRole(u)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40"
                        >
                          {isSelf ? 'Current Admin' : u.role === 'admin' ? 'Demote to User' : 'Promote to Admin'}
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, sub }) {
  return (
    <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col gap-1">
      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">{label}</span>
      <span className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">{value}</span>
      <span className="text-[11px] text-slate-500 dark:text-slate-400">{sub}</span>
    </div>
  );
}
