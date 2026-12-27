import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  ArrowUp,
  BrainCircuit,
  Camera,
  Database,
  Eraser,
  ExternalLink,
  FilePlus2,
  HardHat,
  Layers,
  Quote,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Truck,
  UserRound,
  X,
} from 'lucide-react';
import { useAuth } from '../auth';
import { api } from '../api';
import { useRouter } from '../router';
import { useWorkspace } from '../workspace';
import {
  Avatar,
  Button,
  Chip,
  Modal,
  PageHeader,
  Panel,
  ScoreDial,
  SectionHead,
  toneVar,
} from '../ui';
import { useNetworkStatus } from '../../hooks/useNetworkStatus';
import { triggerHaptic } from '../../lib/haptics';
import { cx, timeStamp } from '../format';
import type { FluxMessage } from '../types';
import { SourcingSearchPanel, type SearchFormInput } from '../components/sourcing/SourcingSearchPanel';
import { EnquiriesWorkbench } from '../components/sourcing/EnquiriesWorkbench';
import { DatabaseMemoryPanel } from '../components/sourcing/DatabaseMemoryPanel';
import { SuppliersDocsDashboardPanel } from '../components/sourcing/SuppliersDocsDashboardPanel';
import { FluxCommandCenter, type CommandCenterSection } from '../components/command-center/FluxCommandCenter';
import { AiResearchLabPanel } from '../components/ai-suite/AiResearchLabPanel';
import { FreeAssistantPanel } from '../components/flux/FreeAssistantPanel';
import { MapsAndGroundingPanel } from '../components/ai-suite/MapsAndGroundingPanel';
import { AdvisoryBoardPanel } from '../components/flux/AdvisoryBoardPanel';
import { FluxOpsToolsPanel } from '../components/flux/FluxOpsToolsPanel';
import { BriefingAuditPanel } from '../components/flux/BriefingAuditPanel';
import { DailyBusinessCopilotPanel } from '../components/flux/DailyBusinessCopilotPanel';
import { FluxAgenticPanel } from '../components/flux/FluxAgenticPanel';
import { FluxMiniRail, buildFluxRailGroups } from '../components/flux/FluxMiniRail';
import { KarmParticleLoader } from '../../motion/KarmParticleLoader';
import {
  calculateLandedCost,
  compressImageFile,
  formatInr,
  generateClientEnquiryMessage,
  loadLocalSourcingState,
  recomputeOverviewMetrics,
  round2,
  runLocalDemoSourcingSearch,
  sanitizeExternalUrl,
  saveLocalSourcingState,
  scoreSupplierClient,
  type DocumentCategory,
  type EnquiryStatus,
  type RepeatOrderMemory,
  type SourcingEnquiry,
  type SourcingOverview,
  type SourcingSearchResult,
  type SourcingSupplierListing,
  type SupplierScorecardMetrics,
} from '../../lib/sourcing-helpers';

const SUGGESTIONS = [
  'What needs my attention before 11am?',
  'Can we release the Dilip Buildcon retention?',
  'New enquiry: 25 MT 16mm Fe500D TMT steel bars delivery Bhopal budget 14.5 lakh',
  'Kirloskar 5HP submersible pump supplier price IndiaMART',
];

const CONFIDENCE_TONE = {
  high: 'cyan',
  medium: 'amber',
  low: 'rose',
} as const;

type SourcingSubTab = 'search' | 'enquiries' | 'database' | 'suppliers' | 'dashboard';
type FluxTab = 'copilot' | 'assistant' | 'agentic' | CommandCenterSection | 'chat' | 'board' | 'ops-tools' | 'briefing-audit' | 'ai-lab' | 'maps-search' | SourcingSubTab;

const COMMAND_CENTER_SECTIONS: CommandCenterSection[] = [
  'overview',
  'bi',
  'plans',
  'sales',
  'research',
  'outreach',
  'meetings',
  'reviews',
];

const SOURCING_SUB_TABS: SourcingSubTab[] = ['search', 'enquiries', 'database', 'suppliers', 'dashboard'];

