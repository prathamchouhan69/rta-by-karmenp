export type MasterReferenceListId = 'original_top_60' | 'maths_60' | 'geometry_60' | 'science_60' | 'biodiversity_60' | 'nature_ranked_69' | 'app_marketing_69';

export interface MasterReference {
  id: string;
  listId: MasterReferenceListId;
  listName: string;
  name: string;
  dataMeaning: string;
  liveBinding: LiveBinding;
  liveField: string;
  action: string;
  route: string;
  textFallback: string;
  verify: string;
}

export type LiveBinding =
  | 'zohoInvoices' | 'zohoPayments' | 'zohoCustomers' | 'zohoExpenses'
  | 'zohoProjects' | 'zohoInventory' | 'karmTasks' | 'karmApprovals'
  | 'karmSync' | 'karmFlux' | 'karmNavigation';

/** Exact live payload / snapshot field paths that back each binding. */
export const LIVE_BINDING_FIELDS: Record<LiveBinding, string> = {
  zohoInvoices: 'live.invoices',
  zohoPayments: 'live.customerPayments',
  zohoCustomers: 'live.contacts',
  zohoExpenses: 'live.bills',
  zohoProjects: 'live.goals',
  zohoInventory: 'live.items',
  karmTasks: 'live.tasks',
  karmApprovals: 'snapshot.gates',
  karmSync: 'live.fetchedAt',
  karmFlux: 'live.briefing',
  karmNavigation: 'snapshot.references',
};

