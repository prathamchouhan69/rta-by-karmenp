import { parseInput } from '../http/schemas.js';
import {
  sourcingSearchSchema,
  sourcingIdentifyImageSchema,
  sourcingConfigSchema,
  sourcingLandedCostSchema,
} from '../http/schemas.js';

function emptyComparison(links, notice, summary, recommendation, risk, nextAction) {
  return {
    aiConfigured: false,
    identifiedProduct: null,
    suppliers: [],
    alternatives: [],
    groundingSources: [],
    marketplaceLinks: links,
    comparison: {
      counts: { total: 0, india: 0, global: 0, confirmed: 0, estimatedOrOutdated: 0, unavailable: 0 },
      highlights: { lowestPrice: null, bestSpecMatch: null, fastestDelivery: null, bestLocalSupplier: null, bestBulkOrder: null, mostTrustedSupplier: null },
      groups: { confirmed: [], estimatedOrOutdated: [], unavailable: [] },
    },
    bulkOptimization: {
      available: false,
      targetQuantity: 1,
      reason: 'Verify at least one confirmed/estimated unit price quote to optimize bulk splits.',
      allocations: [],
      totalCost: null,
      estimatedSavings: null,
    },
    brief: {
      sections: {
        requirementUnderstood: '',
        searchSummary: summary,
        topSupplierOptions: [],
        priceAndSpecComparison: { lowestPrice: null, bestSpecMatch: null, fastestDelivery: null, bestLocalSupplier: null, bestBulkOrder: null, mostTrustedSupplier: null },
        recommendedOptionAndReason: recommendation,
        draftEnquiryMessage: '',
        missingInformationOrRisks: [risk],
        nextAction,
      },
      formattedText: '',
    },
    memoryMatches: [],
    notice,
  };
}

export function buildSourcingSearchRoutes(sourcing) {
  const R = (method, path, handler, opts) => [method, path, handler, opts];
  return [
    R('GET', '/v1/sourcing/overview', async () => sourcing.getOverview(), { permission: 'sourcing:read' }),

    R('POST', '/v1/sourcing/search', async ({ user, body }) => {
      const input = parseInput(sourcingSearchSchema, body);
      sourcing.recordSearch(input.productName || '', input.deliveryCity || '', input.scope || 'both', !!input.imageBase64, 0, user.id);
      const links = sourcing.generateMarketplaceLinks({
        query: input.productName || '',
        brand: input.brand || '',
        model: input.model || '',
        deliveryCity: input.deliveryCity || '',
      });
      const result = emptyComparison(
        links,
        'Demo mode: Marketplace links, repeat memory, landed cost calculator & enquiry pipeline work locally.',
        'Live web grounding requires server with live AI key. Use marketplace links below.',
        'Open IndiaMART or Justdial links to obtain live GST supplier quotations.',
        'Live web prices require connected server mode + AI key.',
        'Create a draft enquiry, verify supplier quotes, and explicitly approve before sending.',
      );
      result.bulkOptimization.targetQuantity = input.quantity || 1;
      return result;
    }, { permission: 'sourcing:read' }),

    R('POST', '/v1/sourcing/identify-image', async ({ user, body }) => {
      const input = parseInput(sourcingIdentifyImageSchema, body);
      sourcing.recordSearch(`Image: ${input.productName || 'visual match'}`, input.deliveryCity || '', input.scope || 'both', true, 0, user.id);
      const links = sourcing.generateMarketplaceLinks({ query: input.productName || '', deliveryCity: input.deliveryCity || '' });
      return emptyComparison(
        links,
        'Demo mode: Image identification not available without live AI model.',
        'Image identification requires live AI model. Use marketplace links below.',
        'Upload product photo to IndiaMART/Justdial or create enquiry manually.',
        'Visual search requires server-side AI model.',
        'Create enquiry manually using the product details you have.',
      );
    }, { permission: 'sourcing:read' }),

    R('POST', '/v1/sourcing/config', async ({ user, body }) => {
      const input = parseInput(sourcingConfigSchema, body);
      sourcing.setConfig(input, user.id, 'Updated sourcing configuration');
      return sourcing.config();
    }, { permission: 'sourcing:admin' }),

    R('POST', '/v1/sourcing/landed-cost', async ({ body }) => {
      const input = parseInput(sourcingLandedCostSchema, body);
      return sourcing.calculateLandedCost(input);
    }, { permission: 'sourcing:read' }),
  ];
}