export const FluxScreen: React.FC = () => {
  const { authMethod } = useAuth();
  const { route, setSub } = useRouter();
  const { snapshot, live, messages, asking, askFlux, clearConversation, source, notify } = useWorkspace();
  const network = useNetworkStatus();
  const [modelBadgeInfo, setModelBadgeInfo] = useState<{
    badge: {
      modelId: string;
      provider: string;
      costLabel: 'Free' | 'Local';
      role: string;
      fallbackUsed: boolean;
      scoreDate: string | null;
      compositeScore: number | null;
    } | null;
    scoreBreakdown: {
      safetyFaithfulness: number;
      accuracy: number;
      jsonToolValidity: number;
      latencyScore: number;
      stabilityScore: number;
      composite: number;
      avgLatencyMs: number;
      evaluatedAt: string;
      syntheticDataUsed: boolean;
    } | null;
  } | null>(null);
  const [scoreSheetOpen, setScoreSheetOpen] = useState(false);

  useEffect(() => {
    let active = true;
    fetch('/v1/autopilot/badge/fast')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { ok?: boolean; badge?: typeof modelBadgeInfo extends infer T ? T extends { badge: infer B } ? B : never : never; scoreBreakdown?: typeof modelBadgeInfo extends infer T ? T extends { scoreBreakdown: infer S } ? S : never : never } | null) => {
        if (active && data?.ok) {
          setModelBadgeInfo({ badge: data.badge ?? null, scoreBreakdown: data.scoreBreakdown ?? null });
        }
      })
      .catch(() => {
        /* ignore badge fetch failure offline */
      });
    return () => {
      active = false;
    };
  }, []);

  const isServerBacked = authMethod === 'setup_code' || (authMethod === 'google' && Boolean(api.readToken()));

  const resolveRouteSub = (sub: string | null): FluxTab => {
    const valid: FluxTab[] = [
      'copilot', 'assistant', 'agentic', 'chat', 'board', 'ops-tools', 'briefing-audit', 'ai-lab', 'maps-search',
      'overview', 'bi', 'plans', 'sales', 'research', 'outreach', 'meetings', 'reviews',
      'search', 'enquiries', 'database', 'suppliers', 'dashboard',
    ];
    if (sub === 'sourcing') return 'search';
    if (sub && valid.includes(sub as FluxTab)) return sub as FluxTab;
    return 'copilot';
  };

  const [activeTab, setActiveTabState] = useState<FluxTab>(() => resolveRouteSub(route.sub));
  const [lastSourcingTab, setLastSourcingTab] = useState<SourcingSubTab>('search');
  const setActiveTab = useCallback(
    (next: FluxTab) => {
      setActiveTabState(next);
      setSub(next === 'copilot' ? null : next);
    },
    [setSub],
  );

  useEffect(() => {
    if (route.key === 'flux' || route.key === 'agent') {
      const target = resolveRouteSub(route.sub);
      setActiveTabState(target);
    }
  }, [route.key, route.sub]);
  const [draft, setDraft] = useState('');
  const [chatPhoto, setChatPhoto] = useState<{
    imageBase64: string;
    imageMimeType: string;
    previewUrl: string;
  } | null>(null);
  const chatFileRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const [overview, setOverview] = useState<SourcingOverview>(() => loadLocalSourcingState());
  const [loadingOverview, setLoadingOverview] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchResult, setSearchResult] = useState<SourcingSearchResult | null>(null);
  const [selectedEnquiryId, setSelectedEnquiryId] = useState<string | null>(null);
  const [searchSeed, setSearchSeed] = useState<Partial<SearchFormInput> | undefined>(undefined);
  const [searchSeedKey, setSearchSeedKey] = useState(0);
  const [fluxAuditRows, setFluxAuditRows] = useState<Array<{ timestamp: string; actor: string; action: string; summary: string }>>([]);

  const appendFluxAudit = useCallback(
    (action: string, summary: string) => {
      setFluxAuditRows((prev) => [
        ...prev,
        {
          timestamp: `${timeStamp()} IST`,
          actor: snapshot.operator || 'owner',
          action,
          summary,
        },
      ]);
    },
    [snapshot.operator],
  );

  const refreshSourcingOverview = useCallback(async () => {
    if (!isServerBacked) {
      const local = loadLocalSourcingState();
      setOverview(local);
      setSelectedEnquiryId((prev) => prev ?? local.enquiries[0]?.enquiry_id ?? null);
      return;
    }
    setLoadingOverview(true);
    try {
      const remote = await api.sourcingOverview();
      setOverview(remote);
      setSelectedEnquiryId((prev) => prev ?? remote.enquiries[0]?.enquiry_id ?? null);
    } catch {
      const fallback = loadLocalSourcingState();
      setOverview(fallback);
      setSelectedEnquiryId((prev) => prev ?? fallback.enquiries[0]?.enquiry_id ?? null);
    } finally {
      setLoadingOverview(false);
    }
  }, [isServerBacked]);

  useEffect(() => {
    void refreshSourcingOverview();
  }, [refreshSourcingOverview]);

  useEffect(() => {
    const node = scrollRef.current;
    if (node) node.scrollTo({ top: node.scrollHeight, behavior: 'smooth' });
  }, [messages, asking]);

  const mutateLocal = useCallback(
    (updater: (prev: SourcingOverview) => SourcingOverview) => {
      setOverview((prev) => {
        const next = recomputeOverviewMetrics(updater(prev));
        saveLocalSourcingState(next);
        return next;
      });
    },
    [],
  );

  const handleChatPhotoPick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setChatPhoto(compressed);
      notify('Product photo attached to Flux prompt.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Invalid photo selected.', 'warning');
    } finally {
      event.target.value = '';
    }
  };

  const submit = (event?: React.FormEvent) => {
    event?.preventDefault();
    const message = draft.trim();
    if ((!message && !chatPhoto) || asking) return;
    const photoPayload = chatPhoto;
    setDraft('');
    setChatPhoto(null);
    void askFlux(
      message || 'Identify this uploaded product and find India & global suppliers',
      photoPayload
        ? {
            imageBase64: photoPayload.imageBase64,
            imageMimeType: photoPayload.imageMimeType,
            previewUrl: photoPayload.previewUrl,
          }
        : undefined,
    );
  };

  const ask = (message: string) => {
    if (asking) return;
    void askFlux(message);
  };

  const handleSearch = async (form: SearchFormInput) => {
    setSearching(true);
    const payload = {
      productName: form.productName.trim(),
      brand: form.brand.trim(),
      model: form.model.trim(),
      specification: form.specification.trim(),
      quantity: form.quantity ? Number(form.quantity) : null,
      unit: form.unit.trim() || 'units',
      budget: form.budget ? Number(form.budget) : null,
      deliveryCity: form.deliveryCity.trim() || 'Bhopal',
      deliveryDate: form.deliveryDate.trim(),
      language: form.language,
      scope: form.scope,
      ...(form.imageBase64 ? { imageBase64: form.imageBase64, imageMimeType: form.imageMimeType } : {}),
    };

    try {
      if (isServerBacked) {
        const res = form.imageBase64 && !form.productName.trim()
          ? await api.sourcingIdentifyImage({
              imageBase64: form.imageBase64,
              imageMimeType: form.imageMimeType || 'image/jpeg',
              productName: form.productName.trim(),
              deliveryCity: payload.deliveryCity,
              scope: payload.scope,
            })
          : await api.sourcingSearch(payload);
        setSearchResult(res);
        await refreshSourcingOverview();
        notify('Supplier search and comparison updated.', 'success');
      } else {
        await new Promise((r) => setTimeout(r, 320));
        const res = runLocalDemoSourcingSearch(
          { ...payload, hasImage: Boolean(form.imageBase64) },
          overview.memory,
        );
        setSearchResult(res);
        mutateLocal((prev) => ({
          ...prev,
          searches: [
            {
              search_id: `srch-${Date.now().toString(36)}`,
              query: [payload.productName, payload.brand, payload.model].filter(Boolean).join(' ') || 'Photo identification search',
              deliveryCity: payload.deliveryCity,
              scope: payload.scope,
              resultCount: res.suppliers.length,
              searchedAt: new Date().toISOString(),
              imageSearch: Boolean(form.imageBase64),
              dataOrigin: 'demo',
            },
            ...prev.searches,
          ].slice(0, 50),
        }));
        notify('Marketplace launchpad & comparison ready (Demo mode).', 'info');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Sourcing search failed.', 'warning');
    } finally {
      setSearching(false);
    }
  };

  const handleCreateEnquiry = async (
    payload: {
      itemName: string;
      brand?: string | undefined;
      model?: string | undefined;
      specification?: string | undefined;
      quantity: number;
      unit: string;
      budget: number | null;
      deliveryCity: string;
      deliveryDate?: string | undefined;
      requestedBy?: string | undefined;
      followUpDate?: string | undefined;
      language?: 'english' | 'hinglish' | 'hindi' | undefined;
      draftMessage?: string | undefined;
    },
    shortlist: SourcingSupplierListing[] = [],
  ): Promise<SourcingEnquiry | void> => {
    const shortlistRows = shortlist.map((s) => ({
      supplierId: s.id,
      supplierName: s.supplierName,
      city: s.city,
      state: s.state,
      country: s.country,
      contactPhone: s.contactPhone,
      contactEmail: s.contactEmail,
      sourceUrl: s.sourceUrl,
      priceStatus: s.priceStatus,
      numericPrice: s.numericPrice,
    }));

    try {
      if (isServerBacked) {
        const created = await api.sourcingCreateEnquiry({
          ...payload,
          shortlist: shortlistRows,
        });
        await refreshSourcingOverview();
        setSelectedEnquiryId(created.enquiry_id);
        setActiveTab('enquiries');
        notify(`Enquiry ${created.enquiryNumber} created.`, 'success');
        return created;
      }

      const id = `ENQ-${new Date().getFullYear()}-${String(overview.enquiries.length + 1).padStart(4, '0')}`;
      const priced = shortlist.map((s) => s.numericPrice).filter((n): n is number => typeof n === 'number' && n > 0);
      const best = priced.length ? Math.min(...priced) : null;
      const estimatedTotal = best ? best * payload.quantity : payload.budget;
      const created: SourcingEnquiry = {
        enquiry_id: id,
        enquiryNumber: id,
        date: new Date().toISOString().slice(0, 10),
        requestedBy: payload.requestedBy || snapshot.operator || 'Procurement Desk',
        itemName: payload.itemName,
        brand: payload.brand,
        model: payload.model,
        specification: payload.specification,
        quantity: payload.quantity,
        unit: payload.unit,
        budget: payload.budget,
        deliveryCity: payload.deliveryCity,
        deliveryDate: payload.deliveryDate,
        status: 'New',
        selectedSupplier: shortlist[0]?.supplierName ?? null,
        bestQuotedPrice: best,
        bestQuotedPriceFormatted: best ? formatInr(best) : 'Not available',
        requiresApproval: Boolean(estimatedTotal && estimatedTotal >= overview.thresholdInr),
        approvalStatus: estimatedTotal && estimatedTotal >= overview.thresholdInr ? 'pending_approval' : 'not_required',
        followUpDate: payload.followUpDate || new Date(Date.now() + 2 * 86_400_000).toISOString().slice(0, 10),
        notes: '',
        dataOrigin: 'demo',
        shortlist: shortlistRows,
        quotations: [],
        communications: [],
        draftMessage:
          payload.draftMessage ||
          generateClientEnquiryMessage({
            itemName: payload.itemName,
            brand: payload.brand,
            model: payload.model,
            specification: payload.specification,
            quantity: payload.quantity,
            unit: payload.unit,
            deliveryCity: payload.deliveryCity,
            deliveryDate: payload.deliveryDate,
            budget: payload.budget,
            language: payload.language,
          }),
        rfqs: [],
      };
      mutateLocal((prev) => ({
        ...prev,
        enquiries: [created, ...prev.enquiries],
      }));
      setSelectedEnquiryId(created.enquiry_id);
      setActiveTab('enquiries');
      notify(`Draft enquiry ${created.enquiryNumber} created.`, 'success');
      return created;
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not create enquiry.', 'warning');
    }
  };

  const handleUpdateStatus = async (
    id: string,
    patch: { status?: EnquiryStatus; selectedSupplier?: string; followUpDate?: string; notes?: string },
  ) => {
    try {
      if (isServerBacked) {
        await api.sourcingUpdateEnquiryStatus(id, patch);
        await refreshSourcingOverview();
      } else {
        mutateLocal((prev) => ({
          ...prev,
          enquiries: prev.enquiries.map((e) =>
            e.enquiry_id === id
              ? {
                  ...e,
                  ...(patch.status ? { status: patch.status } : {}),
                  ...(patch.selectedSupplier !== undefined ? { selectedSupplier: patch.selectedSupplier || null } : {}),
                  ...(patch.followUpDate !== undefined ? { followUpDate: patch.followUpDate } : {}),
                  ...(patch.notes !== undefined ? { notes: patch.notes } : {}),
                }
              : e,
          ),
        }));
      }
      notify('Enquiry updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Update failed.', 'warning');
    }
  };

  const handleAddQuotation = async (
    id: string,
    payload: {
      supplierName: string;
      itemPrice: number;
      quantity: number;
      discount: number;
      gstPercent: number;
      freight: number;
      packing: number;
      insurance: number;
      customsDuty: number;
      deliveryTime: string;
      paymentTerms: string;
      warranty: string;
      priceStatus: 'Confirmed' | 'Estimated';
    },
  ) => {
    try {
      if (isServerBacked) {
        await api.sourcingAddQuotation(id, payload);
        await refreshSourcingOverview();
      } else {
        const landed = calculateLandedCost(payload);
        mutateLocal((prev) => ({
          ...prev,
          enquiries: prev.enquiries.map((e) => {
            if (e.enquiry_id !== id) return e;
            const quote = {
              quoteId: `qt-${Date.now().toString(36)}`,
              supplierName: payload.supplierName,
              itemPrice: landed.unitPrice,
              quantity: landed.quantity,
              discount: landed.discount,
              gstPercent: landed.gstPercent,
              freight: landed.freight,
              packing: landed.packing,
              insurance: landed.insurance,
              customsDuty: landed.customsDuty,
              totalLandedCost: landed.totalLandedCost,
              perUnitLandedCost: landed.perUnitLandedCost,
              deliveryTime: payload.deliveryTime,
              paymentTerms: payload.paymentTerms,
              warranty: payload.warranty,
              priceStatus: payload.priceStatus,
              recordedAt: new Date().toISOString(),
            };
            const quotations = [...e.quotations, quote];
            const best = Math.min(...quotations.map((q) => q.totalLandedCost));
            const requiresApproval = best >= prev.thresholdInr;
            return {
              ...e,
              quotations,
              bestQuotedPrice: best,
              bestQuotedPriceFormatted: formatInr(best),
              selectedSupplier: e.selectedSupplier || payload.supplierName,
              status: e.status === 'New' || e.status === 'Sent' || e.status === 'Awaiting Reply' ? 'Quotation Received' : e.status,
              requiresApproval,
              approvalStatus: requiresApproval && e.approvalStatus === 'not_required' ? 'pending_approval' : e.approvalStatus,
            };
          }),
        }));
      }
      notify('Quotation and landed cost saved.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save quotation.', 'warning');
    }
  };

  const handleGenerateRfq = async (id: string) => {
    const enq = overview.enquiries.find((e) => e.enquiry_id === id);
    if (!enq) return;
    try {
      if (isServerBacked) {
        await api.sourcingGenerateRfq(id, enq.shortlist);
        await refreshSourcingOverview();
      } else {
        const rfq = {
          rfqId: `RFQ-${Date.now().toString(36).toUpperCase()}`,
          generatedAt: new Date().toISOString(),
          enquiryId: enq.enquiry_id,
          supplierCount: enq.shortlist.length,
          messages: enq.shortlist.map((s) => ({
            supplierId: s.supplierId || s.supplierName,
            supplierName: s.supplierName,
            contactEmail: s.contactEmail || null,
            contactPhone: s.contactPhone || null,
            city: s.city || 'India',
            message: generateClientEnquiryMessage({
              itemName: enq.itemName,
              brand: enq.brand,
              model: enq.model,
              specification: enq.specification,
              quantity: enq.quantity,
              unit: enq.unit,
              deliveryCity: enq.deliveryCity,
              deliveryDate: enq.deliveryDate,
              budget: enq.budget,
              supplierName: s.supplierName,
            }),
          })),
        };
        mutateLocal((prev) => ({
          ...prev,
          enquiries: prev.enquiries.map((e) => (e.enquiry_id === id ? { ...e, rfqs: [rfq, ...e.rfqs] } : e)),
        }));
      }
      notify('Batch RFQ packet generated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not generate RFQ.', 'warning');
    }
  };

  const handleDispatchEnquiry = async (
    id: string,
    payload: { confirmed: boolean; channel: 'Email' | 'WhatsApp' | 'Website Portal'; recipient: string; message: string; approvedBy: string },
  ) => {
    if (!payload.confirmed) return;
    try {
      if (isServerBacked) {
        await api.sourcingDispatchEnquiry(id, payload);
        await refreshSourcingOverview();
      } else {
        mutateLocal((prev) => ({
          ...prev,
          enquiries: prev.enquiries.map((e) =>
            e.enquiry_id === id
              ? {
                  ...e,
                  status: e.status === 'New' ? 'Sent' : e.status,
                  draftMessage: payload.message,
                  communications: [
                    {
                      commId: `comm-${Date.now().toString(36)}`,
                      channel: payload.channel,
                      direction: 'outbound',
                      recipient: payload.recipient,
                      approvedBy: payload.approvedBy,
                      timestamp: new Date().toISOString(),
                      summary: payload.message.slice(0, 320),
                    },
                    ...e.communications,
                  ],
                }
              : e,
          ),
        }));
      }
      notify(`Approved ${payload.channel} enquiry logged & marked Sent.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Dispatch failed.', 'warning');
    }
  };

  const handleLogReply = async (
    id: string,
    payload: { channel: string; sender: string; summary: string; nextStatus?: EnquiryStatus },
  ) => {
    try {
      if (isServerBacked) {
        await api.sourcingLogReply(id, payload);
        await refreshSourcingOverview();
      } else {
        mutateLocal((prev) => ({
          ...prev,
          enquiries: prev.enquiries.map((e) =>
            e.enquiry_id === id
              ? {
                  ...e,
                  ...(payload.nextStatus ? { status: payload.nextStatus } : {}),
                  communications: [
                    {
                      commId: `comm-${Date.now().toString(36)}`,
                      channel: payload.channel,
                      direction: 'inbound',
                      recipient: payload.sender,
                      approvedBy: 'Logged inbound reply',
                      timestamp: new Date().toISOString(),
                      summary: payload.summary,
                    },
                    ...e.communications,
                  ],
                }
              : e,
          ),
        }));
      }
      notify('Supplier reply logged.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to log reply.', 'warning');
    }
  };

  const handleApprovePurchase = async (
    id: string,
    payload: { decision: 'approve' | 'reject'; approvedBy: string; comment: string },
  ) => {
    try {
      if (isServerBacked) {
        await api.sourcingApproveEnquiry(id, payload);
        await refreshSourcingOverview();
      } else {
        const approved = payload.decision === 'approve';
        mutateLocal((prev) => {
          const target = prev.enquiries.find((e) => e.enquiry_id === id);
          let nextMemory = prev.memory;
          if (approved && target) {
            const existingIdx = prev.memory.findIndex(
              (m) => m.itemName.toLowerCase() === target.itemName.toLowerCase(),
            );
            const price = target.bestQuotedPrice ?? target.budget;
            const entry: RepeatOrderMemory = {
              memory_id: existingIdx >= 0 ? prev.memory[existingIdx].memory_id : `mem-${Date.now().toString(36)}`,
              itemName: target.itemName,
              brand: target.brand,
              specification: target.specification,
              preferredSupplier: target.selectedSupplier || 'Verified Supplier',
              lastPriceInr: price,
              lastPriceFormatted: formatInr(price),
              unit: target.unit,
              deliveryCity: target.deliveryCity,
              orderCount: existingIdx >= 0 ? prev.memory[existingIdx].orderCount + 1 : 1,
              lastOrderedAt: new Date().toISOString().slice(0, 10),
              priceStatus: target.quotations[0]?.priceStatus ?? 'Estimated',
              dataOrigin: 'demo',
            };
            nextMemory = existingIdx >= 0
              ? prev.memory.map((m, idx) => (idx === existingIdx ? entry : m))
              : [entry, ...prev.memory];
          }
          return {
            ...prev,
            memory: nextMemory,
            enquiries: prev.enquiries.map((e) =>
              e.enquiry_id === id
                ? {
                    ...e,
                    approvalStatus: approved ? 'approved' : 'rejected',
                    status: approved ? 'Approved' : 'Rejected',
                    approvedBy: payload.approvedBy,
                    approvedAt: new Date().toISOString(),
                    communications: [
                      {
                        commId: `comm-${Date.now().toString(36)}`,
                        channel: 'Approval Workflow',
                        direction: 'internal',
                        recipient: payload.approvedBy,
                        approvedBy: payload.approvedBy,
                        timestamp: new Date().toISOString(),
                        summary: `${approved ? 'Approved' : 'Rejected'}${payload.comment ? `: ${payload.comment}` : ''}`,
                      },
                      ...e.communications,
                    ],
                  }
                : e,
            ),
          };
        });
      }
      notify(payload.decision === 'approve' ? 'Purchase approved and stored in Repeat Memory.' : 'Purchase rejected.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Approval update failed.', 'warning');
    }
  };

  const handleCreateAlert = async (itemName: string, targetPriceInr: number | null, city: string) => {
    try {
      if (isServerBacked) {
        await api.sourcingCreateAlert({ itemName, targetPriceInr, deliveryCity: city });
        await refreshSourcingOverview();
      } else {
        mutateLocal((prev) => ({
          ...prev,
          alerts: [
            {
              alert_id: `alt-${Date.now().toString(36)}`,
              itemName,
              targetPriceInr,
              deliveryCity: city,
              active: true,
              status: 'watching',
              triggerReason: 'Watching for price drops, new listings, or quotation arrival.',
              createdAt: new Date().toISOString(),
              lastCheckedAt: new Date().toISOString(),
              dataOrigin: 'demo',
            },
            ...prev.alerts,
          ],
        }));
      }
      notify(`Price alert watching "${itemName}".`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to create alert.', 'warning');
    }
  };

  const handleUpdateAlertStatus = async (
    alertId: string,
    status: 'watching' | 'triggered' | 'acknowledged' | 'paused',
  ) => {
    try {
      if (isServerBacked) {
        await api.sourcingUpdateAlertStatus(alertId, status);
        await refreshSourcingOverview();
      } else {
        mutateLocal((prev) => ({
          ...prev,
          alerts: prev.alerts.map((a) =>
            a.alert_id === alertId
              ? { ...a, status, active: status !== 'paused', lastCheckedAt: new Date().toISOString() }
              : a,
          ),
        }));
      }
      notify(`Price alert marked ${status}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update alert.', 'warning');
    }
  };

  const handleSaveSupplier = async (payload: {
    supplier_id?: string;
    supplierName: string;
    city?: string;
    state?: string;
    country?: string;
    marketplace?: string;
    verified?: boolean;
    gstin?: string;
    contactPhone?: string;
    contactEmail?: string;
    sourceUrl?: string | null;
    specialties?: string[];
    scorecard?: SupplierScorecardMetrics;
  }) => {
    try {
      if (isServerBacked) {
        await api.sourcingSaveSupplier(payload);
        await refreshSourcingOverview();
      } else {
        const score = scoreSupplierClient(payload.scorecard);
        mutateLocal((prev) => {
          const existingIdx = payload.supplier_id
            ? prev.suppliers.findIndex((s) => s.supplier_id === payload.supplier_id)
            : -1;
          const record = {
            supplier_id: payload.supplier_id || `ss-${Date.now().toString(36)}`,
            supplierName: payload.supplierName,
            city: payload.city || '',
            state: payload.state || '',
            country: payload.country || 'India',
            isIndia: String(payload.country || 'India').toLowerCase().includes('india'),
            marketplace: payload.marketplace || 'Direct Supplier',
            verified: Boolean(payload.verified),
            verificationStatus: payload.verified ? 'Verified' : 'Unverified',
            gstin: payload.gstin || '',
            contactPhone: payload.contactPhone || '',
            contactEmail: payload.contactEmail || '',
            sourceUrl: sanitizeExternalUrl(payload.sourceUrl),
            specialties: payload.specialties || [],
            scorecard: payload.scorecard || {},
            score,
            dataOrigin: 'demo',
          };
          return {
            ...prev,
            suppliers:
              existingIdx >= 0
                ? prev.suppliers.map((s, idx) => (idx === existingIdx ? record : s))
                : [record, ...prev.suppliers],
          };
        });
      }
      notify(`Supplier "${payload.supplierName}" scorecard saved.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save supplier.', 'warning');
    }
  };

  const handleSaveDoc = async (payload: {
    category: DocumentCategory;
    title: string;
    supplierName?: string;
    enquiryId?: string;
    referenceNumber?: string;
    fileUrl?: string | null;
    notes?: string;
  }) => {
    try {
      if (isServerBacked) {
        await api.sourcingSaveDoc(payload);
        await refreshSourcingOverview();
      } else {
        mutateLocal((prev) => ({
          ...prev,
          docs: [
            {
              doc_id: `sdoc-${Date.now().toString(36)}`,
              category: payload.category,
              title: payload.title,
              supplierName: payload.supplierName,
              enquiryId: payload.enquiryId,
              referenceNumber: payload.referenceNumber,
              fileUrl: sanitizeExternalUrl(payload.fileUrl),
              notes: payload.notes,
              uploadedAt: new Date().toISOString(),
              dataOrigin: 'demo',
            },
            ...prev.docs,
          ],
        }));
      }
      notify(`Document "${payload.title}" stored.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to store document.', 'warning');
    }
  };

  const handleUpdateConfig = async (thresholdInr: number, defaultDeliveryCity?: string) => {
    try {
      if (isServerBacked) {
        await api.sourcingUpdateConfig({ approvalThresholdInr: thresholdInr, defaultDeliveryCity });
        await refreshSourcingOverview();
      } else {
        mutateLocal((prev) => ({
          ...prev,
          thresholdInr: round2(thresholdInr),
          enquiries: prev.enquiries.map((e) => {
            const val = e.bestQuotedPrice ?? e.budget ?? 0;
            const req = val >= thresholdInr;
            return {
              ...e,
              requiresApproval: req,
              approvalStatus: req && e.approvalStatus === 'not_required' ? 'pending_approval' : e.approvalStatus,
            };
          }),
        }));
      }
      notify(`Owner approval threshold set to ${formatInr(thresholdInr)}.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update threshold.', 'warning');
    }
  };

  const handleCreateEnquiryFromChat = async (sourcingData: Record<string, unknown>) => {
    const parsed = (sourcingData.parsed ?? {}) as {
      itemName?: string;
      brand?: string;
      model?: string;
      specification?: string;
      quantity?: number | null;
      unit?: string;
      budget?: number | null;
      deliveryCity?: string;
      deliveryDate?: string;
      language?: 'english' | 'hinglish' | 'hindi';
    };
    const brief = sourcingData.brief as SourcingSearchResult['brief'] | undefined;
    const suppliers = (Array.isArray(sourcingData.suppliers) ? sourcingData.suppliers : []) as SourcingSupplierListing[];
    const itemName = parsed.itemName || 'Procurement Enquiry';
    await handleCreateEnquiry(
      {
        itemName,
        brand: parsed.brand,
        model: parsed.model,
        specification: parsed.specification,
        quantity: parsed.quantity || 1,
        unit: parsed.unit || 'units',
        budget: parsed.budget ?? null,
        deliveryCity: parsed.deliveryCity || 'Bhopal',
        deliveryDate: parsed.deliveryDate,
        language: parsed.language || 'english',
        draftMessage: brief?.sections?.draftEnquiryMessage,
      },
      suppliers.slice(0, 3),
    );
  };

  const handleOpenComparisonFromChat = (sourcingData: Record<string, unknown>) => {
    const parsed = (sourcingData.parsed ?? {}) as {
      itemName?: string;
      brand?: string;
      model?: string;
      quantity?: number | null;
      unit?: string;
      budget?: number | null;
      deliveryCity?: string;
    };
    setSearchSeed({
      productName: parsed.itemName || '',
      brand: parsed.brand || '',
      model: parsed.model || '',
      quantity: parsed.quantity ? String(parsed.quantity) : '10',
      unit: parsed.unit || 'units',
      budget: parsed.budget ? String(parsed.budget) : '',
      deliveryCity: parsed.deliveryCity || 'Bhopal',
    });
    setSearchSeedKey((k) => k + 1);
    setSearchResult(sourcingData as unknown as SourcingSearchResult);
    setActiveTab('search');
  };

  const isCommandTab = COMMAND_CENTER_SECTIONS.includes(activeTab as CommandCenterSection);
  const isSourcingTab = SOURCING_SUB_TABS.includes(activeTab as SourcingSubTab);
  const railActiveId = isSourcingTab ? 'sourcing' : isCommandTab && activeTab !== 'outreach' ? 'overview' : activeTab;
  const railGroups = buildFluxRailGroups(overview.enquiries.length);

  const sourcingSubItems = [
    { id: 'search', label: 'Product & Image Search' },
    { id: 'enquiries', label: 'Enquiries & RFQ', count: overview.enquiries.length },
    { id: 'database', label: 'Database & Alerts', count: overview.alerts.filter((a) => a.status === 'triggered').length },
    { id: 'suppliers', label: 'Suppliers & Docs', count: overview.suppliers.length },
    { id: 'dashboard', label: 'Sourcing Dashboard', count: overview.metrics.followUpsDue },
  ];

  const handleRailSelect = (id: string) => {
    if (id === 'sourcing') {
      setActiveTab(lastSourcingTab);
    } else {
      setActiveTab(id as FluxTab);
    }
  };

  return (
    <div className="space-y-5 xl:space-y-6">
      <PageHeader
        eyebrow="Flux Business Command Centre"
        title={
          <>
            Plan deeply. Execute daily. <em>Adapt automatically.</em>
          </>
        }
        description="Daily Zoho copilot, bill scanner, GST reminders, 12-role Advisory Board, sourcing, ops calculators, and audit trail — organized in one calm rail."
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {isSourcingTab ? (
              <Button size="sm" onClick={() => void refreshSourcingOverview()} disabled={loadingOverview}>
                <RefreshCw size={13} className={loadingOverview ? 'animate-spin' : ''} /> Sync Sourcing
              </Button>
            ) : null}
            {activeTab === 'chat' ? (
              <Button size="sm" onClick={() => clearConversation()}>
                <Eraser size={13} /> Clear thread
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="primary"
              onClick={() => setActiveTab('outreach')}
              className="whitespace-nowrap"
            >
              <Sparkles size={13} /> Outreach Studio
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[216px_1fr] xl:items-start">
        <FluxMiniRail groups={railGroups} activeId={railActiveId} onSelect={handleRailSelect} />
        <div className="min-w-0 space-y-4">
      {isSourcingTab ? (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[var(--k-line)] pb-2.5">
          {sourcingSubItems.map((sub) => (
            <button
              key={sub.id}
              type="button"
              onClick={() => {
                const target = sub.id as SourcingSubTab;
                setLastSourcingTab(target);
                setActiveTab(target);
              }}
              className={`px-3 py-1.5 rounded-lg text-[12px] font-medium whitespace-nowrap shrink-0 border transition-colors ${
                activeTab === sub.id
                  ? 'bg-[var(--k-cyan)]/15 border-[var(--k-cyan)]/45 text-[var(--k-t1)]'
                  : 'bg-[var(--k-inset)] border-[var(--k-line)] text-[var(--k-t2)] hover:text-[var(--k-t1)]'
              }`}
            >
              {sub.label}
              {typeof sub.count === 'number' && sub.count > 0 ? ` (${sub.count})` : ''}
            </button>
          ))}
        </div>
      ) : null}

      {activeTab === 'assistant' ? (
        <FreeAssistantPanel notify={notify} />
      ) : null}

      {activeTab === 'agentic' ? (
        <FluxAgenticPanel notify={notify} onQueueAudit={appendFluxAudit} />
      ) : null}

      {activeTab === 'copilot' ? (
        <DailyBusinessCopilotPanel
          notify={notify}
          onOpenChat={(prompt) => {
            setActiveTab('chat');
            if (prompt) {
              setDraft(prompt);
              void askFlux(prompt);
            }
          }}
          onOpenSourcing={(seedQuery) => {
            if (seedQuery) {
              setSearchSeed({ productName: seedQuery, deliveryCity: 'Bhopal' });
              setSearchSeedKey((k) => k + 1);
            }
            setActiveTab('search');
          }}
        />
      ) : null}

      {isCommandTab ? (
        <FluxCommandCenter
          activeSection={activeTab as CommandCenterSection}
          onChangeSection={(section) => setActiveTab(section)}
          isServerBacked={isServerBacked}
          notify={notify}
        />
      ) : null}

      {activeTab === 'board' ? (
        <AdvisoryBoardPanel isServerBacked={isServerBacked} notify={notify} onQueueAudit={appendFluxAudit} />
      ) : null}

      {activeTab === 'ops-tools' ? (
        <FluxOpsToolsPanel isServerBacked={isServerBacked} onQueueAudit={appendFluxAudit} />
      ) : null}

      {activeTab === 'briefing-audit' ? (
        <BriefingAuditPanel
          isServerBacked={isServerBacked}
          operator={snapshot.operator}
          invoiceCount={snapshot.invoices.length}
          gateCount={snapshot.gates.length}
          projectCount={snapshot.projects.length}
          enquiryCount={overview.enquiries.length}
          extraAuditRows={fluxAuditRows}
          notify={notify}
        />
      ) : null}

      {activeTab === 'ai-lab' ? <AiResearchLabPanel notify={notify} /> : null}

      {activeTab === 'maps-search' ? <MapsAndGroundingPanel notify={notify} /> : null}

      {activeTab === 'chat' ? (
        <div className="grid gap-3 xl:grid-cols-[1.55fr_1fr]">
          <Panel className="flex min-h-[620px] flex-col overflow-hidden !p-0">
            <div className="flex items-center justify-between border-b border-[var(--k-line)] px-4 py-3">
              <div className="flex items-center gap-2.5">
                <span className="relative flex h-8 w-8 items-center justify-center rounded-xl border border-[var(--k-violet)]/25 bg-[var(--k-violet-soft)] text-[var(--k-violet)]">
                  <BrainCircuit size={15} />
                  <span className="absolute -right-0.5 -top-0.5 h-1.5 w-1.5 rounded-full bg-[var(--k-cyan)] shadow-[0_0_7px_var(--k-cyan)]" />
                </span>
                <div>
                  <div className="text-[13px] font-bold tracking-[-0.01em] text-[var(--k-t1)]">Flux operating &amp; sourcing layer</div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-[11px] k-faint">
                    <span className="k-dot k-dot-pulse text-[var(--k-cyan)]" /> reading {snapshot.invoices.length} invoices · {snapshot.gates.length} gates · {overview.enquiries.length} sourcing {overview.enquiries.length === 1 ? 'enquiry' : 'enquiries'}
                  </div>
                </div>
              </div>
              <span className="k-mono hidden text-[10.5px] font-semibold uppercase tracking-[0.1em] k-faint sm:block">
                {source === 'demo' ? 'demo mode' : 'live context'}
              </span>
            </div>

            <div ref={scrollRef} className="flex-1 space-y-4 overflow-y-auto px-4 py-5 md:px-5">
              <div className="rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5">
                <div className="flex items-start gap-2">
                  <ShieldCheck size={13} className="mt-0.5 shrink-0 text-[var(--k-cyan)]" />
                  <p className="k-fineprint text-[var(--k-t2)]">
                    Answers are grounded in loaded records &amp; verified supplier lookups. No prices are invented, Zoho stays read-only, and every WhatsApp/Email enquiry requires explicit approval.
                  </p>
                </div>
              </div>

              {messages.map((message: FluxMessage) => {
                const sourcingData = message.sourcing as Record<string, unknown> | undefined;
                const links = Array.isArray(sourcingData?.marketplaceLinks)
                  ? (sourcingData.marketplaceLinks as Array<{ marketplace: string; url: string }>).slice(0, 4)
                  : [];

                return (
                  <div
                    key={message.id}
                    className={cx('flex gap-2.5', message.role === 'user' ? 'flex-row-reverse' : 'flex-row')}
                  >
                    {message.role === 'assistant' ? (
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[var(--k-violet)]/25 bg-[var(--k-violet-soft)] text-[var(--k-violet)]">
                        <Sparkles size={13} />
                      </span>
                    ) : (
                      <Avatar name={snapshot.operator} size={28} tone="cyan" className="mt-0.5" />
                    )}

                    <div className={cx('max-w-[88%] md:max-w-[82%]', message.role === 'user' && 'text-right')}>
                      <div
                        className={cx(
                          'inline-block rounded-2xl px-3.5 py-3 text-left',
                          message.role === 'assistant'
                            ? 'rounded-tl-md border border-[var(--k-line)] bg-[var(--k-panel-solid)]'
                            : 'rounded-tr-md border border-[var(--k-cyan)]/20 bg-[var(--k-cyan-soft)]',
                        )}
                      >
                        {message.imagePreview ? (
                          <img
                            src={message.imagePreview}
                            alt="Attached product reference"
                            className="mb-2 max-h-36 rounded-xl border border-[var(--k-line)] object-cover"
                          />
                        ) : null}

                        {message.pending ? (
                          <div className="flex items-center gap-2 py-0.5" role="status" aria-live="polite">
                            <KarmParticleLoader active size={22} tone="violet" />
                            <span className="text-[11.5px] k-faint">{message.content}</span>
                          </div>
                        ) : (
                          <p className="whitespace-pre-wrap text-[13.5px] leading-[1.72] text-[var(--k-t1)]">{message.content}</p>
                        )}

                        {message.role === 'assistant' && !message.pending && sourcingData ? (
                          <div className="mt-3 space-y-2 border-t border-[var(--k-line)] pt-2.5">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Button
                                size="sm"
                                variant="primary"
                                onClick={() => void handleCreateEnquiryFromChat(sourcingData)}
                              >
                                <FilePlus2 size={12} /> Create Enquiry from Brief
                              </Button>
                              <Button
                                size="sm"
                                onClick={() => handleOpenComparisonFromChat(sourcingData)}
                              >
                                <Layers size={12} /> Open Detailed Comparison
                              </Button>
                            </div>
                            {links.length > 0 ? (
                              <div className="flex flex-wrap items-center gap-1.5">
                                {links.map((l) => {
                                  const safe = sanitizeExternalUrl(l.url);
                                  return safe ? (
                                    <a
                                      key={l.marketplace}
                                      href={safe}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 rounded-full border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-1 text-[11px] font-medium text-[var(--k-cyan)] hover:border-[var(--k-cyan)]/40"
                                    >
                                      <ExternalLink size={10} /> {l.marketplace}
                                    </a>
                                  ) : null;
                                })}
                              </div>
                            ) : null}
                          </div>
                        ) : null}

                        {message.role === 'assistant' && !message.pending ? (
                          <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--k-line)] pt-2.5">
                            {message.confidence ? (
                              <Chip tone={CONFIDENCE_TONE[message.confidence]}>{message.confidence} confidence</Chip>
                            ) : null}
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic('tap');
                                setScoreSheetOpen(true);
                              }}
                              title="Why this model?"
                              className="inline-flex items-center gap-1 rounded-full border border-[var(--k-cyan)]/35 bg-[var(--k-inset)] px-2.5 py-0.5 text-[10.5px] font-semibold text-[var(--k-cyan)] transition-colors hover:border-[var(--k-cyan)]"
                            >
                              {modelBadgeInfo?.badge?.costLabel ?? 'Free'}
                              {modelBadgeInfo?.badge?.compositeScore != null ? ` · ${modelBadgeInfo.badge.compositeScore}` : ''}
                            </button>
                            {message.evidence?.map((item) => (
                              <span
                                key={item}
                                className="rounded-full border border-[var(--k-line)] bg-[var(--k-inset)] px-2.5 py-0.5 text-[10.5px] font-medium k-faint"
                              >
                                {item}
                              </span>
                            ))}
                          </div>
                        ) : null}
                      </div>
                      <div className={cx('mt-1 k-mono text-[10.5px] k-faint', message.role === 'user' && 'text-right')}>
                        {message.role === 'assistant' ? 'Flux' : snapshot.operator} · {message.time}
                      </div>
                    </div>
                  </div>
                );
              })}

              {messages.length <= 1 ? (
                <div className="pt-2">
                  <div className="k-rule mb-2.5">try asking</div>
                  <div className="grid gap-1.5 sm:grid-cols-2">
                    {SUGGESTIONS.map((question) => (
                      <button
                        key={question}
                        onClick={() => ask(question)}
                        className="group flex items-center justify-between gap-2 rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2.5 text-left text-[12px] leading-[1.45] text-[var(--k-t2)] transition-colors hover:border-[var(--k-violet)]/30 hover:text-[var(--k-t1)]"
                      >
                        <span className="flex items-center gap-2">
                          <Quote size={11} className="shrink-0 text-[var(--k-violet)]" />
                          {question}
                        </span>
                        <ArrowRight size={11} className="shrink-0 text-[var(--k-t4)] transition-transform group-hover:translate-x-0.5" />
                      </button>
                    ))}
                  </div>
                </div>
              ) : null}
            </div>

            <div className="border-t border-[var(--k-line)] p-3 md:p-4">
              {!network.isOnline ? (
                <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--k-rose)]/40 bg-[var(--k-inset)] px-3 py-2 text-[11px] text-[var(--k-rose)]">
                  <span>L4 Offline Queue · Offline {network.offlineDurationLabel || 'now'}. Non-secret prompts wait safely; secrets are never queued on device.</span>
                </div>
              ) : null}
              {chatPhoto ? (
                <div className="mb-2 flex items-center justify-between gap-2 rounded-xl border border-[var(--k-cyan)]/35 bg-[var(--k-cyan-soft)] px-3 py-2 text-[10.5px]">
                  <div className="flex items-center gap-2">
                    <img src={chatPhoto.previewUrl} alt="Attached photo" className="h-9 w-9 rounded-lg object-cover" />
                    <span className="font-semibold text-[var(--k-t1)]">Product image attached for visual search</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setChatPhoto(null)}
                    className="rounded-lg p-1 text-[var(--k-t2)] hover:text-[var(--k-t1)]"
                    aria-label="Remove attached photo"
                  >
                    <X size={13} />
                  </button>
                </div>
              ) : null}

              <form onSubmit={submit} className="relative">
                <input
                  ref={chatFileRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleChatPhotoPick}
                  className="hidden"
                />
                <textarea
                  ref={inputRef}
                  value={draft}
                  onChange={(event) => setDraft(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter' && !event.shiftKey) {
                      event.preventDefault();
                      submit();
                    }
                  }}
                  rows={2}
                  placeholder="Ask about cash, gates, or type 'new enquiry 25 MT TMT steel Bhopal' (English / Hinglish)…"
                  className="k-input k-textarea min-h-[64px] !py-3 pr-24 text-[13.5px]"
                  aria-label="Ask Flux a question"
                />
                <div className="absolute bottom-2.5 right-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => chatFileRef.current?.click()}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--k-line)] bg-[var(--k-inset)] text-[var(--k-t2)] hover:text-[var(--k-t1)]"
                    aria-label="Attach product photo"
                    title="Attach product photo for visual supplier search"
                  >
                    <Camera size={15} />
                  </button>
                  <button
                    type="submit"
                    disabled={asking || (!draft.trim() && !chatPhoto)}
                    className="flex h-9 w-9 items-center justify-center rounded-xl bg-[var(--k-violet-deep)] text-[#f4f3ff] transition-opacity disabled:opacity-35"
                    aria-label="Send question"
                  >
                    <ArrowUp size={16} />
                  </button>
                </div>
              </form>
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] k-faint">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck size={10} /> Supports English, Hindi &amp; Hinglish · no send without approval
                </span>
                <span className="k-mono">{timeStamp()} IST · {snapshot.organization}</span>
              </div>
            </div>
          </Panel>

          <div className="space-y-3">
            <Panel className="p-5">
              <SectionHead eyebrow="Assessment" title="The picture Flux can see." />
              <div className="mt-4">
                <ScoreDial score={live?.briefing?.health?.score ?? 94} risk={live?.briefing?.health?.riskLevel ?? 'stable'} />
              </div>
              <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[var(--k-line)] pt-3">
                <div>
                  <div className="k-eyebrow">records</div>
                  <div className="mt-1 k-num text-[14.5px] font-bold">{snapshot.invoices.length + snapshot.gates.length + snapshot.projects.length}</div>
                </div>
                <div>
                  <div className="k-eyebrow">enquiries</div>
                  <div className="mt-1 k-num text-[14.5px] font-bold text-[var(--k-cyan)]">{overview.metrics.pendingEnquiries} pending</div>
                </div>
                <div>
                  <div className="k-eyebrow">source</div>
                  <div className="mt-1 k-num text-[14.5px] font-bold capitalize">{source}</div>
                </div>
              </div>
            </Panel>

            <Panel className="p-5">
              <SectionHead eyebrow="Context" title="What Flux is reading." />
              <div className="mt-3 space-y-2.5">
                {[
                  { name: 'Zoho Books ledger', detail: `${snapshot.invoices.length} invoices · ${snapshot.bills.length} bills`, icon: Database, tone: 'cyan' as const },
                  { name: 'Project programme', detail: `${snapshot.projects.length} sites · ${snapshot.projects.reduce((sum, project) => sum + project.milestones.length, 0)} milestones`, icon: HardHat, tone: 'violet' as const },
                  { name: 'Fleet & dispatch', detail: `${snapshot.fleet.length} units · ${snapshot.dispatches.length} challans`, icon: Truck, tone: 'amber' as const },
                  { name: 'Product sourcing desk', detail: `${overview.enquiries.length} enquiries · ${overview.suppliers.length} scored suppliers`, icon: ShieldCheck, tone: 'cyan' as const },
                ].map((sourceItem) => (
                  <div key={sourceItem.name} className="flex items-start gap-2.5">
                    <span
                      className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md"
                      style={{ background: `color-mix(in srgb, ${toneVar(sourceItem.tone)} 10%, transparent)`, color: toneVar(sourceItem.tone) }}
                    >
                      <sourceItem.icon size={11} />
                    </span>
                    <div className="min-w-0">
                      <div className="text-[12.5px] font-semibold tracking-[-0.008em] text-[var(--k-t1)]">{sourceItem.name}</div>
                      <div className="mt-0.5 k-caption">{sourceItem.detail}</div>
                    </div>
                  </div>
                ))}
              </div>
              <div className="mt-3 border-t border-[var(--k-line)] pt-2.5">
                <div className="flex items-center gap-1.5 k-caption">
                  <UserRound size={9} /> Last refreshed {snapshot.syncedAt}
                </div>
              </div>
            </Panel>

            <Panel className="p-5">
              <SectionHead eyebrow="Try next" title="Operations & sourcing prompts." />
              <div className="mt-3 space-y-1.5">
                {SUGGESTIONS.map((question) => (
                  <button
                    key={question}
                    onClick={() => ask(question)}
                    disabled={asking}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-left text-[12px] leading-[1.45] text-[var(--k-t2)] transition-colors hover:border-[var(--k-violet)]/30 hover:text-[var(--k-t1)] disabled:opacity-50"
                  >
                    {question}
                    <ArrowRight size={10} className="shrink-0 text-[var(--k-t4)]" />
                  </button>
                ))}
              </div>
            </Panel>

            <Panel className="p-5">
              <SectionHead eyebrow="Guardrails" title="What Flux will not do." />
              <ul className="mt-2.5 space-y-2 k-fineprint text-[var(--k-t2)]">
                <li className="flex gap-2"><span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-[var(--k-rose)]" />It will not invent supplier prices, ratings, or GST numbers.</li>
                <li className="flex gap-2"><span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-[var(--k-amber)]" />It will not send WhatsApp/Email enquiries or post to Zoho without explicit approval.</li>
                <li className="flex gap-2"><span className="mt-1 h-1 w-1 shrink-0 rounded-full bg-[var(--k-cyan)]" />It clearly separates confirmed quotes from estimated or unavailable listings.</li>
              </ul>
            </Panel>
          </div>
        </div>
      ) : null}

      {activeTab === 'search' ? (
        <SourcingSearchPanel
          key={searchSeedKey}
          searching={searching}
          result={searchResult}
          memory={overview.memory}
          initialQuery={searchSeed}
          onSearch={handleSearch}
          onCreateEnquiryFromSearch={async (form, shortlist, draftMsg) => {
            await handleCreateEnquiry(
              {
                itemName: form.productName,
                brand: form.brand,
                model: form.model,
                specification: form.specification,
                quantity: Math.max(1, Number(form.quantity) || 1),
                unit: form.unit || 'units',
                budget: form.budget ? Number(form.budget) : null,
                deliveryCity: form.deliveryCity || 'Bhopal',
                deliveryDate: form.deliveryDate,
                language: form.language,
                draftMessage: draftMsg,
              },
              shortlist,
            );
          }}
          onCreatePriceAlert={handleCreateAlert}
        />
      ) : null}

      {activeTab === 'enquiries' ? (
        <EnquiriesWorkbench
          enquiries={overview.enquiries}
          selectedId={selectedEnquiryId}
          onSelectId={(id) => setSelectedEnquiryId(id)}
          thresholdInr={overview.thresholdInr}
          onCreateEnquiry={(payload) => handleCreateEnquiry(payload)}
          onUpdateStatus={handleUpdateStatus}
          onAddQuotation={handleAddQuotation}
          onGenerateRfq={handleGenerateRfq}
          onDispatchEnquiry={handleDispatchEnquiry}
          onLogReply={handleLogReply}
          onApprovePurchase={handleApprovePurchase}
        />
      ) : null}

      {activeTab === 'database' ? (
        <DatabaseMemoryPanel
          enquiries={overview.enquiries}
          alerts={overview.alerts}
          memory={overview.memory}
          onOpenEnquiry={(id) => {
            setSelectedEnquiryId(id);
            setActiveTab('enquiries');
          }}
          onCreateAlert={handleCreateAlert}
          onUpdateAlertStatus={handleUpdateAlertStatus}
          onResearchMemory={(item) => {
            setSearchSeed({
              productName: item.itemName,
              brand: item.brand || '',
              specification: item.specification || '',
              unit: item.unit || 'units',
              deliveryCity: item.deliveryCity || 'Bhopal',
            });
            setSearchSeedKey((k) => k + 1);
            setActiveTab('search');
          }}
        />
      ) : null}

      {activeTab === 'suppliers' ? (
        <SuppliersDocsDashboardPanel
          mode="suppliers_docs"
          overview={overview}
          onSaveSupplier={handleSaveSupplier}
          onSaveDoc={handleSaveDoc}
          onUpdateConfig={handleUpdateConfig}
          onOpenEnquiry={(id) => {
            setSelectedEnquiryId(id);
            setActiveTab('enquiries');
          }}
          onRerunSearch={(query, city) => {
            setSearchSeed({ productName: query, deliveryCity: city || 'Bhopal' });
            setSearchSeedKey((k) => k + 1);
            setActiveTab('search');
          }}
        />
      ) : null}

      {activeTab === 'dashboard' ? (
        <SuppliersDocsDashboardPanel
          mode="dashboard"
          overview={overview}
          onSaveSupplier={handleSaveSupplier}
          onSaveDoc={handleSaveDoc}
          onUpdateConfig={handleUpdateConfig}
          onOpenEnquiry={(id) => {
            setSelectedEnquiryId(id);
            setActiveTab('enquiries');
          }}
          onRerunSearch={(query, city) => {
            setSearchSeed({ productName: query, deliveryCity: city || 'Bhopal' });
            setSearchSeedKey((k) => k + 1);
            setActiveTab('search');
          }}
        />
      ) : null}
        </div>
      </div>

      <Modal
        open={scoreSheetOpen}
        onClose={() => setScoreSheetOpen(false)}
        title="Why this model?"
        subtitle="Free-Model Autopilot transparency sheet for Flux answers."
      >
        <div className="space-y-3 text-[12px]">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
              <div className="k-eyebrow">Cost Tier</div>
              <div className="mt-0.5 font-semibold text-[var(--k-cyan)]">
                {modelBadgeInfo?.badge?.costLabel ?? 'Free'} (zero silent paid usage)
              </div>
            </div>
            <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
              <div className="k-eyebrow">Provider / Role</div>
              <div className="mt-0.5 k-mono text-[11.5px] text-[var(--k-t1)]">
                {modelBadgeInfo?.badge ? `${modelBadgeInfo.badge.provider} · ${modelBadgeInfo.badge.role}` : 'Auto free router · fast'}
              </div>
            </div>
          </div>
          {modelBadgeInfo?.badge ? (
            <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[11px] text-[var(--k-t2)]">
              Active model: <span className="k-mono text-[var(--k-t1)]">{modelBadgeInfo.badge.modelId}</span>
              {modelBadgeInfo.badge.fallbackUsed ? ' · Fallback route active' : ' · Primary route'}
            </div>
          ) : (
            <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] px-3 py-2 text-[11px] text-[var(--k-t3)]">
              Discover free models and run the Golden-Set Check in Settings → Secrets Management → Model Autopilot to populate measured scores.
            </div>
          )}
          {modelBadgeInfo?.scoreBreakdown ? (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
                  <div className="k-eyebrow">Composite</div>
                  <div className="k-num text-[16px] font-bold text-[var(--k-cyan)]">{modelBadgeInfo.scoreBreakdown.composite}/100</div>
                </div>
                <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
                  <div className="k-eyebrow">Safety (40%)</div>
                  <div className="k-num text-[16px] font-bold text-[var(--k-t1)]">{modelBadgeInfo.scoreBreakdown.safetyFaithfulness}</div>
                </div>
                <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
                  <div className="k-eyebrow">Accuracy (30%)</div>
                  <div className="k-num text-[16px] font-bold text-[var(--k-t1)]">{modelBadgeInfo.scoreBreakdown.accuracy}</div>
                </div>
                <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
                  <div className="k-eyebrow">JSON/Tool (15%)</div>
                  <div className="k-num text-[16px] font-bold text-[var(--k-t1)]">{modelBadgeInfo.scoreBreakdown.jsonToolValidity}</div>
                </div>
                <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
                  <div className="k-eyebrow">Latency (10%)</div>
                  <div className="k-num text-[16px] font-bold text-[var(--k-t1)]">{modelBadgeInfo.scoreBreakdown.avgLatencyMs} ms</div>
                </div>
                <div className="rounded-lg border border-[var(--k-line)] bg-[var(--k-inset)] p-2.5">
                  <div className="k-eyebrow">Stability (5%)</div>
                  <div className="k-num text-[16px] font-bold text-[var(--k-t1)]">{modelBadgeInfo.scoreBreakdown.stabilityScore}</div>
                </div>
              </div>
              <div className="k-mono text-[10.5px] text-[var(--k-t3)]">
                Evaluated {new Date(modelBadgeInfo.scoreBreakdown.evaluatedAt).toLocaleString()}
                {modelBadgeInfo.scoreBreakdown.syntheticDataUsed ? ' · Synthetic golden-set harness' : ''}
              </div>
            </>
          ) : null}
        </div>
      </Modal>
    </div>
  );
};

export default FluxScreen;