const raw: Array<[MasterReferenceListId, string, string]> = [
  ['original_top_60','Original “Top 60”','Nautilus shell · Sunflower seed heads · Pinecones & pineapples · Romanesco broccoli · Honeycomb · Snowflakes · Hurricanes · Spiral galaxies · Human cochlea · River meanders · Coastlines · Tree branching · Orb webs · Spider silk · Darwin\'s bark spider · Web vibrations · Morpho butterflies · Peacock feathers · Chameleons · Cuttlefish/octopus · Mimic octopus · Anglerfish · Tardigrades · Immortal jellyfish · Antarctic icefish · Sahara silver ants · Namib desert beetle · Hydrothermal vent tube worms · Welwitschia · Gecko feet · Basilisk lizard · Bombardier beetle · Mantis shrimp · Shark skin · Lotus leaf · Kingfisher beak · Honeybee waggle dance · Ant colonies · Slime mold · Fireflies · Octopus · Bowerbirds · Peacock spiders · Birds of paradise · Ophrys orchids · Corpse flower · Termite mounds · Weaver birds · Beavers · Coral polyps · Grand Canyon · Plate tectonics · Great Barrier Reef · Monarch butterflies · Arctic terns · Serengeti migration · Axolotls · Venus flytrap · Mudskippers · Flying fish'],
  ['maths_60','Maths','Fibonacci sequence · Golden ratio · Golden angle · Logarithmic spirals · Fractals · Fractal branching · Self-similarity · Hexagonal tiling · Voronoi patterns · Symmetry groups · Bilateral symmetry · Radial symmetry · Prime numbers · Packing problems · Tessellation · Power laws · Chaos theory · Statistical distributions · Optimization · Minimal surfaces · Angle optimization · Coastline paradox · Fractal dimension · Wave interference · Sine wave motion · Catenary curves · Exponential growth · Geometric growth · Modular cycles · Angle of repose · Surface-area-to-volume ratio · Golden rectangle comparisons · Symmetry breaking · Network efficiency · Selection statistics · Scaling laws · Allometry · Optimal foraging · Game theory · Combinatorics · Emergent group math · Frequency tuning · Quantity sense · Vector-like signaling · Spiral phyllotaxis · Tiling efficiency · Random walk models · Curve fitting · Branching ratios · Hierarchical classification · Square-cube law · Periodicity · Orbital geometry · Angular momentum · Statistical clustering · Low-error replication · Discrete vs. continuous growth · Optimal packing · Low-frequency wave range · Crystal symmetry'],
  ['geometry_60','Geometry','Hexagons (honeycomb) · Hexagons (Giant\'s Causeway) · Pentagons · Spirals (nautilus) · Spirals (horns) · Spirals (tails) · Spirals (fiddleheads) · Helix (DNA) · Helix (tendrils) · Helix (narwhal tusk) · Parallel lines · Parallel ridges · Dendritic branching · Fractal branching · Radial patterns (webs) · Radial patterns (petals) · Concentric circles · Concentric rings · Polygons (turtle shell) · Polygons (giraffe) · Triangular bracing · Cones (pinecones) · Cones (cone snail) · Spheres (dew) · Spheres (pufferfish) · Ellipses/asymmetric ovals · Cylinders · Tubes · Layering · Lattice structures · Radiating fans · Fan growth · Star shapes · Star cross-sections · Rosettes · Rosette growth · Zigzag patterns · Chevron patterns · Nested arcs · Curved load-bearing surfaces · Domes (termite) · Domes (turtle) · Arch-like tension structures · Grids · Irregular grids · Meanders · Braided patterns · Whorls (fingerprints) · Whorls (petals) · Hollow cross-sections · Tapering forms · Interlocking shapes · Bifurcation · Overlapping ridges · Ridges (mountains) · Facets (eyes) · Facets (crystals) · Layered spirals · Symmetrical branching · Fractal coastlines'],
  ['science_60','Science','Photosynthesis · Cellular respiration · Bioluminescence · Magnetoreception · Echolocation · Capillary action · Osmoregulation · Thermoregulation · Structural color · Chemical camouflage · Chromatophores · Venom biochemistry · Antibiotic production · Nitrogen fixation · Decomposition · Symbiosis · Mycorrhizal networks · Circadian rhythms · Hibernation · Torpor · Diapause · Metamorphosis · Regeneration · Autotomy · Immune memory · Antifreeze proteins · Extremophiles · Chemosynthesis · Cryptobiosis · Diffusion · Countercurrent exchange · Electrolocation · Pheromone signaling · Quorum sensing · Mutation & selection · Convergent evolution · Coevolution · Epigenetics · Polyploidy · Vestigial structures · Homeostasis · High-altitude adaptation · Bioaccumulation · Desiccation tolerance · Parthenogenesis · Sexual selection · Kin selection · Batesian mimicry · Müllerian mimicry · Aposematism · Pressure adaptation · Photoperiodism · Vernalization · Allelopathy · Biofilm formation · Sensory adaptation · Endothermy vs. ectothermy · Cellular differentiation · Apoptosis · Hormesis'],
  ['biodiversity_60','Biodiversity','Amazon rainforest · Coral reefs · Madagascar · Galápagos Islands · Deep sea · Tardigrades · Endemic species · Keystone species (otters) · Keystone species (wolves) · Biodiversity hotspots · Mangrove forests · Peat bogs · Extremophiles · Cave ecosystems · Polar biodiversity · Migratory corridors · Kelp forests · Old-growth forests · Freshwater biodiversity · Island gigantism · Island dwarfism · Convergent adaptation · Pollinator diversity · Symbiotic reef relationships · Cryptic species · Species richness gradient · Vertical stratification · Wetland biodiversity · Desert biodiversity · Arctic tundra · Chemosynthetic ecosystems · Fungal diversity · Soil biodiversity · Endangered species recovery · Invasive species impact · Coevolved specialists · Bird diversity · Insect diversity · Marine biodiversity center · Genetic diversity · Pole-to-pole migration · Ecosystem engineers · Species interdependence · Habitat specialists · Habitat generalists · Reef fish diversity · Amphibian sensitivity · Megafauna influence · Seed dispersal networks · Bat diversity · Deep-ocean adaptation · Grassland biodiversity · River biodiversity · Coral bleaching sensitivity · Niche partitioning · Pollinator dependency · Ancient lineages · Living fossils · Microbial diversity · Elevated extinction rates'],
  ['nature_ranked_69','Nature Ranked','Immortal jellyfish · Tardigrades · Mantis shrimp punch · Spider silk · DNA double helix · Octopus arms · Mimic octopus · Axolotl · Honeybee waggle dance · Slime mold · Bombardier beetle · Gecko feet · Morpho butterfly blue · Cuttlefish/octopus camouflage · Mantis shrimp vision · Sahara silver ants · Namib desert beetle · Hydrothermal vent tube worms · Basilisk lizard · Kingfisher-inspired bullet train · Nautilus shell · Honeycomb hexagons · Sunflower & pinecone spirals · Fern fractal fronds · Romanesco broccoli · Snowflakes · Starling murmurations · Termite mounds · Weaver bird nests · Bowerbirds · Peacock spiders · Corpse flower · Ophrys orchids · Anglerfish lure · Fireflies · Chameleon color change · Shark skin · Lotus leaf · Monarch butterfly migration · Arctic tern migration · Serengeti wildebeest migration · Antarctic icefish · Welwitschia · Coral reefs · Beaver dams · Venus flytrap · Mudskippers · Flying fish · River meanders · Coastline paradox · Nitrogen-fixing bacteria · Mycorrhizal networks · Electric eels · Countercurrent heat exchange · Deep-sea pressure adaptation · Cryptobiosis in brine shrimp · Convergent evolution · Fig–wasp coevolution · Aposematism · Batesian mimicry · Bird egg shape · Voronoi-like patterning · Turtle shell scutes · Diatoms · Elephants as ecosystem engineers · Madagascar\'s endemism · The Coral Triangle · The human gut microbiome · Horseshoe crabs'],
  ['app_marketing_69','App Design & Marketing','Golden-ratio layouts · Fibonacci spiral logo · Honeycomb dashboard grid · Golden-angle radial menu · Voronoi card backgrounds · Fractal branching nav · Catenary-curve dividers · Murmuration loading animation · Waggle-dance onboarding · Spider-web radial dashboard · Nautilus spiral scroll · Bioluminescent CTA glow · Chameleon adaptive theming · Octopus camouflage micro-interactions · Termite-mound "breathing" panels · Coral-growth org chart · Snowflake-symmetric icon set · Tessellated empty states · River-meander progress bar · Kingfisher-beak transitions · Shark-skin micro-texture · Lotus-effect empty inbox · Gecko-grip sticky headers · Peacock-tail hero banner · Bowerbird color-sorted inventory · Firefly-synced notifications · Slime-mold route suggestion · Weaver-bird iterative invoice flow · Beaver-dam data pooling · Antler-branching filters · Turtle-shell tiling · Diatom-lattice loading skeletons · Starfish radial bottom nav · Flying-fish glide transitions · Countercurrent contrast pairing · "Immortal jellyfish" revert feature · Axolotl regrowth animation · Tardigrade resilience badge · Mantis-shrimp accessible palette · DNA-helix onboarding flow · Spider-silk catenary progress bar · Coastline-paradox zoom · Angle-of-repose chart animation · Symmetry-breaking accent · Homeostasis auto-balance · Circadian auto dark/light mode · Countercurrent tooltip placement · Chemosynthesis offline engine · Cryptobiosis idle state · Squircle buttons · Golden-spiral onboarding carousel · Vesica-piscis connection icon · Flower-of-life watermark · Perlin-noise hero backgrounds · Hilbert-curve heatmaps · Fourier-spectrum analytics view · Lissajous-curve brand animation · Aposematism-style alert colors · Batesian-mimicry positioning · Coevolution partner marketing · Keystone-species positioning · Mycelium-network referrals · Coral-reef ecosystem messaging · Migration-pattern seasonal campaigns · Bowerbird brand curation · Waggle-dance referral messaging · Fig–wasp exclusivity story · Horseshoe-crab longevity story · Tagline reinforcement'],
];

