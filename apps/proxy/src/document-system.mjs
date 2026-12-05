import { randomUUID } from 'node:crypto';
import {
  DEFAULT_DOCUMENT_TEMPLATE_V1,
  DEFAULT_NUMBER_SERIES,
  KARM_COMPANY_PROFILE,
  calculateDocumentTotals,
  evaluateDocumentSignals,
  formatIstDate,
  formatSeriesNumber,
  validateDocumentNumber,
  validateSeriesNextNumber,
} from '@karm/shared';

function nowIstTimestamp() {
  const now = new Date();
  const datePart = formatIstDate(now);
  const timePart = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(now);
  return `${datePart} ${timePart} IST`;
}

function nextRevisionSuffix(existingSuffix = '') {
  const trimmed = String(existingSuffix || '').trim().toUpperCase();
  if (!trimmed) return 'B';
  const code = trimmed.charCodeAt(trimmed.length - 1);
  if (code >= 65 && code < 90) {
    return trimmed.slice(0, -1) + String.fromCharCode(code + 1);
  }
  return `${trimmed}2`;
}

function parseTrailingNumber(docNumber) {
  const m = String(docNumber || '').match(/(\d+)[A-Z]*$/);
  return m?.[1] ? parseInt(m[1], 10) : 0;
}

export function registerDocumentSystemRoutes(app, { config, store, failure, readBody }) {
  async function recordDocAudit(entry) {
    const item = {
      id: `daud-${randomUUID().slice(0, 8)}`,
      timestampIst: nowIstTimestamp(),
      actor: entry.actor || 'Pratham Chouhan',
      action: entry.action,
      targetId: entry.targetId,
      targetNumber: entry.targetNumber || '',
      field: entry.field || 'document',
      before: entry.before,
      after: entry.after,
      reason: entry.reason,
    };
    await store.create('doc_audit', item);
    await store.recordAudit({
      action: `doc_system_${entry.action}`,
      resource: 'doc_records',
      resource_id: entry.targetId,
      result: 'success',
    });
    return item;
  }

  app.get('/api/v1/document-system/state', async (c) => {
    const [tplRes, serRes, preRes, compRes, docsRes, audRes] = await Promise.all([
      store.list('doc_templates', { per_page: 50 }),
      store.list('doc_series', { per_page: 200 }),
      store.list('doc_presets', { per_page: 200 }),
      store.list('doc_company', { per_page: 10 }),
      store.list('doc_records', { per_page: 200 }),
      store.list('doc_audit', { per_page: 200 }),
    ]);

    return c.json({
      ok: true,
      data: {
        template: (tplRes.doc_templates ?? [])[0] ?? DEFAULT_DOCUMENT_TEMPLATE_V1,
        company: (compRes.doc_company ?? [])[0] ?? KARM_COMPANY_PROFILE,
        series: serRes.doc_series ?? DEFAULT_NUMBER_SERIES,
        presets: preRes.doc_presets ?? [],
        documents: docsRes.doc_records ?? [],
        audit: audRes.doc_audit ?? [],
      },
    });
  });

  app.put('/api/v1/document-system/company', async (c) => {
    const body = await readBody(c);
    if (!body.ok) return failure(c, body.status, body.code, body.message);
    const v = body.value;
    if (v.confirmed !== true) {
      return failure(c, 428, 'CONFIRMATION_REQUIRED', 'Explicit user approval (confirmed: true) is required to update company/bank details.');
    }
    const existing = await store.get('doc_company', 'default');
    const patch = {
      ...(existing ?? KARM_COMPANY_PROFILE),
      legalName: String(v.legalName ?? existing?.legalName ?? KARM_COMPANY_PROFILE.legalName).trim(),
      registeredAddress: String(v.registeredAddress ?? existing?.registeredAddress ?? KARM_COMPANY_PROFILE.registeredAddress).trim(),
      footerAddress: String(v.footerAddress ?? existing?.footerAddress ?? KARM_COMPANY_PROFILE.footerAddress).trim(),
      gstin: String(v.gstin ?? existing?.gstin ?? KARM_COMPANY_PROFILE.gstin).trim().toUpperCase(),
      pan: String(v.pan ?? existing?.pan ?? KARM_COMPANY_PROFILE.pan).trim().toUpperCase(),
      email: String(v.email ?? existing?.email ?? KARM_COMPANY_PROFILE.email).trim(),
      phone: String(v.phone ?? existing?.phone ?? KARM_COMPANY_PROFILE.phone).trim(),
      signatoryName: String(v.signatoryName ?? existing?.signatoryName ?? KARM_COMPANY_PROFILE.signatoryName).trim(),
      signatoryRole: String(v.signatoryRole ?? existing?.signatoryRole ?? KARM_COMPANY_PROFILE.signatoryRole).trim(),
      bankAccountName: String(v.bankAccountName ?? existing?.bankAccountName ?? KARM_COMPANY_PROFILE.bankAccountName).trim(),
      bankAccountNumber: String(v.bankAccountNumber ?? existing?.bankAccountNumber ?? KARM_COMPANY_PROFILE.bankAccountNumber).trim(),
      bankIfsc: String(v.bankIfsc ?? existing?.bankIfsc ?? KARM_COMPANY_PROFILE.bankIfsc).trim().toUpperCase(),
      bankNameBranch: String(v.bankNameBranch ?? existing?.bankNameBranch ?? KARM_COMPANY_PROFILE.bankNameBranch).trim(),
      bankBranchAddress: String(v.bankBranchAddress ?? existing?.bankBranchAddress ?? KARM_COMPANY_PROFILE.bankBranchAddress).trim(),
      bankAccountType: String(v.bankAccountType ?? existing?.bankAccountType ?? KARM_COMPANY_PROFILE.bankAccountType).trim(),
      upiPhonePe: String(v.upiPhonePe ?? existing?.upiPhonePe ?? KARM_COMPANY_PROFILE.upiPhonePe).trim(),
      // Locked brand properties cannot be overridden
      tagline: KARM_COMPANY_PROFILE.tagline,
      logoLightBgUrl: KARM_COMPANY_PROFILE.logoLightBgUrl,
      logoDarkBgUrl: KARM_COMPANY_PROFILE.logoDarkBgUrl,
      watermarkLightBgUrl: KARM_COMPANY_PROFILE.watermarkLightBgUrl,
      watermarkDarkBgUrl: KARM_COMPANY_PROFILE.watermarkDarkBgUrl,
      watermarkOpacity: 0.07,
    };
    const saved = existing
      ? await store.update('doc_company', 'default', patch)
      : await store.create('doc_company', { ...patch, id: 'default' });
    await recordDocAudit({
      actor: v.actor,
      action: 'company_settings_updated',
      targetId: 'default',
      targetNumber: saved.gstin,
      field: 'Company & Bank Settings',
      after: `${saved.legalName} · ${saved.bankNameBranch}`,
      reason: v.reason || 'Single settings record updated',
    });
    return c.json({ ok: true, data: saved });
  });

  app.post('/api/v1/document-system/template/reset', async (c) => {
    const body = await readBody(c);
    if (!body.ok) return failure(c, body.status, body.code, body.message);
    if (body.value?.confirmed !== true) {
      return failure(c, 428, 'CONFIRMATION_REQUIRED', 'Explicit user approval (confirmed: true) is required to reset the template to v1.0 default.');
    }
    const resetDoc = { ...DEFAULT_DOCUMENT_TEMPLATE_V1, updatedAt: new Date().toISOString() };
    const existing = await store.get('doc_templates', DEFAULT_DOCUMENT_TEMPLATE_V1.id);
    const saved = existing
      ? await store.update('doc_templates', DEFAULT_DOCUMENT_TEMPLATE_V1.id, resetDoc)
      : await store.create('doc_templates', resetDoc);
    await recordDocAudit({
      actor: body.value.actor,
      action: 'template_reset_default',
      targetId: saved.id,
      targetNumber: saved.version,
      field: 'Default Template',
      after: 'Reset to KARM-Consolidated-Set.pdf v1.0',
      reason: body.value.reason || 'Reset to default template',
    });
    return c.json({ ok: true, data: saved });
  });

  app.post('/api/v1/document-system/presets', async (c) => {
    const body = await readBody(c);
    if (!body.ok) return failure(c, body.status, body.code, body.message);
    const v = body.value;
    if (v.confirmed !== true) {
      return failure(c, 428, 'CONFIRMATION_REQUIRED', 'Explicit user approval (confirmed: true) is required to save a Terms & Conditions preset.');
    }
    if (!v.name || !Array.isArray(v.sections)) {
      return failure(c, 422, 'INVALID_PRESET', 'Preset name and sections array are required.');
    }
    const preset = {
      id: v.id || `preset-${randomUUID().slice(0, 8)}`,
      name: String(v.name).trim(),
      category: ['paver', 'doors', 'grid_ceiling', 'general'].includes(v.category) ? v.category : 'general',
      description: String(v.description || 'Custom reusable T&C preset').trim(),
      summaryRows: Array.isArray(v.summaryRows) ? v.summaryRows : undefined,
      annexureIntro: v.annexureIntro ? String(v.annexureIntro) : undefined,
      sections: v.sections,
      closingNote: v.closingNote ? String(v.closingNote) : undefined,
      isBuiltIn: false,
    };
    const existing = v.id ? await store.get('doc_presets', v.id) : null;
    const saved = existing ? await store.update('doc_presets', v.id, preset) : await store.create('doc_presets', preset);
    await recordDocAudit({
      actor: v.actor,
      action: 'tc_preset_saved',
      targetId: saved.id,
      targetNumber: saved.name,
      field: 'Terms & Conditions Preset',
      after: `${saved.sections.length} section(s)`,
      reason: v.reason || 'Saved reusable T&C preset',
    });
    return c.json({ ok: true, data: saved }, existing ? 200 : 201);
  });

  app.post('/api/v1/document-system/numbering', async (c) => {
    const body = await readBody(c);
    if (!body.ok) return failure(c, body.status, body.code, body.message);
    const v = body.value;
    if (v.confirmed !== true) {
      return failure(c, 428, 'CONFIRMATION_REQUIRED', 'Explicit user approval (confirmed: true) is required to create a number series.');
    }
    if (!v.seriesName || !v.documentType) {
      return failure(c, 422, 'INVALID_SERIES', 'seriesName and documentType are required.');
    }
    const allSeries = (await store.list('doc_series', { per_page: 200 })).doc_series ?? [];
    const newSeries = {
      id: `series-${randomUUID().slice(0, 8)}`,
      seriesName: String(v.seriesName).trim(),
      documentType: v.documentType,
      prefix: String(v.prefix ?? '').trim(),
      separator: v.separator === '-' ? '-' : '',
      yearCode: String(v.yearCode ?? '').trim(),
      padding: Math.max(1, Math.min(8, Number(v.padding) || 4)),
      nextNumber: Math.max(1, Number(v.nextNumber) || 1),
      highestUsedNumber: Math.max(0, Number(v.highestUsedNumber) || 0),
      isDefault: Boolean(v.isDefault),
      branchOrProject: v.branchOrProject ? String(v.branchOrProject).trim() : undefined,
      zohoSyncStatus: 'pending_approval',
      zohoBooksEntity: v.zohoBooksEntity || 'custom',
      zohoApiWritable: Boolean(v.zohoApiWritable),
      zohoSettingsScreen: v.zohoSettingsScreen || 'Zoho Books → Settings → Preferences → Transaction Number Series',
      updatedAt: new Date().toISOString(),
    };
    if (newSeries.isDefault) {
      for (const s of allSeries) {
        if (s.documentType === newSeries.documentType && s.isDefault) {
          await store.update('doc_series', s.id, { isDefault: false });
        }
      }
    }
    const saved = await store.create('doc_series', newSeries);
    const warnings = validateSeriesNextNumber(saved);
    await recordDocAudit({
      actor: v.actor,
      action: 'series_created',
      targetId: saved.id,
      targetNumber: formatSeriesNumber(saved),
      field: 'Number Series',
      after: `${saved.seriesName} (${formatSeriesNumber(saved)})`,
      reason: v.reason || 'Created custom number series',
    });
    return c.json({ ok: true, data: { series: saved, warnings } }, 201);
  });

  app.put('/api/v1/document-system/numbering/:id', async (c) => {
    const id = c.req.param('id');
    const body = await readBody(c);
    if (!body.ok) return failure(c, body.status, body.code, body.message);
    const v = body.value;
    if (v.confirmed !== true) {
      return failure(c, 428, 'CONFIRMATION_REQUIRED', 'Explicit user approval (confirmed: true) is required to modify numbering configuration.');
    }
    const existing = await store.get('doc_series', id);
    if (!existing) return failure(c, 404, 'NOT_FOUND', 'Number series not found');

    const beforePreview = formatSeriesNumber(existing);
    const updatedSeries = {
      ...existing,
      seriesName: v.seriesName !== undefined ? String(v.seriesName).trim() : existing.seriesName,
      prefix: v.prefix !== undefined ? String(v.prefix).trim() : existing.prefix,
      separator: v.separator !== undefined ? (v.separator === '-' ? '-' : '') : existing.separator,
      yearCode: v.yearCode !== undefined ? String(v.yearCode).trim() : existing.yearCode,
      padding: v.padding !== undefined ? Math.max(1, Math.min(8, Number(v.padding) || 4)) : existing.padding,
      nextNumber: v.nextNumber !== undefined ? Math.max(1, Number(v.nextNumber) || 1) : existing.nextNumber,
      isDefault: v.isDefault !== undefined ? Boolean(v.isDefault) : existing.isDefault,
      branchOrProject: v.branchOrProject !== undefined ? String(v.branchOrProject).trim() : existing.branchOrProject,
      zohoSyncStatus: existing.zohoApiWritable ? 'pending_approval' : 'manual_zoho_required',
      updatedAt: new Date().toISOString(),
    };

    if (updatedSeries.isDefault) {
      const allSeries = (await store.list('doc_series', { per_page: 200 })).doc_series ?? [];
      for (const s of allSeries) {
        if (s.id !== id && s.documentType === updatedSeries.documentType && s.isDefault) {
          await store.update('doc_series', s.id, { isDefault: false });
        }
      }
    }

    const saved = await store.update('doc_series', id, updatedSeries);
    const warnings = validateSeriesNextNumber(saved);
    await recordDocAudit({
      actor: v.actor,
      action: 'series_updated',
      targetId: id,
      targetNumber: formatSeriesNumber(saved),
      field: `Series "${saved.seriesName}"`,
      before: `${existing.seriesName} · next ${beforePreview}`,
      after: `${saved.seriesName} · next ${formatSeriesNumber(saved)}`,
      reason: v.reason || 'User updated numbering series',
    });
    return c.json({ ok: true, data: { series: saved, warnings } });
  });

  app.post('/api/v1/document-system/numbering/zoho-sync', async (c) => {
    const body = await readBody(c);
    if (!body.ok) return failure(c, body.status, body.code, body.message);
    const v = body.value || {};
    const action = v.action === 'apply' ? 'apply' : 'preview';

    const seriesList = (await store.list('doc_series', { per_page: 200 })).doc_series ?? [];
    const invoicesRes = config.zoho
      ? await config.zoho.request('GET', 'invoices', { query: { per_page: 50 } }).catch(() => ({ invoices: [] }))
      : await store.list('invoices', { per_page: 200 });
    const zohoInvoices = invoicesRes.invoices ?? [];

    const diffs = seriesList.map((s) => {
      const appPreview = formatSeriesNumber(s);
      let zohoObservedLast = null;
      if (s.zohoBooksEntity === 'invoices' && zohoInvoices.length > 0) {
        const matching = zohoInvoices
          .map((inv) => String(inv.invoice_number || ''))
          .filter((num) => num.startsWith(s.prefix));
        if (matching.length > 0) zohoObservedLast = matching[0];
      }
      return {
        seriesId: s.id,
        seriesName: s.seriesName,
        documentType: s.documentType,
        appNextPreview: appPreview,
        zohoObservedLast,
        zohoApiWritable: s.zohoApiWritable,
        zohoSettingsScreen: s.zohoSettingsScreen,
        status: s.zohoSyncStatus,
        note: s.zohoApiWritable
          ? 'Can write transaction number preference via Zoho Books API upon approval, or keep aligned with Zoho Books.'
          : `Zoho Books API does not expose write access for ${s.documentType} auto-number series. Update manually in ${s.zohoSettingsScreen} so Zoho Books and ṚTA by KARM stay aligned.`,
      };
    });

    if (action === 'preview') {
      return c.json({
        ok: true,
        data: {
          mode: config.zoho ? 'live' : 'practice',
          diffs,
          requiresApproval: true,
        },
      });
    }

    if (v.confirmed !== true) {
      return failure(c, 428, 'CONFIRMATION_REQUIRED', 'Explicit user approval (confirmed: true) is required before writing numbering changes to Zoho Books.');
    }

    const updatedResults = [];
    for (const d of diffs) {
      const targetSeries = seriesList.find((s) => s.id === d.seriesId);
      if (!targetSeries) continue;
      let nextSyncStatus = targetSeries.zohoApiWritable ? 'synced' : 'manual_zoho_required';
      if (config.zoho && targetSeries.zohoApiWritable && targetSeries.zohoBooksEntity === 'invoices') {
        try {
          await config.zoho.request('PUT', 'settings/preferences', {
            body: {
              is_auto_number_generation_enabled: true,
            },
          });
          nextSyncStatus = 'synced';
        } catch {
          nextSyncStatus = 'manual_zoho_required';
        }
      }
      const saved = await store.update('doc_series', targetSeries.id, {
        zohoSyncStatus: nextSyncStatus,
        updatedAt: new Date().toISOString(),
      });
      updatedResults.push({ ...d, status: nextSyncStatus, series: saved });
    }

    await recordDocAudit({
      actor: v.actor,
      action: 'zoho_numbering_sync',
      targetId: 'zoho-books-sync',
      targetNumber: `${updatedResults.length} series`,
      field: 'Zoho Books Numbering Sync',
      after: config.zoho ? 'Synced / flagged manual screens' : 'Practice sync aligned',
      reason: v.reason || 'Approved Zoho Books numbering alignment',
    });

    return c.json({ ok: true, data: { mode: config.zoho ? 'live' : 'practice', results: updatedResults } });
  });

  app.post('/api/v1/document-system/documents', async (c) => {
    const body = await readBody(c);
    if (!body.ok) return failure(c, body.status, body.code, body.message);
    const v = body.value;
    if (v.confirmed !== true) {
      return failure(c, 428, 'CONFIRMATION_REQUIRED', 'Explicit user approval (confirmed: true) is required to create a document.');
    }
    const allDocs = (await store.list('doc_records', { per_page: 200 })).doc_records ?? [];
    const seriesList = (await store.list('doc_series', { per_page: 200 })).doc_series ?? [];
    const selectedSeries =
      seriesList.find((s) => s.id === v.seriesId) ??
      seriesList.find((s) => s.documentType === v.documentType && s.isDefault) ??
      seriesList[0];

    const numberingMode = v.numberingMode === 'manual' ? 'manual' : 'auto';
    const revisionSuffix = v.revisionSuffix ? String(v.revisionSuffix).trim() : undefined;
    const documentNumber =
      numberingMode === 'manual' && v.documentNumber
        ? String(v.documentNumber).trim()
        : (v.documentNumber && String(v.documentNumber).trim()) ||
          (selectedSeries ? formatSeriesNumber(selectedSeries, undefined, revisionSuffix) : `DOC-${Date.now()}`);

    const lines = Array.isArray(v.lines) ? v.lines : [];
    const computed = calculateDocumentTotals(lines, v.taxMode || 'cgst_sgst');

    const newDoc = {
      ...v,
      id: `doc-${randomUUID().slice(0, 8)}`,
      templateId: 'karm-default-v1',
      templateVersion: 'v1.0',
      seriesId: selectedSeries?.id ?? v.seriesId ?? 'series-quotation-default',
      numberingMode,
      documentNumber,
      revisionSuffix,
      status: v.status || 'draft',
      lockedAfterIssue: false,
      lines: computed.lines.map(({ id, description, subDescription, brandNote, hsn, size, quantity, unit, rate, gstPercent }) => ({
        id,
        description,
        subDescription,
        brandNote,
        hsn,
        size,
        quantity,
        unit,
        rate,
        gstPercent,
      })),
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    delete newDoc.confirmed;
    delete newDoc.actor;
    delete newDoc.reason;

    const evaluation = evaluateDocumentSignals(newDoc, allDocs);
    const saved = await store.create('doc_records', newDoc);

    await recordDocAudit({
      actor: v.actor,
      action: 'document_created',
      targetId: saved.id,
      targetNumber: saved.documentNumber,
      field: `${saved.documentType} Draft`,
      after: `${saved.documentNumber} (${saved.billTo?.name || 'Draft'})`,
      reason: v.reason || 'Created document on default template v1.0',
    });

    return c.json({ ok: true, data: { document: saved, evaluation, totals: computed } }, 201);
  });

  app.put('/api/v1/document-system/documents/:id', async (c) => {
    const id = c.req.param('id');
    const body = await readBody(c);
    if (!body.ok) return failure(c, body.status, body.code, body.message);
    const v = body.value;
    if (v.confirmed !== true) {
      return failure(c, 428, 'CONFIRMATION_REQUIRED', 'Explicit user approval (confirmed: true) is required to save document changes.');
    }

    const existing = await store.get('doc_records', id);
    if (!existing) return failure(c, 404, 'NOT_FOUND', 'Document not found');
    const allDocs = (await store.list('doc_records', { per_page: 200 })).doc_records ?? [];

    // Issued documents are locked: editing creates a new revision unless explicitly marked as number audit edit
    if (existing.lockedAfterIssue && v.createRevision !== false) {
      const nextRev = nextRevisionSuffix(existing.revisionSuffix);
      const baseNum = existing.revisionSuffix
        ? existing.documentNumber.slice(0, -existing.revisionSuffix.length)
        : existing.documentNumber;
      const revNumber = `${baseNum}${nextRev}`;
      const revDoc = {
        ...existing,
        ...v,
        id: `doc-${randomUUID().slice(0, 8)}`,
        documentNumber: revNumber,
        revisionSuffix: nextRev,
        titleQualifier: '(REVISED)',
        status: 'draft',
        lockedAfterIssue: false,
        templateVersion: existing.templateVersion || 'v1.0',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      delete revDoc.confirmed;
      delete revDoc.actor;
      delete revDoc.reason;
      delete revDoc.createRevision;

      const createdRev = await store.create('doc_records', revDoc);
      await recordDocAudit({
        actor: v.actor,
        action: 'revision_created_from_issued',
        targetId: createdRev.id,
        targetNumber: createdRev.documentNumber,
        field: 'Document Revision',
        before: existing.documentNumber,
        after: createdRev.documentNumber,
        reason: v.reason || `New revision created from locked ${existing.documentNumber}`,
      });
      return c.json({ ok: true, data: { document: createdRev, revisionCreated: true } }, 201);
    }

    const numberChanged = v.documentNumber && v.documentNumber !== existing.documentNumber;
    if (numberChanged && existing.lockedAfterIssue && !String(v.reason || '').trim()) {
      return failure(c, 422, 'REASON_REQUIRED', 'Editing an issued document number requires an explicit audit reason.');
    }

    const merged = {
      ...existing,
      ...v,
      id: existing.id,
      templateVersion: existing.templateVersion || 'v1.0',
      updatedAt: new Date().toISOString(),
    };
    delete merged.confirmed;
    delete merged.actor;
    delete merged.reason;
    delete merged.createRevision;

    const saved = await store.update('doc_records', id, merged);
    const evaluation = evaluateDocumentSignals(saved, allDocs);

    await recordDocAudit({
      actor: v.actor,
      action: numberChanged ? 'document_number_edited' : 'document_updated',
      targetId: saved.id,
      targetNumber: saved.documentNumber,
      field: numberChanged ? 'Document Number' : 'Document Content / Clauses',
      before: numberChanged ? existing.documentNumber : existing.updatedAt,
      after: numberChanged ? saved.documentNumber : `${saved.termsSections?.length ?? 0} T&C sections`,
      reason: v.reason || 'Updated document',
    });

    return c.json({ ok: true, data: { document: saved, evaluation } });
  });

  app.post('/api/v1/document-system/documents/:id/issue', async (c) => {
    const id = c.req.param('id');
    const body = await readBody(c);
    if (!body.ok) return failure(c, body.status, body.code, body.message);
    const v = body.value || {};
    if (v.confirmed !== true) {
      return failure(c, 428, 'CONFIRMATION_REQUIRED', 'Explicit user approval (confirmed: true) is required to issue a document.');
    }

    const existing = await store.get('doc_records', id);
    if (!existing) return failure(c, 404, 'NOT_FOUND', 'Document not found');

    const allDocs = (await store.list('doc_records', { per_page: 200 })).doc_records ?? [];
    const numCheck = validateDocumentNumber(existing.documentNumber, existing.seriesId, existing.id, allDocs);
    if (numCheck.blockingErrors.length > 0) {
      return failure(c, 409, 'DUPLICATE_DOCUMENT_NUMBER', numCheck.blockingErrors.join(' '));
    }

    const nextStatus = v.status || 'issued';
    const saved = await store.update('doc_records', id, {
      status: nextStatus,
      statusBadgeLabel: v.statusBadgeLabel || (existing.documentType === 'Quotation' ? 'STATUS: QUOTATION ISSUED' : `STATUS: ${String(nextStatus).toUpperCase()}`),
      lockedAfterIssue: true,
      updatedAt: new Date().toISOString(),
    });

    // Advance series nextNumber if this number is >= highestUsedNumber
    const series = await store.get('doc_series', existing.seriesId);
    if (series && existing.numberingMode !== 'manual') {
      const usedSeq = parseTrailingNumber(existing.documentNumber);
      if (usedSeq > 0) {
        const nextHighest = Math.max(series.highestUsedNumber || 0, usedSeq);
        const nextNum = Math.max(series.nextNumber || 1, nextHighest + 1);
        await store.update('doc_series', series.id, {
          highestUsedNumber: nextHighest,
          nextNumber: nextNum,
          updatedAt: new Date().toISOString(),
        });
      }
    }

    await recordDocAudit({
      actor: v.actor,
      action: 'document_issued',
      targetId: saved.id,
      targetNumber: saved.documentNumber,
      field: 'Document Status',
      before: existing.status,
      after: `${saved.status} (Locked)`,
      reason: v.reason || 'Approved and issued document',
    });

    return c.json({ ok: true, data: saved });
  });

  app.post('/api/v1/document-system/documents/:id/cancel', async (c) => {
    const id = c.req.param('id');
    const body = await readBody(c);
    if (!body.ok) return failure(c, body.status, body.code, body.message);
    const v = body.value || {};
    if (v.confirmed !== true) {
      return failure(c, 428, 'CONFIRMATION_REQUIRED', 'Explicit user approval (confirmed: true) is required to cancel a document.');
    }

    const existing = await store.get('doc_records', id);
    if (!existing) return failure(c, 404, 'NOT_FOUND', 'Document not found');

    const saved = await store.update('doc_records', id, {
      status: 'cancelled',
      statusBadgeLabel: 'CANCELLED',
      lockedAfterIssue: true,
      updatedAt: new Date().toISOString(),
    });

    await recordDocAudit({
      actor: v.actor,
      action: 'document_cancelled',
      targetId: saved.id,
      targetNumber: saved.documentNumber,
      field: 'Document Status',
      before: existing.status,
      after: 'cancelled (number preserved in grey)',
      reason: v.reason || 'Document cancelled without reusing number',
    });

    return c.json({ ok: true, data: saved });
  });
}
