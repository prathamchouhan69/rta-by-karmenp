import React from 'react';
import {
  KARM_COLOR_TOKENS,
  KARM_COMPANY_PROFILE,
  amountInWordsINR,
  calculateDocumentTotals,
  evaluateDocumentSignals,
  formatIndianCurrency,
  formatIndianNumber,
  type ColorTokenKey,
  type DocumentEvaluation,
  type KarmCompanySettings,
  type KarmDocument,
  type TermsSection,
} from '@karm/shared';

interface Props {
  doc: KarmDocument;
  allDocs?: KarmDocument[];
  company?: KarmCompanySettings;
  scale?: number;
  pageIdPrefix?: string;
}

function tokenBadgeStyle(key: ColorTokenKey): React.CSSProperties {
  const t = KARM_COLOR_TOKENS[key];
  return {
    backgroundColor: t.hex,
    color: t.textOnBadgeHex,
    borderColor: t.borderHex,
  };
}

function noticeBoxStyle(tone: 'red' | 'amber' | 'midBlue'): React.CSSProperties {
  const t = KARM_COLOR_TOKENS[tone];
  return {
    backgroundColor: t.fillHex,
    borderColor: t.borderHex,
    borderLeftWidth: '4px',
    color: t.textOnFillHex,
  };
}

function estimateSectionWeight(sec: TermsSection): number {
  let weight = 3; // heading
  if (sec.intro) weight += 2;
  weight += sec.clauses.length * 2.2;
  if (sec.subgroups) {
    for (const sg of sec.subgroups) {
      weight += 2 + sg.clauses.length * 2.4;
    }
  }
  if (sec.callout) weight += 3;
  return weight;
}

function paginateAnnexureSections(sections: TermsSection[]): TermsSection[][] {
  if (sections.length === 0) return [];
  const pages: TermsSection[][] = [];
  let current: TermsSection[] = [];
  let currentWeight = 0;
  const MAX_WEIGHT_PER_PAGE = 32;

  for (const sec of sections) {
    const w = estimateSectionWeight(sec);
    if (current.length > 0 && currentWeight + w > MAX_WEIGHT_PER_PAGE) {
      pages.push(current);
      current = [sec];
      currentWeight = w;
    } else {
      current.push(sec);
      currentWeight += w;
    }
  }
  if (current.length > 0) pages.push(current);
  return pages;
}

const PageWatermark: React.FC<{ company: KarmCompanySettings }> = ({ company }) => (
  <div
    aria-hidden="true"
    style={{
      position: 'absolute',
      inset: 0,
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      pointerEvents: 'none',
      zIndex: 0,
      overflow: 'hidden',
    }}
  >
    <img
      src={company.watermarkLightBgUrl}
      alt=""
      style={{
        width: '430px',
        height: '430px',
        objectFit: 'contain',
        opacity: company.watermarkOpacity ?? 0.07,
      }}
    />
  </div>
);