const patterns: Record<string, { meaning: string; binding: MasterReference['liveBinding']; action: string; route: string }> = {
  firefly: { meaning: 'Sync awareness: visually confirm that live data is fresh without implying a write.', binding: 'karmSync', action: 'Open sync status and refresh live data', route: '/settings' },
  'slime mold': { meaning: 'Efficient route and resource planning: compare the shortest viable operational path.', binding: 'zohoProjects', action: 'Open route optimisation and project sites', route: '/fleet' },
  'beaver dam': { meaning: 'Cash reserve growth: pooled working capital held behind a resilient threshold.', binding: 'zohoPayments', action: 'Open cash flow and reserve data', route: '/money' },
  'honeycomb': { meaning: 'Dense, balanced grouping of repeated enterprise records.', binding: 'zohoInvoices', action: 'Open invoice workspace', route: '/documents' },
  'tree branching': { meaning: 'Hierarchical decisions and approval paths.', binding: 'karmApprovals', action: 'Open approval queue', route: '/gates' },
  'slime-mold': { meaning: 'Efficient route and resource planning: compare the shortest viable operational path.', binding: 'zohoProjects', action: 'Open route optimisation and project sites', route: '/fleet' },
  'beaver-dam': { meaning: 'Cash reserve growth: pooled working capital held behind a resilient threshold.', binding: 'zohoPayments', action: 'Open cash flow and reserve data', route: '/money' },
  'firefly-synced': { meaning: 'Sync awareness: visually confirm that live data is fresh without implying a write.', binding: 'karmSync', action: 'Open sync status and refresh live data', route: '/settings' },
};

