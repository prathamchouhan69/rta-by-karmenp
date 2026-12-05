import { useCallback, useEffect, useState } from 'react';
import {
  DEFAULT_DOCUMENT_TEMPLATE_V1,
  formatSeriesNumber,
  type DocumentNumberSeries,
  type DocumentSemanticStatus,
  type KarmCompanySettings,
  type KarmDocument,
  type TermsPreset,
  type TermsSection,
} from '@karm/shared';
import { api } from '../app/api';
import { useAuth } from '../app/auth';
import { useWorkspace } from '../app/workspace';
import {
  buildSeedDocumentSystemState,
  loadLocalDocumentSystem,
  nextRevisionLetter,
  nowIstAuditStamp,
  saveLocalDocumentSystem,
  type DocumentSystemState,
} from './document-system-store';

export function useDocumentSystem() {
  const { authMethod } = useAuth();
  const { notify, snapshot } = useWorkspace();
  const isServerBacked = authMethod === 'setup_code';
  const actorName = snapshot.operator === 'Karmen' ? 'Karmen Parmar' : snapshot.operator || 'Pratham Chouhan';

  const [state, setState] = useState<DocumentSystemState>(() => loadLocalDocumentSystem());
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    if (!isServerBacked) {
      setState(loadLocalDocumentSystem());
      return;
    }
    setLoading(true);
    try {
      const remote = await api.documentSystemState();
      setState(remote);
    } catch {
      setState(loadLocalDocumentSystem());
    } finally {
      setLoading(false);
    }
  }, [isServerBacked]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const mutateLocal = useCallback((updater: (prev: DocumentSystemState) => DocumentSystemState) => {
    setState((prev) => {
      const next = updater(prev);
      saveLocalDocumentSystem(next);
      return next;
    });
  }, []);

  const createDocument = async (doc: KarmDocument, reason: string): Promise<KarmDocument> => {
    if (isServerBacked) {
      const res = await api.documentSystemCreateDocument({ ...doc, confirmed: true, actor: actorName, reason });
      await refresh();
      notify(`Draft ${res.document.documentNumber} created on template v1.0.`, 'success');
      return res.document;
    }
    const created: KarmDocument = { ...doc, id: `doc-${Date.now()}`, templateVersion: 'v1.0', lockedAfterIssue: false };
    mutateLocal((prev) => ({
      ...prev,
      documents: [created, ...prev.documents],
      audit: [
        {
          id: `aud-${Date.now()}`,
          timestampIst: nowIstAuditStamp(),
          actor: actorName,
          action: 'document_created',
          targetId: created.id,
          targetNumber: created.documentNumber,
          field: `${created.documentType} Draft`,
          after: `${created.documentNumber} (${created.billTo.name})`,
          reason,
        },
        ...prev.audit,
      ],
    }));
    notify(`Draft ${created.documentNumber} created on template v1.0.`, 'success');
    return created;
  };

  const saveDraft = async (doc: KarmDocument, reason: string): Promise<void> => {
    if (isServerBacked) {
      await api.documentSystemUpdateDocument(doc.id, { ...doc, confirmed: true, actor: actorName, reason, createRevision: false });
      await refresh();
      notify(`Saved ${doc.documentNumber}.`, 'success');
      return;
    }
    mutateLocal((prev) => {
      const exists = prev.documents.some((d) => d.id === doc.id);
      const updatedDocs = exists
        ? prev.documents.map((d) => (d.id === doc.id ? { ...doc, updatedAt: new Date().toISOString() } : d))
        : [{ ...doc, updatedAt: new Date().toISOString() }, ...prev.documents];
      return {
        ...prev,
        documents: updatedDocs,
        audit: [
          {
            id: `aud-${Date.now()}`,
            timestampIst: nowIstAuditStamp(),
            actor: actorName,
            action: 'document_updated',
            targetId: doc.id,
            targetNumber: doc.documentNumber,
            field: 'Document Content / Clauses',
            after: `${doc.termsSections.length} T&C sections`,
            reason,
          },
          ...prev.audit,
        ],
      };
    });
    notify(`Saved ${doc.documentNumber}.`, 'success');
  };

  const issueDocument = async (doc: KarmDocument, status: DocumentSemanticStatus, reason: string): Promise<void> => {
    const label = doc.documentType === 'Quotation' && status === 'issued' ? 'STATUS: QUOTATION ISSUED' : `STATUS: ${status.toUpperCase()}`;
    if (isServerBacked) {
      // Save latest edits first if draft, then issue
      if (!doc.lockedAfterIssue) {
        await api.documentSystemUpdateDocument(doc.id, { ...doc, confirmed: true, actor: actorName, reason, createRevision: false });
      }
      await api.documentSystemIssueDocument(doc.id, { confirmed: true, status, statusBadgeLabel: label, actor: actorName, reason });
      await refresh();
      notify(`${doc.documentNumber} issued and locked.`, 'success');
      return;
    }
    mutateLocal((prev) => {
      const targetSeries = prev.series.find((s) => s.id === doc.seriesId);
      const m = doc.documentNumber.match(/(\d+)[A-Z]*$/);
      const seq = m?.[1] ? parseInt(m[1], 10) : 0;
      return {
        ...prev,
        documents: prev.documents.map((d) =>
          d.id === doc.id
            ? { ...doc, status, statusBadgeLabel: label, lockedAfterIssue: true, updatedAt: new Date().toISOString() }
            : d,
        ),
        series: targetSeries && doc.numberingMode !== 'manual' && seq > 0
          ? prev.series.map((s) =>
              s.id === targetSeries.id
                ? {
                    ...s,
                    highestUsedNumber: Math.max(s.highestUsedNumber, seq),
                    nextNumber: Math.max(s.nextNumber, Math.max(s.highestUsedNumber, seq) + 1),
                  }
                : s,
            )
          : prev.series,
        audit: [
          {
            id: `aud-${Date.now()}`,
            timestampIst: nowIstAuditStamp(),
            actor: actorName,
            action: 'document_issued',
            targetId: doc.id,
            targetNumber: doc.documentNumber,
            field: 'Document Status',
            before: doc.status,
            after: `${status} (Locked)`,
            reason,
          },
          ...prev.audit,
        ],
      };
    });
    notify(`${doc.documentNumber} issued and locked.`, 'success');
  };

  const createRevision = async (doc: KarmDocument, reason: string): Promise<KarmDocument | null> => {
    if (isServerBacked) {
      const res = await api.documentSystemUpdateDocument(doc.id, { ...doc, confirmed: true, actor: actorName, reason, createRevision: true });
      await refresh();
      notify(`Created revision ${res.document.documentNumber}.`, 'success');
      return res.document;
    }
    const nextRev = nextRevisionLetter(doc.revisionSuffix);
    const base = doc.revisionSuffix ? doc.documentNumber.slice(0, -doc.revisionSuffix.length) : doc.documentNumber;
    const revDoc: KarmDocument = {
      ...structuredClone(doc),
      id: `doc-rev-${Date.now()}`,
      documentNumber: `${base}${nextRev}`,
      revisionSuffix: nextRev,
      titleQualifier: '(REVISED)',
      status: 'draft',
      statusBadgeLabel: 'DRAFT (REVISION)',
      lockedAfterIssue: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    mutateLocal((prev) => ({
      ...prev,
      documents: [revDoc, ...prev.documents],
      audit: [
        {
          id: `aud-${Date.now()}`,
          timestampIst: nowIstAuditStamp(),
          actor: actorName,
          action: 'revision_created_from_issued',
          targetId: revDoc.id,
          targetNumber: revDoc.documentNumber,
          field: 'Document Revision',
          before: doc.documentNumber,
          after: revDoc.documentNumber,
          reason,
        },
        ...prev.audit,
      ],
    }));
    notify(`Created revision ${revDoc.documentNumber}.`, 'success');
    return revDoc;
  };

  const cancelDocument = async (doc: KarmDocument, reason: string): Promise<void> => {
    if (isServerBacked) {
      await api.documentSystemCancelDocument(doc.id, { confirmed: true, actor: actorName, reason });
      await refresh();
      notify(`${doc.documentNumber} marked CANCELLED (number preserved in grey).`, 'info');
      return;
    }
    mutateLocal((prev) => ({
      ...prev,
      documents: prev.documents.map((d) =>
        d.id === doc.id ? { ...d, status: 'cancelled', statusBadgeLabel: 'CANCELLED', lockedAfterIssue: true } : d,
      ),
      audit: [
        {
          id: `aud-${Date.now()}`,
          timestampIst: nowIstAuditStamp(),
          actor: actorName,
          action: 'document_cancelled',
          targetId: doc.id,
          targetNumber: doc.documentNumber,
          field: 'Document Status',
          before: doc.status,
          after: 'cancelled (number preserved in grey)',
          reason,
        },
        ...prev.audit,
      ],
    }));
    notify(`${doc.documentNumber} marked CANCELLED (number preserved in grey).`, 'info');
  };

  const savePreset = async (preset: {
    name: string;
    category: TermsPreset['category'];
    description: string;
    sections: TermsSection[];
    summaryRows?: Array<{ label: string; text: string }>;
  }): Promise<void> => {
    if (isServerBacked) {
      await api.documentSystemSavePreset({ ...preset, confirmed: true, actor: actorName, reason: 'Saved custom T&C preset' });
      await refresh();
      notify(`Preset "${preset.name}" saved to T&C library.`, 'success');
      return;
    }
    const created: TermsPreset = {
      id: `preset-${Date.now()}`,
      name: preset.name,
      category: preset.category,
      description: preset.description,
      sections: preset.sections,
      ...(preset.summaryRows ? { summaryRows: preset.summaryRows } : {}),
      isBuiltIn: false,
    };
    mutateLocal((prev) => ({
      ...prev,
      presets: [created, ...prev.presets],
      audit: [
        {
          id: `aud-${Date.now()}`,
          timestampIst: nowIstAuditStamp(),
          actor: actorName,
          action: 'tc_preset_saved',
          targetId: created.id,
          targetNumber: created.name,
          field: 'Terms & Conditions Preset',
          after: `${created.sections.length} section(s)`,
        },
        ...prev.audit,
      ],
    }));
    notify(`Preset "${preset.name}" saved to T&C library.`, 'success');
  };

  const updateSeries = async (id: string, patch: Partial<DocumentNumberSeries>, reason: string): Promise<void> => {
    if (isServerBacked) {
      const res = await api.documentSystemUpdateSeries(id, { ...patch, confirmed: true, actor: actorName, reason });
      await refresh();
      if (res.warnings.length > 0) notify(res.warnings[0] ?? 'Series updated with warning.', 'warning');
      else notify(`Series updated — next preview ${formatSeriesNumber(res.series)}.`, 'success');
      return;
    }
    mutateLocal((prev) => {
      const existing = prev.series.find((s) => s.id === id);
      const nextSeries = prev.series.map((s) => {
        if (s.id === id) {
          return {
            ...s,
            ...patch,
            zohoSyncStatus: s.zohoApiWritable ? ('pending_approval' as const) : ('manual_zoho_required' as const),
            updatedAt: new Date().toISOString(),
          };
        }
        if (patch.isDefault && existing && s.documentType === (patch.documentType ?? existing.documentType)) {
          return { ...s, isDefault: false };
        }
        return s;
      });
      const updatedItem = nextSeries.find((s) => s.id === id)!;
      return {
        ...prev,
        series: nextSeries,
        audit: [
          {
            id: `aud-${Date.now()}`,
            timestampIst: nowIstAuditStamp(),
            actor: actorName,
            action: 'series_updated',
            targetId: id,
            targetNumber: formatSeriesNumber(updatedItem),
            field: `Series "${updatedItem.seriesName}"`,
            ...(existing ? { before: formatSeriesNumber(existing) } : {}),
            after: formatSeriesNumber(updatedItem),
            reason,
          },
          ...prev.audit,
        ],
      };
    });
    notify('Numbering series updated.', 'success');
  };

  const createSeries = async (series: Partial<DocumentNumberSeries>, reason: string): Promise<void> => {
    if (isServerBacked) {
      await api.documentSystemCreateSeries({ ...series, confirmed: true, actor: actorName, reason });
      await refresh();
      notify(`Created custom series "${series.seriesName}".`, 'success');
      return;
    }
    const created: DocumentNumberSeries = {
      id: `series-${Date.now()}`,
      seriesName: series.seriesName || 'Custom Series',
      documentType: series.documentType || 'Quotation',
      prefix: series.prefix ?? '',
      separator: series.separator === '-' ? '-' : '',
      yearCode: series.yearCode ?? '',
      padding: series.padding ?? 4,
      nextNumber: series.nextNumber ?? 1,
      highestUsedNumber: series.highestUsedNumber ?? 0,
      isDefault: Boolean(series.isDefault),
      ...(series.branchOrProject ? { branchOrProject: series.branchOrProject } : {}),
      zohoSyncStatus: 'pending_approval',
      zohoBooksEntity: 'custom',
      zohoApiWritable: false,
      zohoSettingsScreen: 'Zoho Books → Settings → Preferences → Transaction Number Series',
      updatedAt: new Date().toISOString(),
    };
    mutateLocal((prev) => ({
      ...prev,
      series: [
        created,
        ...prev.series.map((s) =>
          created.isDefault && s.documentType === created.documentType ? { ...s, isDefault: false } : s,
        ),
      ],
      audit: [
        {
          id: `aud-${Date.now()}`,
          timestampIst: nowIstAuditStamp(),
          actor: actorName,
          action: 'series_created',
          targetId: created.id,
          targetNumber: formatSeriesNumber(created),
          field: 'Number Series',
          after: `${created.seriesName} (${formatSeriesNumber(created)})`,
          reason,
        },
        ...prev.audit,
      ],
    }));
    notify(`Created custom series "${created.seriesName}".`, 'success');
  };

  const updateCompany = async (patch: Partial<KarmCompanySettings>, reason: string): Promise<void> => {
    if (isServerBacked) {
      await api.documentSystemUpdateCompany({ ...patch, confirmed: true, actor: actorName, reason });
      await refresh();
      notify('Company & bank settings updated.', 'success');
      return;
    }
    mutateLocal((prev) => ({
      ...prev,
      company: {
        ...prev.company,
        ...patch,
        tagline: prev.company.tagline,
        logoLightBgUrl: prev.company.logoLightBgUrl,
        logoDarkBgUrl: prev.company.logoDarkBgUrl,
        watermarkLightBgUrl: prev.company.watermarkLightBgUrl,
        watermarkDarkBgUrl: prev.company.watermarkDarkBgUrl,
        watermarkOpacity: 0.07,
      },
      audit: [
        {
          id: `aud-${Date.now()}`,
          timestampIst: nowIstAuditStamp(),
          actor: actorName,
          action: 'company_settings_updated',
          targetId: 'default',
          targetNumber: patch.gstin || prev.company.gstin,
          field: 'Company & Bank Settings',
          after: `${patch.gstin || prev.company.gstin} · ${patch.bankAccountNumber || prev.company.bankAccountNumber}`,
          reason,
        },
        ...prev.audit,
      ],
    }));
    notify('Company & bank settings updated.', 'success');
  };

  const resetTemplate = async (reason: string): Promise<void> => {
    if (isServerBacked) {
      await api.documentSystemResetTemplate({ confirmed: true, actor: actorName, reason });
      await refresh();
      notify('Template reset to KARM Consolidated Default v1.0.', 'success');
      return;
    }
    const seed = buildSeedDocumentSystemState();
    mutateLocal((prev) => ({
      ...prev,
      template: { ...DEFAULT_DOCUMENT_TEMPLATE_V1, updatedAt: new Date().toISOString() },
      presets: seed.presets,
      audit: [
        {
          id: `aud-${Date.now()}`,
          timestampIst: nowIstAuditStamp(),
          actor: actorName,
          action: 'template_reset_default',
          targetId: 'karm-default-v1',
          targetNumber: 'v1.0',
          field: 'Default Template',
          after: 'Reset to KARM-Consolidated-Set.pdf v1.0',
          reason,
        },
        ...prev.audit,
      ],
    }));
    notify('Template reset to KARM Consolidated Default v1.0.', 'success');
  };

  const zohoSyncPreview = async () => {
    if (isServerBacked) {
      const res = await api.documentSystemZohoSync({ action: 'preview' });
      return { mode: res.mode, diffs: res.diffs ?? [] };
    }
    return {
      mode: 'demo',
      diffs: state.series.map((s) => ({
        seriesId: s.id,
        seriesName: s.seriesName,
        documentType: s.documentType,
        appNextPreview: formatSeriesNumber(s),
        zohoObservedLast: s.highestUsedNumber > 0 ? formatSeriesNumber(s, s.highestUsedNumber) : null,
        zohoApiWritable: s.zohoApiWritable,
        zohoSettingsScreen: s.zohoSettingsScreen,
        status: s.zohoSyncStatus,
        note: s.zohoApiWritable
          ? 'Ready to sync transaction number series with Zoho Books on approval.'
          : `Update manually in ${s.zohoSettingsScreen} when live Zoho Books is active.`,
      })),
    };
  };

  const zohoSyncApply = async (reason: string): Promise<void> => {
    if (isServerBacked) {
      await api.documentSystemZohoSync({ action: 'apply', confirmed: true, actor: actorName, reason });
      await refresh();
      notify('Zoho Books numbering alignment applied.', 'success');
      return;
    }
    mutateLocal((prev) => ({
      ...prev,
      series: prev.series.map((s) => ({
        ...s,
        zohoSyncStatus: s.zohoApiWritable ? 'synced' : 'manual_zoho_required',
        updatedAt: new Date().toISOString(),
      })),
      audit: [
        {
          id: `aud-${Date.now()}`,
          timestampIst: nowIstAuditStamp(),
          actor: actorName,
          action: 'zoho_numbering_sync',
          targetId: 'zoho-books-sync',
          targetNumber: `${prev.series.length} series`,
          field: 'Zoho Books Numbering Sync',
          after: 'Aligned local series with Zoho Books preference rules',
          reason,
        },
        ...prev.audit,
      ],
    }));
    notify('Zoho Books numbering alignment applied.', 'success');
  };

  return {
    state,
    loading,
    refresh,
    createDocument,
    saveDraft,
    issueDocument,
    createRevision,
    cancelDocument,
    savePreset,
    updateSeries,
    createSeries,
    updateCompany,
    resetTemplate,
    zohoSyncPreview,
    zohoSyncApply,
  };
}