const PageHeader: React.FC<{ company: KarmCompanySettings; compact?: boolean }> = ({ company, compact }) => (
  <header style={{ position: 'relative', zIndex: 1 }}>
    <div style={{ display: 'flex', alignItems: 'center', gap: '14px', paddingBottom: '8px' }}>
      {/* Locked clear space >= 1/4 logo height (52px * 0.25 = 13px) */}
      <div
        style={{
          padding: '10px',
          flexShrink: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <img
          src={company.logoLightBgUrl}
          alt="KARM Enterprises Logo"
          style={{
            height: compact ? '44px' : '52px',
            width: 'auto',
            objectFit: 'contain',
            display: 'block',
          }}
        />
      </div>
      <div>
        <div
          style={{
            fontSize: compact ? '19px' : '22px',
            fontWeight: 800,
            letterSpacing: '-0.02em',
            color: KARM_COLOR_TOKENS.deepNavy.hex,
            lineHeight: 1.1,
          }}
        >
          {company.legalName}
        </div>
        <div
          style={{
            fontSize: '9.5px',
            fontWeight: 700,
            letterSpacing: '0.03em',
            color: KARM_COLOR_TOKENS.navy.hex,
            marginTop: '3px',
          }}
        >
          {company.tagline}
        </div>
        <div
          style={{
            fontSize: '9px',
            color: KARM_COLOR_TOKENS.grey.hex,
            marginTop: '2px',
          }}
        >
          {company.registeredAddress}
        </div>
      </div>
    </div>

    {/* Navy Info Bar */}
    <div
      style={{
        backgroundColor: KARM_COLOR_TOKENS.navy.hex,
        color: '#FFFFFF',
        display: 'grid',
        gridTemplateColumns: '1.1fr 0.85fr 1.45fr 1fr',
        gap: '8px',
        padding: '7px 12px',
        borderRadius: '2px',
      }}
    >
      <div>
        <div style={{ fontSize: '7.5px', opacity: 0.78, letterSpacing: '0.06em' }}>GSTIN</div>
        <div style={{ fontSize: '9.5px', fontWeight: 700 }}>{company.gstin}</div>
      </div>
      <div>
        <div style={{ fontSize: '7.5px', opacity: 0.78, letterSpacing: '0.06em' }}>PAN</div>
        <div style={{ fontSize: '9.5px', fontWeight: 700 }}>{company.pan}</div>
      </div>
      <div>
        <div style={{ fontSize: '7.5px', opacity: 0.78, letterSpacing: '0.06em' }}>EMAIL</div>
        <div style={{ fontSize: '9.5px', fontWeight: 700 }}>{company.email}</div>
      </div>
      <div>
        <div style={{ fontSize: '7.5px', opacity: 0.78, letterSpacing: '0.06em' }}>PHONE</div>
        <div style={{ fontSize: '9.5px', fontWeight: 700 }}>{company.phone}</div>
        <div style={{ fontSize: '7.5px', opacity: 0.85 }}>{company.signatoryName}</div>
      </div>
    </div>
  </header>
);

const PageFooter: React.FC<{
  company: KarmCompanySettings;
  doc: KarmDocument;
  pageNumber: number;
  totalPages: number;
}> = ({ company, doc, pageNumber, totalPages }) => {
  const baseLine =
    doc.footerInfoLine ||
    `Ref: ${doc.documentNumber} · Date: ${doc.documentDate}${doc.validTill ? ` · Valid Till: ${doc.validTill}` : ''}`;

  return (
    <footer
      style={{
        position: 'relative',
        zIndex: 1,
        backgroundColor: KARM_COLOR_TOKENS.navy.hex,
        color: '#FFFFFF',
        padding: '7px 14px',
        textAlign: 'center',
        fontSize: '8.2px',
        lineHeight: 1.45,
        marginTop: '10px',
      }}
    >
      <div>
        {company.legalName} · {company.footerAddress} · GSTIN: {company.gstin}
      </div>
      <div>
        {company.phone} ({company.signatoryName}) · {company.email}
      </div>
      <div style={{ fontWeight: 600 }}>
        {baseLine} · Page {pageNumber} of {totalPages}
      </div>
    </footer>
  );
};

const BankDetailsBlock: React.FC<{
  company: KarmCompanySettings;
  doc: KarmDocument;
  compactRow?: boolean;
}> = ({ company, doc, compactRow }) => {
  if (compactRow) {
    return (
      <div
        style={{
          backgroundColor: KARM_COLOR_TOKENS.palePanel.hex,
          border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}`,
          padding: '8px 12px',
          fontSize: '9px',
          color: KARM_COLOR_TOKENS.deepNavy.hex,
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '16px',
        }}
      >
        <div>
          <div style={{ fontSize: '8px', fontWeight: 700, color: KARM_COLOR_TOKENS.navy.hex, marginBottom: '2px' }}>
            BANK DETAILS
          </div>
          <div>
            <strong>Account Name:</strong> {company.bankAccountName} &nbsp; <strong>A/c No.:</strong> {company.bankAccountNumber} &nbsp;{' '}
            <strong>Type:</strong> CAA
          </div>
          <div>
            <strong>IFSC:</strong> {company.bankIfsc} &nbsp; <strong>Branch:</strong> {company.bankNameBranch}, {company.bankBranchAddress}
          </div>
        </div>
        <div style={{ textAlign: 'right', minWidth: '170px' }}>
          <div style={{ fontSize: '8px', color: KARM_COLOR_TOKENS.grey.hex }}>For {company.legalName}</div>
          <div style={{ fontSize: '11px', fontWeight: 700, color: KARM_COLOR_TOKENS.deepNavy.hex, marginTop: '14px' }}>
            {company.signatoryName}
          </div>
          <div style={{ fontSize: '8px', color: KARM_COLOR_TOKENS.grey.hex }}>{company.signatoryRole}</div>
        </div>
      </div>
    );
  }

  return (
    <div style={{ marginTop: '8px' }}>
      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          fontSize: '8.8px',
          border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}`,
        }}
      >
        <tbody>
          <tr style={{ backgroundColor: KARM_COLOR_TOKENS.palePanel.hex, color: KARM_COLOR_TOKENS.grey.hex }}>
            <td style={{ padding: '4px 8px', fontWeight: 700, fontSize: '7.5px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
              ACCOUNT NAME
            </td>
            <td style={{ padding: '4px 8px', fontWeight: 700, fontSize: '7.5px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
              ACCOUNT NO. / TYPE
            </td>
            <td style={{ padding: '4px 8px', fontWeight: 700, fontSize: '7.5px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
              IFSC CODE
            </td>
            <td style={{ padding: '4px 8px', fontWeight: 700, fontSize: '7.5px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
              UPI / PHONEPE
            </td>
          </tr>
          <tr style={{ backgroundColor: '#FFFFFF', color: KARM_COLOR_TOKENS.deepNavy.hex, fontWeight: 700 }}>
            <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>{company.bankAccountName}</td>
            <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>{company.bankAccountNumber}</td>
            <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>{company.bankIfsc}</td>
            <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>{company.upiPhonePe}</td>
          </tr>
          <tr style={{ backgroundColor: KARM_COLOR_TOKENS.palePanel.hex, color: KARM_COLOR_TOKENS.grey.hex }}>
            <td style={{ padding: '4px 8px', fontWeight: 700, fontSize: '7.5px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
              BANK &amp; BRANCH
            </td>
            <td style={{ padding: '4px 8px', fontWeight: 700, fontSize: '7.5px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
              BRANCH ADDRESS
            </td>
            <td style={{ padding: '4px 8px', fontWeight: 700, fontSize: '7.5px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
              ACCOUNT TYPE
            </td>
            <td style={{ padding: '4px 8px', fontWeight: 700, fontSize: '7.5px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
              GSTIN
            </td>
          </tr>
          <tr style={{ backgroundColor: '#FFFFFF', color: KARM_COLOR_TOKENS.deepNavy.hex, fontWeight: 700 }}>
            <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
              {doc.bankBranchPending ? 'To be shared on confirmation' : company.bankNameBranch}
            </td>
            <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
              {company.bankBranchAddress}
            </td>
            <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
              {company.bankAccountType}
            </td>
            <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
              {company.gstin}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
};

const SignatureBlock: React.FC<{
  company: KarmCompanySettings;
  doc: KarmDocument;
  clientLabel?: string;
}> = ({ company, doc, clientLabel }) => (
  <div
    style={{
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'flex-end',
      marginTop: '14px',
      paddingTop: '8px',
      fontSize: '9px',
      color: KARM_COLOR_TOKENS.grey.hex,
    }}
  >
    <div>
      <div style={{ borderTop: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}`, width: '210px', paddingTop: '4px' }}>
        {clientLabel || "Receiver's Name, Signature & Stamp"}
      </div>
      <div style={{ marginTop: '4px' }}>Date: ____________________</div>
    </div>
    <div style={{ textAlign: 'right' }}>
      <div>For {company.legalName}</div>
      <div style={{ fontSize: '11.5px', fontWeight: 800, color: KARM_COLOR_TOKENS.deepNavy.hex, marginTop: '16px' }}>
        {company.signatoryName}
      </div>
      <div>{company.signatoryRole}</div>
      {doc.documentType === 'Quotation' && doc.termsLayout === 'compact_inline_then_page2' ? (
        <div style={{ fontSize: '8px' }}>GSTIN: {company.gstin}</div>
      ) : null}
    </div>
  </div>
);

const TermsSectionView: React.FC<{ sec: TermsSection; compact?: boolean }> = ({ sec, compact }) => (
  <div
    style={{
      border: compact ? `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` : 'none',
      backgroundColor: compact ? '#FFFFFF' : 'transparent',
      padding: compact ? '7px 10px' : '3px 0',
      marginBottom: compact ? '0' : '7px',
      fontSize: compact ? '8.5px' : '9px',
      lineHeight: 1.42,
      color: KARM_COLOR_TOKENS.deepNavy.hex,
    }}
  >
    <div style={{ fontWeight: 700, fontSize: compact ? '9.2px' : '10px', color: KARM_COLOR_TOKENS.navy.hex, marginBottom: '3px' }}>
      {sec.number}. {sec.title}
    </div>
    {sec.intro ? <p style={{ margin: '0 0 4px 0', color: KARM_COLOR_TOKENS.deepNavy.hex }}>{sec.intro}</p> : null}
    {sec.subgroups?.map((sg) => (
      <div key={sg.id} style={{ marginBottom: '4px' }}>
        <div style={{ fontWeight: 700, fontSize: '9px', color: KARM_COLOR_TOKENS.deepNavy.hex, marginBottom: '2px' }}>
          {sg.heading}
        </div>
        <ul style={{ margin: '0 0 2px 15px', padding: 0, listStyleType: 'disc' }}>
          {sg.clauses.map((c) => (
            <li key={c.id} style={{ marginBottom: '2px' }}>
              {c.lead ? <strong>{c.lead} </strong> : null}
              <span>{c.text}</span>
            </li>
          ))}
        </ul>
      </div>
    ))}
    {sec.clauses.length > 0 ? (
      <ul style={{ margin: '0 0 2px 14px', padding: 0, listStyleType: 'disc' }}>
        {sec.clauses.map((c) => (
          <li key={c.id} style={{ marginBottom: '2px' }}>
            {c.lead ? <strong>{c.lead} </strong> : null}
            <span>{c.text}</span>
          </li>
        ))}
      </ul>
    ) : null}
    {sec.callout ? (
      <div
        style={{
          ...noticeBoxStyle(sec.callout.tone === 'amber' ? 'amber' : 'midBlue'),
          padding: '5px 8px',
          marginTop: '4px',
          fontSize: '8.4px',
          borderRadius: '2px',
          borderStyle: 'solid',
          borderWidth: '1px',
          borderLeftWidth: '4px',
        }}
      >
        <strong>{sec.callout.label}</strong> {sec.callout.text}
      </div>
    ) : null}
  </div>
);

export const KarmDocumentRenderer: React.FC<Props> = ({
  doc,
  allDocs = [],
  company = KARM_COMPANY_PROFILE,
  scale = 1,
  pageIdPrefix = 'karm-a4',
}) => {
  const totals = calculateDocumentTotals(doc.lines, doc.taxMode);
  const evaluation: DocumentEvaluation = evaluateDocumentSignals(doc, allDocs);
  const sym = doc.currencyDisplaySymbol ?? '₹';
  const wordsPrefix = doc.wordsCurrencyPrefix ?? 'Rupees';
  const isChallan = doc.showRateColumns === false || doc.documentType === 'Delivery Challan';
  const showHsnColumn = !isChallan && (doc.documentType === 'Tax Invoice' || totals.lines.some((l) => Boolean(l.hsn && l.hsn.trim().length > 0)));

  // Determine multi-page structure
  let page1InlineSections: TermsSection[] = [];
  let continuationSections: TermsSection[] = [];
  let annexurePages: TermsSection[][] = [];

  if (doc.termsLayout === 'compact_inline_then_page2') {
    page1InlineSections = doc.termsSections.slice(0, 2);
    continuationSections = doc.termsSections.slice(2);
    if (continuationSections.length > 0) {
      annexurePages = paginateAnnexureSections(continuationSections);
    }
  } else if (doc.termsLayout === 'summary_then_annexure' && doc.termsSections.length > 0) {
    annexurePages = paginateAnnexureSections(doc.termsSections);
  }

  const totalPages = 1 + annexurePages.length;
  const titleText = doc.titleOverride || doc.documentType.toUpperCase();

  const pageShellStyle: React.CSSProperties = {
    width: '210mm',
    minHeight: '297mm',
    backgroundColor: '#FFFFFF',
    color: KARM_COLOR_TOKENS.deepNavy.hex,
    fontFamily: "'Plus Jakarta Sans', 'Noto Sans', 'Noto Sans Devanagari', 'Segoe UI', Arial, sans-serif",
    padding: '10mm 11mm 8mm 11mm',
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    justifyContent: 'space-between',
    boxSizing: 'border-box',
    boxShadow: '0 10px 35px rgba(15, 23, 42, 0.25)',
    overflow: 'hidden',
    pageBreakAfter: 'always',
  };

  return (
    <div
      className="karm-document-pages-wrapper"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '18px',
        transform: scale !== 1 ? `scale(${scale})` : undefined,
        transformOrigin: 'top center',
      }}
    >
      {/* =========================== PAGE 1 =========================== */}
      <article id={`${pageIdPrefix}-page-1`} className="karm-a4-page" style={pageShellStyle}>
        <PageWatermark company={company} />

        <div style={{ position: 'relative', zIndex: 1 }}>
          <PageHeader company={company} />

          {/* 3. Title Row with Status Tags */}
          <section
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-start',
              gap: '12px',
              marginTop: '10px',
              paddingBottom: '6px',
              borderBottom: `1.5px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}`,
            }}
          >
            <div>
              <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px', flexWrap: 'wrap' }}>
                <h1
                  style={{
                    margin: 0,
                    fontSize: '21px',
                    fontWeight: 800,
                    letterSpacing: '-0.02em',
                    color: KARM_COLOR_TOKENS.deepNavy.hex,
                  }}
                >
                  {titleText}
                </h1>
                {doc.titleQualifier ? (
                  <span style={{ fontSize: '12px', fontWeight: 700, color: KARM_COLOR_TOKENS.navy.hex }}>
                    {doc.titleQualifier}
                  </span>
                ) : null}
              </div>
              <div
                style={{
                  fontSize: '9.5px',
                  fontStyle: 'italic',
                  color: KARM_COLOR_TOKENS.grey.hex,
                  marginTop: '2px',
                }}
              >
                {doc.subtitle}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '4px', maxWidth: '250px' }}>
              {evaluation.tags.map((tag, idx) => (
                <span
                  key={`${tag.label}-${idx}`}
                  style={{
                    ...tokenBadgeStyle(tag.tokenKey),
                    fontSize: '8.5px',
                    fontWeight: 700,
                    padding: '4px 10px',
                    letterSpacing: '0.03em',
                    borderRadius: '2px',
                    border: '1px solid transparent',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {tag.tokenKey === 'red' || tag.tokenKey === 'amber' || tag.tokenKey === 'teal'
                    ? `${tag.icon} `
                    : ''}
                  {tag.label}
                </span>
              ))}
            </div>
          </section>

          {/* Optional Urgent / Attention Notice Box */}
          {doc.noticeBox ? (
            <section
              style={{
                ...noticeBoxStyle(doc.noticeBox.tone),
                borderStyle: 'solid',
                borderWidth: '1px',
                borderLeftWidth: '4px',
                padding: '7px 11px',
                marginTop: '8px',
                fontSize: '9px',
                lineHeight: 1.42,
              }}
            >
              <div style={{ fontWeight: 800, marginBottom: '2px' }}>{doc.noticeBox.title}</div>
              <div>{doc.noticeBox.body}</div>
            </section>
          ) : null}

          {/* Automatic Alert Banner if Expired / Overdue / Duplicate Issue Block */}
          {!doc.noticeBox && (evaluation.isExpired || evaluation.isOverdue || evaluation.blockingErrors.length > 0) ? (
            <section
              style={{
                ...noticeBoxStyle('red'),
                borderStyle: 'solid',
                borderWidth: '1px',
                borderLeftWidth: '4px',
                padding: '6px 10px',
                marginTop: '8px',
                fontSize: '8.8px',
              }}
            >
              <strong>⚠ ATTENTION REQUIRED: </strong>
              {[
                evaluation.isExpired ? `Validity expired on ${doc.validTill}.` : null,
                evaluation.isOverdue ? `Invoice payment overdue since ${doc.dueDate}.` : null,
                ...evaluation.blockingErrors,
              ]
                .filter(Boolean)
                .join(' · ')}
            </section>
          ) : null}

          {/* 4. Parties (Bill To & Ship To / Site) */}
          <section
            style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: '10px',
              marginTop: '8px',
            }}
          >
            <div
              style={{
                backgroundColor: KARM_COLOR_TOKENS.palePanel.hex,
                border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}`,
                padding: '7px 10px',
                fontSize: '8.8px',
                lineHeight: 1.4,
              }}
            >
              <div style={{ fontSize: '7.5px', fontWeight: 700, color: KARM_COLOR_TOKENS.grey.hex, letterSpacing: '0.06em' }}>
                BILL TO
              </div>
              <div style={{ fontSize: '10.5px', fontWeight: 800, color: KARM_COLOR_TOKENS.deepNavy.hex, marginTop: '2px' }}>
                {doc.billTo.name}
              </div>
              {doc.billTo.kindAttn ? <div>Kind Attn: {doc.billTo.kindAttn}</div> : null}
              {doc.billTo.addressLines.map((l, i) => (
                <div key={i}>{l}</div>
              ))}
              {doc.billTo.gstin || doc.billTo.pan ? (
                <div style={{ marginTop: '2px', fontWeight: 600 }}>
                  {doc.billTo.gstin ? `GSTIN: ${doc.billTo.gstin}` : ''}
                  {doc.billTo.gstin && doc.billTo.pan ? ' · ' : ''}
                  {doc.billTo.pan ? `PAN: ${doc.billTo.pan}` : ''}
                </div>
              ) : null}
              {doc.billTo.siteContact ? <div>{doc.billTo.siteContact}</div> : null}
            </div>

            <div
              style={{
                backgroundColor: KARM_COLOR_TOKENS.palePanel.hex,
                border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}`,
                padding: '7px 10px',
                fontSize: '8.8px',
                lineHeight: 1.4,
              }}
            >
              <div style={{ fontSize: '7.5px', fontWeight: 700, color: KARM_COLOR_TOKENS.grey.hex, letterSpacing: '0.06em' }}>
                SHIP TO / SITE
              </div>
              <div style={{ fontSize: '10.5px', fontWeight: 800, color: KARM_COLOR_TOKENS.deepNavy.hex, marginTop: '2px' }}>
                {doc.shipTo.name}
              </div>
              {doc.shipTo.addressLines.map((l, i) => (
                <div key={i}>{l}</div>
              ))}
              {doc.shipTo.siteContact ? <div style={{ marginTop: '2px' }}>Site Contact: {doc.shipTo.siteContact}</div> : null}
              {doc.shipTo.vendorCode ? <div>Vendor Code: {doc.shipTo.vendorCode}</div> : null}
            </div>
          </section>

          {/* 5. Reference Grid */}
          <section style={{ marginTop: '8px' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '8.8px',
                border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}`,
              }}
            >
              <tbody>
                <tr style={{ backgroundColor: KARM_COLOR_TOKENS.palePanel.hex }}>
                  <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
                    <div style={{ fontSize: '7.2px', color: KARM_COLOR_TOKENS.grey.hex, fontWeight: 700 }}>
                      {doc.documentType === 'Tax Invoice'
                        ? 'INVOICE NO.'
                        : doc.documentType === 'Delivery Challan'
                          ? 'DC NO.'
                          : doc.documentType === 'Quotation'
                            ? 'QUOTATION NO.'
                            : 'DOCUMENT NO.'}
                    </div>
                    <div style={{ fontWeight: 800, color: KARM_COLOR_TOKENS.deepNavy.hex }}>{doc.documentNumber}</div>
                  </td>
                  <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
                    <div style={{ fontSize: '7.2px', color: KARM_COLOR_TOKENS.grey.hex, fontWeight: 700 }}>DATE</div>
                    <div style={{ fontWeight: 800 }}>{doc.documentDate}</div>
                  </td>
                  <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
                    <div style={{ fontSize: '7.2px', color: KARM_COLOR_TOKENS.grey.hex, fontWeight: 700 }}>
                      {doc.validTill || doc.validityLabel ? 'VALIDITY / VALID TILL' : doc.poNumber ? 'PO NO. / DATE' : 'PREPARED BY'}
                    </div>
                    <div style={{ fontWeight: 800 }}>
                      {doc.validityLabel
                        ? doc.validityLabel
                        : doc.validTill
                          ? doc.validTill
                          : doc.poNumber
                            ? `${doc.poNumber}${doc.poDate ? ` · ${doc.poDate}` : ''}`
                            : doc.preparedBy}
                    </div>
                  </td>
                  <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
                    <div style={{ fontSize: '7.2px', color: KARM_COLOR_TOKENS.grey.hex, fontWeight: 700 }}>
                      {doc.challanRef ? 'DELIVERY CHALLAN' : doc.modeVehicleNo ? 'MODE / VEHICLE NO.' : 'PLACE OF SUPPLY'}
                    </div>
                    <div style={{ fontWeight: 800 }}>{doc.challanRef || doc.modeVehicleNo || doc.placeOfSupply}</div>
                  </td>
                </tr>
                <tr style={{ backgroundColor: '#FFFFFF' }}>
                  <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
                    <div style={{ fontSize: '7.2px', color: KARM_COLOR_TOKENS.grey.hex, fontWeight: 700 }}>
                      {doc.quotationRef ? 'QUOTATION REF.' : 'PREPARED BY'}
                    </div>
                    <div style={{ fontWeight: 700 }}>{doc.quotationRef || doc.preparedBy}</div>
                  </td>
                  <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
                    <div style={{ fontSize: '7.2px', color: KARM_COLOR_TOKENS.grey.hex, fontWeight: 700 }}>
                      {doc.shipTo.siteContact && doc.paymentSummaryLabel ? 'SITE CONTACT' : 'PLACE OF SUPPLY'}
                    </div>
                    <div style={{ fontWeight: 700 }}>
                      {doc.shipTo.siteContact && doc.paymentSummaryLabel ? doc.shipTo.siteContact : doc.placeOfSupply}
                    </div>
                  </td>
                  <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
                    <div style={{ fontSize: '7.2px', color: KARM_COLOR_TOKENS.grey.hex, fontWeight: 700 }}>
                      {doc.paymentSummaryLabel ? 'PAYMENT' : 'PREPARED BY'}
                    </div>
                    <div style={{ fontWeight: 700 }}>{doc.paymentSummaryLabel || doc.preparedBy}</div>
                  </td>
                  <td style={{ padding: '5px 8px', border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}` }}>
                    <div style={{ fontSize: '7.2px', color: KARM_COLOR_TOKENS.grey.hex, fontWeight: 700 }}>
                      {doc.rateUnitLabel ? 'RATE UNIT' : doc.basisLabel ? 'BASIS' : 'REVERSE CHARGE'}
                    </div>
                    <div style={{ fontWeight: 700 }}>{doc.rateUnitLabel || doc.basisLabel || doc.reverseCharge || 'No'}</div>
                  </td>
                </tr>
              </tbody>
            </table>
          </section>

          {/* Optional Subject & Scope of Supply */}
          {doc.subject ? (
            <section
              style={{
                marginTop: '6px',
                padding: '5px 8px',
                border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}`,
                backgroundColor: '#FFFFFF',
                fontSize: '8.7px',
              }}
            >
              <strong>Subject:</strong> {doc.subject}
              {doc.salutation ? <div style={{ marginTop: '3px' }}>{doc.salutation}</div> : null}
            </section>
          ) : null}
          {doc.scopeOfSupply ? (
            <section
              style={{
                marginTop: '4px',
                padding: '5px 8px',
                border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}`,
                backgroundColor: KARM_COLOR_TOKENS.palePanel.hex,
                fontSize: '8.6px',
              }}
            >
              <strong>Scope of Supply:</strong> {doc.scopeOfSupply}
            </section>
          ) : null}

          {/* 6. Item Table */}
          <section style={{ marginTop: '8px' }}>
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '8.8px',
                border: `1px solid ${KARM_COLOR_TOKENS.lightBlue.borderHex}`,
              }}
            >
              <thead>
                <tr style={{ backgroundColor: KARM_COLOR_TOKENS.lightBlue.hex, color: KARM_COLOR_TOKENS.deepNavy.hex }}>
                  <th style={{ padding: '6px 6px', textAlign: 'left', width: '24px' }}>#</th>
                  <th style={{ padding: '6px 6px', textAlign: 'left' }}>ITEM / DESCRIPTION</th>
                  {showHsnColumn ? <th style={{ padding: '6px 6px', textAlign: 'left', width: '62px' }}>HSN</th> : null}
                  {doc.showSizeColumn ? <th style={{ padding: '6px 6px', textAlign: 'left', width: '92px' }}>SIZE</th> : null}
                  <th style={{ padding: '6px 6px', textAlign: 'right', width: '64px' }}>QTY</th>
                  {!isChallan ? (
                    <>
                      <th style={{ padding: '6px 6px', textAlign: 'right', width: '76px' }}>RATE ({sym.trim()})</th>
                      <th style={{ padding: '6px 6px', textAlign: 'right', width: '82px' }}>AMOUNT ({sym.trim()})</th>
                      <th style={{ padding: '6px 6px', textAlign: 'center', width: '48px' }}>GST %</th>
                    </>
                  ) : null}
                </tr>
              </thead>
              <tbody>
                {totals.lines.map((line, index) => (
                  <React.Fragment key={line.id}>
                    <tr
                      style={{
                        backgroundColor: index % 2 === 1 ? KARM_COLOR_TOKENS.palePanel.hex : '#FFFFFF',
                        borderBottom: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}`,
                        verticalAlign: 'top',
                      }}
                    >
                      <td style={{ padding: '6px 6px', fontWeight: 700 }}>{index + 1}</td>
                      <td style={{ padding: '6px 6px' }}>
                        <div style={{ fontWeight: 700, color: KARM_COLOR_TOKENS.deepNavy.hex }}>{line.description}</div>
                        {line.subDescription ? (
                          <div style={{ fontSize: '8px', color: KARM_COLOR_TOKENS.grey.hex, whiteSpace: 'pre-line', marginTop: '1px' }}>
                            {line.subDescription}
                          </div>
                        ) : null}
                        {line.brandNote ? (
                          <span
                            style={{
                              display: 'inline-block',
                              marginTop: '3px',
                              padding: '1px 6px',
                              fontSize: '7.5px',
                              fontWeight: 600,
                              backgroundColor: KARM_COLOR_TOKENS.palePanel.hex,
                              border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}`,
                            }}
                          >
                            {line.brandNote}
                          </span>
                        ) : null}
                      </td>
                      {showHsnColumn ? (
                        <td style={{ padding: '6px 6px', fontSize: '8.3px' }}>
                          <div>{line.hsn || '—'}</div>
                          {(doc.documentType === 'Tax Invoice' || Boolean(line.hsn && line.hsn.trim())) && !line.hsnCheck.verified ? (
                            <span
                              style={{
                                display: 'inline-block',
                                marginTop: '2px',
                                padding: '1px 4px',
                                fontSize: '7px',
                                fontWeight: 700,
                                backgroundColor: KARM_COLOR_TOKENS.amber.fillHex,
                                color: KARM_COLOR_TOKENS.amber.textOnFillHex,
                                border: `1px solid ${KARM_COLOR_TOKENS.amber.borderHex}`,
                              }}
                            >
                              ! UNCERTAIN
                            </span>
                          ) : null}
                        </td>
                      ) : null}
                      {doc.showSizeColumn ? <td style={{ padding: '6px 6px', fontSize: '8.3px' }}>{line.size || '—'}</td> : null}
                      <td style={{ padding: '6px 6px', textAlign: 'right', fontWeight: 700 }}>
                        {isChallan ? formatIndianNumber(line.quantity, 2) : formatIndianNumber(line.quantity, Number.isInteger(line.quantity) ? 0 : 2)}
                      </td>
                      {!isChallan ? (
                        <>
                          <td style={{ padding: '6px 6px', textAlign: 'right' }}>{formatIndianNumber(line.rate, 2)}</td>
                          <td style={{ padding: '6px 6px', textAlign: 'right', fontWeight: 700 }}>
                            {formatIndianNumber(line.lineTaxable, 2)}
                          </td>
                          <td style={{ padding: '6px 6px', textAlign: 'center', fontSize: '8px' }}>
                            {line.gstPercent}%
                            {doc.taxMode === 'cgst_sgst' && line.gstPercent > 0 ? (
                              <div style={{ color: KARM_COLOR_TOKENS.grey.hex }}>
                                ({line.gstPercent / 2}+{line.gstPercent / 2})
                              </div>
                            ) : null}
                          </td>
                        </>
                      ) : null}
                    </tr>
                    {doc.inlineRowCallout && doc.inlineRowCallout.afterLineIndex === index ? (
                      <tr>
                        <td colSpan={doc.showSizeColumn ? 5 : 4} style={{ padding: '4px 6px' }}>
                          <div
                            style={{
                              ...noticeBoxStyle('midBlue'),
                              borderStyle: 'solid',
                              borderWidth: '1px',
                              borderLeftWidth: '4px',
                              padding: '5px 8px',
                              fontSize: '8.3px',
                            }}
                          >
                            <strong>{doc.inlineRowCallout.title}</strong> {doc.inlineRowCallout.body}
                          </div>
                        </td>
                      </tr>
                    ) : null}
                  </React.Fragment>
                ))}
              </tbody>
            </table>

            {/* Totals Block */}
            {isChallan ? (
              <div
                style={{
                  backgroundColor: KARM_COLOR_TOKENS.navy.hex,
                  color: '#FFFFFF',
                  display: 'flex',
                  justifyContent: 'flex-end',
                  gap: '24px',
                  padding: '6px 12px',
                  fontSize: '10px',
                  fontWeight: 800,
                }}
              >
                <span>Total Qty Delivered</span>
                <span>{formatIndianNumber(totals.totalQty, 0)} Nos</span>
              </div>
            ) : (
              <div style={{ marginTop: '4px' }}>
                <div
                  style={{
                    backgroundColor: KARM_COLOR_TOKENS.navy.hex,
                    color: '#FFFFFF',
                    fontSize: '9px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 12px', borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
                    <span>Total Qty</span>
                    <strong>{formatIndianNumber(totals.totalQty, Number.isInteger(totals.totalQty) ? 0 : 2)} {totals.lines[0]?.unit || 'Nos'}</strong>
                  </div>
                  {totals.totalAreaSqFt > 0 ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 12px', borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
                      <span>Total Area</span>
                      <strong>{formatIndianNumber(totals.totalAreaSqFt, 2)} Sq Ft</strong>
                    </div>
                  ) : null}
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 12px', borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
                    <span>Taxable Value / Sub Total (Excl. GST)</span>
                    <strong>{formatIndianCurrency(totals.subtotal, sym)}</strong>
                  </div>
                  {doc.taxMode === 'cgst_sgst' ? (
                    <>
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 12px', borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
                        <span>CGST @ {totals.primaryGstPercent / 2}%</span>
                        <strong>{formatIndianCurrency(totals.cgstTotal, sym)}</strong>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 12px' }}>
                        <span>SGST @ {totals.primaryGstPercent / 2}%</span>
                        <strong>{formatIndianCurrency(totals.sgstTotal, sym)}</strong>
                      </div>
                    </>
                  ) : doc.taxMode === 'igst' ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 12px' }}>
                      <span>IGST @ {totals.primaryGstPercent}%</span>
                      <strong>{formatIndianCurrency(totals.igstTotal, sym)}</strong>
                    </div>
                  ) : null}
                </div>
                <div
                  style={{
                    backgroundColor: KARM_COLOR_TOKENS.deepNavy.hex,
                    color: '#FFFFFF',
                    display: 'flex',
                    justifyContent: 'space-between',
                    padding: '6px 12px',
                    fontSize: '11.5px',
                    fontWeight: 800,
                  }}
                >
                  <span>GRAND TOTAL (Incl. GST)</span>
                  <span>{formatIndianCurrency(totals.grandTotal, sym)}</span>
                </div>
                <div style={{ marginTop: '5px', fontSize: '8.8px', fontWeight: 700, color: KARM_COLOR_TOKENS.deepNavy.hex }}>
                  Amount in Words: {amountInWordsINR(totals.grandTotal, wordsPrefix, wordsPrefix === 'Rupees')}
                </div>
              </div>
            )}
          </section>

          {/* 7. Bank Details on Page 1 (for Invoices & summary_then_annexure Quotations) */}
          {doc.includeBankDetails && doc.termsLayout !== 'compact_inline_then_page2' && doc.termsLayout !== 'summary_then_annexure' ? (
            <BankDetailsBlock company={company} doc={doc} />
          ) : null}

          {/* Summary T&C box on Page 1 (for Paver Quotation KE-CM-QT-260054 style) */}
          {doc.termsLayout === 'summary_then_annexure' && doc.termsSummaryRows && doc.termsSummaryRows.length > 0 ? (
            <section
              style={{
                marginTop: '8px',
                backgroundColor: KARM_COLOR_TOKENS.palePanel.hex,
                border: `1px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}`,
                padding: '7px 10px',
                fontSize: '8.5px',
                lineHeight: 1.4,
              }}
            >
              <div style={{ fontWeight: 800, fontSize: '9.5px', color: KARM_COLOR_TOKENS.deepNavy.hex, marginBottom: '4px' }}>
                Terms &amp; Conditions (Summary)
              </div>
              {doc.termsSummaryRows.map((row, idx) => (
                <div key={idx} style={{ display: 'grid', gridTemplateColumns: '76px 1fr', gap: '8px', marginBottom: '2px' }}>
                  <span style={{ fontWeight: 700, color: KARM_COLOR_TOKENS.midBlue.hex }}>{row.label}</span>
                  <span>{row.text}</span>
                </div>
              ))}
            </section>
          ) : null}

          {doc.includeBankDetails && doc.termsLayout === 'summary_then_annexure' ? (
            <div style={{ marginTop: '8px' }}>
              <BankDetailsBlock company={company} doc={doc} compactRow />
              <SignatureBlock
                company={company}
                doc={doc}
                {...(doc.clientSignatoryLabel ? { clientLabel: doc.clientSignatoryLabel } : {})}
              />
            </div>
          ) : null}

          {/* Notes Section */}
          {doc.notes.length > 0 ? (
            <section style={{ marginTop: '8px', fontSize: '8.5px', lineHeight: 1.42 }}>
              <div style={{ fontWeight: 800, fontSize: '9.5px', color: KARM_COLOR_TOKENS.deepNavy.hex, marginBottom: '3px' }}>
                Notes / Terms
              </div>
              <ul style={{ margin: '0 0 0 14px', padding: 0, color: KARM_COLOR_TOKENS.grey.hex }}>
                {doc.notes.map((n, i) => (
                  <li key={i} style={{ marginBottom: '1.5px' }}>
                    {n}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {/* Compact T&C 1-2 on Page 1 (for 2-page Quotation style) */}
          {doc.termsLayout === 'compact_inline_then_page2' && page1InlineSections.length > 0 ? (
            <section style={{ marginTop: '8px' }}>
              <div
                style={{
                  backgroundColor: KARM_COLOR_TOKENS.navy.hex,
                  color: '#FFFFFF',
                  fontSize: '9.5px',
                  fontWeight: 800,
                  padding: '5px 10px',
                }}
              >
                TERMS &amp; CONDITIONS
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', marginTop: '6px' }}>
                {page1InlineSections.map((sec) => (
                  <TermsSectionView key={sec.id} sec={sec} compact />
                ))}
              </div>
            </section>
          ) : null}

          {/* Signature Block on Page 1 for single-page Invoices / Challans */}
          {doc.termsLayout === 'notes_only' ? (
            <SignatureBlock
              company={company}
              doc={doc}
              {...(doc.clientSignatoryLabel ? { clientLabel: doc.clientSignatoryLabel } : {})}
            />
          ) : null}
        </div>

        <PageFooter company={company} doc={doc} pageNumber={1} totalPages={totalPages} />
      </article>

      {/* ======================= ANNEXURE / CONTINUATION PAGES ======================= */}
      {annexurePages.map((pageSections, idx) => {
        const pageNo = idx + 2;
        const isLastPage = pageNo === totalPages;

        return (
          <article key={`annex-${pageNo}`} id={`${pageIdPrefix}-page-${pageNo}`} className="karm-a4-page" style={pageShellStyle}>
            <PageWatermark company={company} />

            <div style={{ position: 'relative', zIndex: 1 }}>
              <PageHeader company={company} compact />

              <section
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'baseline',
                  marginTop: '10px',
                  paddingBottom: '5px',
                  borderBottom: `1.5px solid ${KARM_COLOR_TOKENS.palePanel.borderHex}`,
                }}
              >
                <div>
                  <h2 style={{ margin: 0, fontSize: '15px', fontWeight: 800, color: KARM_COLOR_TOKENS.deepNavy.hex }}>
                    {doc.termsLayout === 'summary_then_annexure'
                      ? 'TERMS & CONDITIONS'
                      : `${doc.documentType.toUpperCase()} ${doc.documentNumber} (continued)`}
                  </h2>
                  {doc.termsLayout === 'summary_then_annexure' && idx === 0 ? (
                    <div style={{ fontSize: '8.4px', color: KARM_COLOR_TOKENS.grey.hex, marginTop: '2px' }}>
                      Annexure to {doc.documentType} No. {doc.documentNumber} · Date: {doc.documentDate} · Buyer: {doc.billTo.name}
                      {doc.shipTo.vendorCode ? ` (Vendor Code ${doc.shipTo.vendorCode})` : ''}
                    </div>
                  ) : null}
                </div>
                <div style={{ fontSize: '8.5px', color: KARM_COLOR_TOKENS.grey.hex }}>
                  {doc.billTo.name} · {doc.shipTo.name}
                </div>
              </section>

              {idx === 0 && doc.termsIntro ? (
                <p style={{ margin: '8px 0 6px 0', fontSize: '9px', lineHeight: 1.45, color: KARM_COLOR_TOKENS.deepNavy.hex }}>
                  {doc.termsIntro}
                </p>
              ) : null}

              <section
                style={{
                  marginTop: '8px',
                  display: doc.termsLayout === 'compact_inline_then_page2' ? 'grid' : 'block',
                  gridTemplateColumns: doc.termsLayout === 'compact_inline_then_page2' ? '1fr 1fr' : undefined,
                  gap: doc.termsLayout === 'compact_inline_then_page2' ? '8px' : undefined,
                }}
              >
                {pageSections.map((sec) => (
                  <TermsSectionView
                    key={sec.id}
                    sec={sec}
                    compact={doc.termsLayout === 'compact_inline_then_page2'}
                  />
                ))}
              </section>

              {isLastPage && doc.termsLayout === 'compact_inline_then_page2' && doc.includeBankDetails ? (
                <section style={{ marginTop: '10px' }}>
                  <div style={{ fontWeight: 800, fontSize: '9.5px', color: KARM_COLOR_TOKENS.deepNavy.hex, marginBottom: '4px' }}>
                    BANK DETAILS - {company.legalName}
                  </div>
                  <BankDetailsBlock company={company} doc={doc} />
                </section>
              ) : null}

              {isLastPage && doc.acceptanceWording ? (
                <section style={{ marginTop: '10px', fontSize: '8.8px', lineHeight: 1.45, color: KARM_COLOR_TOKENS.deepNavy.hex }}>
                  <p style={{ margin: '0 0 6px 0' }}>
                    <strong>Acceptance of {doc.documentType}:</strong> {doc.acceptanceWording}
                  </p>
                  {doc.certifyWording ? <p style={{ margin: 0, color: KARM_COLOR_TOKENS.grey.hex }}>{doc.certifyWording}</p> : null}
                </section>
              ) : null}

              {isLastPage && doc.termsClosingNote ? (
                <p style={{ margin: '10px 0 4px 0', fontSize: '9px', color: KARM_COLOR_TOKENS.deepNavy.hex }}>
                  {doc.termsClosingNote}
                </p>
              ) : null}

              {isLastPage ? (
                <SignatureBlock
                  company={company}
                  doc={doc}
                  {...(doc.clientSignatoryLabel ? { clientLabel: doc.clientSignatoryLabel } : {})}
                />
              ) : null}

              {isLastPage && doc.footerExtraNote ? (
                <div
                  style={{
                    ...noticeBoxStyle('midBlue'),
                    borderStyle: 'solid',
                    borderWidth: '1px',
                    borderLeftWidth: '4px',
                    padding: '6px 10px',
                    marginTop: '10px',
                    fontSize: '8.4px',
                  }}
                >
                  <strong>ℹ </strong>
                  {doc.footerExtraNote}
                </div>
              ) : null}
            </div>

            <PageFooter company={company} doc={doc} pageNumber={pageNo} totalPages={totalPages} />
          </article>
        );
      })}
    </div>
  );
};