function slug(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function infer(name: string, index: number): { meaning: string; binding: LiveBinding; action: string; route: string } {
  const key = name.toLowerCase();
  if (key.includes('firefly')) return patterns.firefly;
  if (key.includes('slime mold') || key.includes('slime-mold')) return patterns['slime mold'];
  if (key.includes('beaver dam') || key.includes('beaver-dam')) return patterns['beaver dam'];
  if (key.includes('honeycomb') || key.includes('hexagon')) return patterns.honeycomb;
  if (key.includes('tree branch') || key.includes('fractal branch') || key.includes('dendritic')) return patterns['tree branching'];
  if (/invoice|document|receipt|bill/.test(key)) return { meaning: 'Document meaning: surface the underlying live record and its audit trail.', binding: 'zohoInvoices', action: 'Open documents', route: '/documents' };
  if (/payment|finance|cash|reserve|budget|ledger|bank/.test(key)) return { meaning: 'Financial meaning: preserve the Zoho Books amount and action semantics.', binding: 'zohoPayments', action: 'Open money and payments', route: '/money' };
  if (/customer|supplier|vendor|partner|vendor/.test(key)) return { meaning: 'Relationship meaning: map a live party, account and transaction context.', binding: 'zohoCustomers', action: 'Open customer or supplier records', route: '/customers' };
  if (/inventory|stock|warehouse|biodiversity|ecosystem/.test(key)) return { meaning: 'Capacity meaning: represent live quantity, coverage and scarce resources.', binding: 'zohoInventory', action: 'Open inventory', route: '/materials' };
  if (/approval|gate|shield|keystone|safeguard/.test(key)) return { meaning: 'Control meaning: show the exact approval state and required human decision.', binding: 'karmApprovals', action: 'Open approvals', route: '/gates' };
  if (/flux|onboarding|carousel|chat|copilot|agent/.test(key)) return { meaning: 'Guidance meaning: explain or prepare a decision without silently writing Zoho Books.', binding: 'karmFlux', action: 'Open Flux', route: '/flux' };
  if (/offline|cryptobiosis|idle|cache|resilience|regeneration/.test(key)) return { meaning: 'Resilience meaning: retain honest offline state and retry safely.', binding: 'karmSync', action: 'Open reliability controls', route: '/settings' };
  if (/task|project|route|migration|murmuration|network/.test(key)) return { meaning: 'Operational meaning: organise live work, dependencies and movement.', binding: 'karmTasks', action: 'Open tasks and projects', route: '/projects' };
  return { meaning: `Visual pattern applied to ${name.toLowerCase()}: preserve live data values and communicate only from verified application state.`, binding: index % 4 === 0 ? 'karmNavigation' : 'karmTasks', action: 'Open the corresponding workspace view', route: '/today' };
}

export const MASTER_REFERENCES: MasterReference[] = raw.flatMap(([listId, listName, names]) => {
  const items = names.split(' · ').map((name) => name.trim()).filter(Boolean);
  return items.map((name, index) => {
    const p = infer(name, index);
    return {
      id: `${slug(listId)}-${String(index + 1).padStart(2, '0')}-${slug(name)}`,
      listId,
      listName,
      name,
      dataMeaning: p.meaning,
      liveBinding: p.binding,
      liveField: LIVE_BINDING_FIELDS[p.binding],
      action: p.action,
      route: p.route,
      textFallback: `${name}: ${p.meaning}`,
      verify: `route=${p.route};field=${LIVE_BINDING_FIELDS[p.binding]};no-demo-fallback`,
    };
  });
});

export const MASTER_REFERENCE_COUNTS: Record<MasterReferenceListId, number> = {
  original_top_60: 60,
  maths_60: 60,
  geometry_60: 60,
  science_60: 60,
  biodiversity_60: 60,
  nature_ranked_69: 69,
  app_marketing_69: 69,
};
