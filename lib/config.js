// Central configuration: presets, sources, weights, models.
// Everything shown on the "Under the hood" page comes from here.

export const ROLES = ['CEO', 'CFO', 'CTO', 'CMO'];

export const ROLE_LENS = {
  CEO: 'strategy, competitive position, growth, reputation and big bets',
  CFO: 'revenue, margins, cost, capital, valuation, compliance cost and financial risk',
  CTO: 'technology choices, platforms, talent, security, build-vs-buy and technical risk',
  CMO: 'customers, brand, positioning, pricing, go-to-market and competitor messaging'
};

// Role-based ranking: each role has topic words; an event's score is multiplied by 0.8-1.2 depending on how many it hits.
// Same news, different order: a CFO sees rates and earnings first, a CTO sees chips, platforms and security first.
export const ROLE_TERMS = {
  CEO: ['acquisition', 'acquire', 'merger', 'deal', 'stake', 'ceo', 'appoints', 'resigns', 'strategy', 'expansion', 'partnership', 'layoffs', 'investment', 'tariff', 'regulation', 'antitrust', 'competition', 'market share', 'ipo', 'valuation'],
  CFO: ['rate', 'repo', 'inflation', 'earnings', 'profit', 'revenue', 'margin', 'guidance', 'tax', 'gst', 'capital', 'funding', 'ipo', 'valuation', 'dividend', 'fee', 'fees', 'charges', 'penalty', 'fine', 'bond', 'liquidity', 'crr', 'cost', 'loan', 'credit', 'deposit'],
  CTO: ['ai', 'model', 'chip', 'chips', 'gpu', 'cloud', 'data centre', 'data center', 'cyber', 'breach', 'hack', 'outage', 'platform', 'agent', 'agents', 'agentic', 'export control', 'export controls', 'open source', 'api', 'security', 'software', 'semiconductor', 'automation', 'infrastructure', 'h-1b', 'talent'],
  CMO: ['customer', 'customers', 'consumer', 'consumers', 'brand', 'launch', 'launches', 'campaign', 'pricing', 'price', 'fee', 'charges', 'app', 'users', 'market share', 'advertising', 'marketing', 'alerts', 'sms', 'upi', 'cards', 'rewards', 'partnership']
};

// Guardrail: what each company actually does. The "why it matters" model may only claim exposures listed here.
export const COMPANY_PROFILES = {
  TCS: 'Indian IT services and consulting firm; most revenue from US and Europe clients; large offshore workforce; builds AI services for clients; no hardware or chip manufacturing.',
  Infosys: 'Indian IT services and consulting firm; most revenue from US clients; relies on H-1B visas for US delivery; sells AI services (Topaz); no hardware or chip manufacturing.',
  HCLTech: 'Indian IT services firm with a software products arm and engineering services; US/Europe revenue; no chip manufacturing.',
  Accenture: 'Global consulting and IT services firm; large AI consulting practice.', Cognizant: 'US-listed IT services firm with a large Indian workforce.', Wipro: 'Indian IT services firm; US/Europe revenue.',
  'HDFC Bank': 'India\'s largest private bank; retail loans, cards, SME lending and UPI payments; funded by deposits; regulated by RBI.',
  'ICICI Bank': 'Large Indian private bank; retail, corporate and SME lending, cards, digital banking; regulated by RBI.',
  Paytm: 'Indian payments and fintech firm (One97); UPI, merchant payments, loan distribution with partner lenders; regulated by RBI.',
  'Axis Bank': 'Indian private bank; retail and corporate lending, cards.', SBI: 'India\'s largest state-owned bank.', PhonePe: 'Largest UPI payments app in India; planning an IPO.',
  'Tata Electronics': 'Building India\'s first commercial chip fab (Dholera, with PSMC) and chip assembly plants (Assam); also makes electronics for Apple.',
  'CG Power': 'Indian industrial firm building a chip assembly and test (OSAT) plant in Sanand with Renesas.',
  'Kaynes Technology': 'Indian electronics manufacturing services firm building an OSAT chip packaging plant in Sanand.',
  Micron: 'US memory chipmaker with an assembly and test plant in Sanand, India.', Foxconn: 'Taiwanese electronics manufacturer; Apple assembly in India.', TSMC: 'World\'s largest contract chipmaker (Taiwan).'
};
// Who the line is written for when no company is tracked (industry view).
export const INDUSTRY_READERS = { AI: 'IT services and enterprise AI firms', 'Fintech/Banking': 'banks and fintechs', Semiconductors: 'chipmakers and electronics manufacturers' };

export const MARKETS = {
  India: { hl: 'en-IN', gl: 'IN', ceid: 'IN:en', terms: ['india', 'indian', 'rbi', 'sebi', 'delhi', 'mumbai', 'bengaluru', 'bangalore', 'meity', 'npci', 'rupee', 'crore', 'lakh', 'centre', 'modi', 'gujarat', 'assam', 'pib', 'nse', 'bse', 'sensex', 'nifty', 'upi', '₹', 'gst', 'sbi', 'hdfc', 'icici', 'hyderabad', 'chennai', 'kolkata', 'pune', 'ahmedabad', 'noida', 'gurugram'] },
  US: { hl: 'en-US', gl: 'US', ceid: 'US:en', terms: ['us ', 'u.s.', 'united states', 'america', 'american', 'sec', 'federal reserve', 'fed ', 'washington', 'white house', 'trump', 'congress', 'senate', 'commerce department', 'ftc', 'occ', 'cfpb', 'nasdaq', 'wall street', 'silicon valley', 'california', 'texas', 'new york'] },
  EU: { hl: 'en-IE', gl: 'IE', ceid: 'IE:en', terms: ['eu ', 'e.u.', 'european', 'europe', 'brussels', 'ecb', 'eba', 'esma', 'germany', 'german', 'france', 'french', 'netherlands', 'dutch', 'ireland', 'irish', 'italy', 'spain', 'commission', 'gdpr', 'dma', 'dsa', 'mica', 'euro '] },
  // Global = no country filter: top stories from the international English edition; each item is tagged with the country it is about.
  Global: { hl: 'en-US', gl: 'US', ceid: 'US:en', global: true, terms: [] }
};

// Used to tag Global items with the country they are about.
export const COUNTRIES = {
  India: MARKETS.India.terms, US: MARKETS.US.terms, EU: MARKETS.EU.terms,
  China: ['china', 'chinese', 'beijing', 'shanghai', 'shenzhen', 'huawei', 'smic'],
  Taiwan: ['taiwan', 'taiwanese', 'taipei', 'tsmc', 'hsinchu'],
  Japan: ['japan', 'japanese', 'tokyo', 'rapidus'], 'South Korea': ['korea', 'korean', 'seoul', 'samsung', 'sk hynix'],
  UK: ['uk ', 'u.k.', 'britain', 'british', 'london', 'bank of england'], 'Middle East': ['saudi', 'uae', 'dubai', 'abu dhabi', 'qatar']
};

export const INDUSTRIES = {
  AI: {
    keywords: ['ai', 'artificial intelligence', 'genai', 'generative', 'llm', 'model', 'openai', 'anthropic', 'nvidia', 'gpu', 'data centre', 'data center', 'it services', 'automation', 'agentic', 'copilot', 'cloud', 'outsourcing', 'deal', 'tcs', 'infosys', 'wipro', 'hcl'],
    companies: {
      TCS: ['Infosys', 'HCLTech', 'Accenture', 'Cognizant', 'Wipro'],
      Infosys: ['TCS', 'HCLTech', 'Accenture', 'Cognizant', 'Wipro'],
      HCLTech: ['TCS', 'Infosys', 'Accenture', 'Cognizant', 'Wipro']
    },
    queries: {
      regulation: { India: 'MeitY AI regulation OR "AI governance" India', US: '"AI regulation" OR "AI executive order" OR FTC AI', EU: '"EU AI Act" OR "AI Office" Commission', Global: '"AI regulation" OR "AI Act" OR "AI rules" OR "AI safety" law' },
      geopolitics: { India: '"H-1B" OR "export controls" OR tariffs "IT services"', US: '"H-1B" OR "chip export" OR "AI export controls"', EU: '"data sovereignty" OR "digital sovereignty" AI Europe', Global: '"AI export controls" OR "AI race" OR "data sovereignty" OR tariffs AI' },
      industry: { India: '"IT services" AI deal OR "generative AI" India', US: '"generative AI" enterprise OR "AI agents" enterprise', EU: '"generative AI" Europe enterprise OR "AI investment" Europe', Global: '"generative AI" enterprise OR "AI agents" OR "AI investment" OR "IT services" AI deal' }
    }
  },
  'Fintech/Banking': {
    keywords: ['bank', 'banking', 'fintech', 'payments', 'upi', 'lending', 'loan', 'credit', 'deposit', 'nbfc', 'digital payments', 'wallet', 'rbi', 'npci', 'repo rate', 'interest rate', 'kyc', 'stablecoin', 'crypto', 'card'],
    companies: {
      'HDFC Bank': ['ICICI Bank', 'Paytm', 'Axis Bank', 'SBI', 'PhonePe'],
      'ICICI Bank': ['HDFC Bank', 'Paytm', 'Axis Bank', 'SBI', 'PhonePe'],
      Paytm: ['HDFC Bank', 'ICICI Bank', 'Axis Bank', 'SBI', 'PhonePe']
    },
    queries: {
      regulation: { India: 'RBI circular OR "RBI guidelines" bank OR fintech', US: 'SEC OR "Federal Reserve" OR CFPB bank rule', EU: 'ECB OR EBA OR MiCA bank regulation', Global: '"central bank" rule banks OR "Basel" OR "bank regulation" OR stablecoin rules' },
      geopolitics: { India: 'sanctions OR tariffs OR "rupee" banks India', US: 'sanctions OR tariffs banks "Wall Street"', EU: 'sanctions OR "digital euro" banks Europe', Global: 'sanctions banks OR "cross-border payments" OR tariffs banks' },
      industry: { India: 'UPI OR fintech OR "digital lending" India', US: 'fintech OR "payments" OR stablecoin banks', EU: 'fintech Europe OR "instant payments" Europe', Global: 'fintech OR "digital payments" OR stablecoin OR "digital banking"' }
    }
  },
  Semiconductors: {
    keywords: ['semiconductor', 'chip', 'chips', 'fab', 'foundry', 'osat', 'wafer', 'electronics', 'ism', 'india semiconductor mission', 'pli', 'display', 'micron', 'tsmc', 'foxconn', 'nvidia', 'packaging', 'assembly'],
    companies: {
      'Tata Electronics': ['CG Power', 'Kaynes Technology', 'Micron', 'Foxconn', 'TSMC'],
      'CG Power': ['Tata Electronics', 'Kaynes Technology', 'Micron', 'Foxconn', 'TSMC'],
      'Kaynes Technology': ['Tata Electronics', 'CG Power', 'Micron', 'Foxconn', 'TSMC']
    },
    queries: {
      regulation: { India: '"India Semiconductor Mission" OR MeitY semiconductor OR PLI electronics', US: '"CHIPS Act" OR "Commerce Department" chips rule', EU: '"EU Chips Act" OR Commission semiconductor', Global: '"Chips Act" OR "semiconductor subsidy" OR "chip rules"' },
      geopolitics: { India: 'chip "export controls" OR tariffs semiconductors China', US: '"export controls" chips China OR tariffs semiconductors', EU: 'semiconductor sanctions OR "export controls" Netherlands ASML', Global: '"export controls" chips OR tariffs semiconductors OR Taiwan chips' },
      industry: { India: 'semiconductor fab OR OSAT India', US: 'semiconductor fab OR foundry investment', EU: 'semiconductor fab Europe OR foundry Europe', Global: 'semiconductor fab OR foundry investment OR "chip supply"' }
    }
  }
};

// Official primary sources (India). Filtered by industry keywords after fetching.
export const OFFICIAL_FEEDS = {
  India: [
    { name: 'RBI', url: 'https://www.rbi.org.in/pressreleases_rss.xml', industries: ['Fintech/Banking'] },
    { name: 'RBI Notifications', url: 'https://www.rbi.org.in/notifications_rss.xml', industries: ['Fintech/Banking'] },
    { name: 'SEBI', url: 'https://www.sebi.gov.in/sebirss.xml', industries: ['Fintech/Banking', 'AI', 'Semiconductors'] },
    { name: 'PIB', url: 'https://pib.gov.in/RssMain.aspx?ModId=6&Lang=1&Regid=3', industries: ['AI', 'Semiconductors', 'Fintech/Banking'] }
  ],
  US: [],
  EU: []
};

// Low-quality sources: dropped outright (stock tips, auto-generated filings, content farms).
export const BLOCKED_SOURCES = ['marketbeat', 'benzinga', 'ainvest', 'stocktitan', 'gurufocus', 'simply wall st', 'simplywall.st', 'zacks', 'the motley fool', 'motley fool', 'seeking alpha', 'tipranks', 'quiver quantitative', 'defense world', 'etf daily news', 'investorsobserver', 'insidermonkey', 'insider monkey', 'stockstory', 'ticker report', 'the cerbat gem', 'markets daily', 'baystreet.ca', 'financial content', 'openpr', 'einpresswire', 'pr newswire', 'business wire', 'globenewswire', 'accesswire', 'traders union', 'coinpedia', 'devdiscourse', 'latestly', 'jagran josh', 'india.com', 'dnaindia', 'news9live', 'oneindia', 'goodreturns', 'samachar', 'the hans india', 'connect gujarat', 'taxguru', 'scribd', 'slideshare', 'medium', 'linkedin', 'facebook', 'youtube', 'x.com', 'reddit'];

// Fixed source tiers. 0 = official/primary, 1 = top established media, 2 = established trade/national media.
// Anything not listed is tier 3 (unrated): allowed, but scored lower. Blocked sources are dropped.
export const SOURCE_TIERS = {
  0: ['rbi', 'sebi', 'pib', 'press information bureau', 'reserve bank of india', 'sec.gov', 'federal reserve', 'european commission', 'ecb', 'meity', 'npci'],
  1: ['reuters', 'bloomberg', 'financial times', 'the economic times', 'economic times', 'mint', 'livemint', 'business standard', 'the wall street journal', 'wall street journal', 'wsj', 'the hindu businessline', 'hindu businessline', 'cnbc', 'associated press', 'ap news', 'the hindu', 'nikkei asia', 'the new york times', 'new york times', 'bbc', 'the guardian', 'politico', 'politico europe', 'axios', 'moneycontrol', 'financial express', 'the financial express', 'forbes', 'fortune', 'the economist'],
  2: ['techcrunch', 'the verge', 'wired', 'zdnet', 'venturebeat', 'the register', 'ars technica', 'semiconductor engineering', 'eetimes', 'ee times', 'digitimes', 'tom\'s hardware', 'anandtech', 'medianama', 'inc42', 'entrackr', 'the ken', 'the morning context', 'yourstory', 'business today', 'india today', 'ndtv', 'ndtv profit', 'cnbc-tv18', 'cnbctv18', 'times of india', 'the times of india', 'hindustan times', 'deccan herald', 'the indian express', 'indian express', 'scroll', 'the print', 'theprint', 'fintech futures', 'finextra', 'american banker', 'payments dive', 'banking dive', 'pymnts', 'the block', 'coindesk', 'euractiv', 'sifted', 'tech.eu', 'handelsblatt', 'le monde', 'der spiegel', 'irish times', 'the irish times', 'politico.eu', 'cio', 'computerworld', 'informationweek', 'datacenter dynamics', 'silicon angle', 'siliconangle', 'business insider', 'yahoo finance', 'marketwatch', 'barron\'s', 'investing.com', 'the information', 'electronics for you', 'elets', 'etcio', 'ettelecom', 'etbfsi', 'et bfsi', 'et cio', 'zee business', 'outlook business', 'fortune india', 'firstpost', 'tomshardware', 'semianalysis', 'the next platform', 'trendforce', 'digitimes asia', 'electronics weekly', 'eenews', 'eenews europe', 'fierce electronics', 'evertiq', 'manufacturing dive', 'supply chain dive', 'industryweek', 'the washington post', 'washington post', 'los angeles times', 'usa today', 'fox business', 'abc news', 'cbs news', 'nbc news', 'npr', 'time', 'newsweek', 'semafor', 'the hill', 'financial post', 'the globe and mail', 'nikkei', 'south china morning post', 'scmp', 'the japan times', 'taipei times', 'focus taiwan', 'korea herald', 'the korea economic daily', 'data center dynamics', 'the stack', 'protocol', 'fast company', 'mit technology review', 'ieee spectrum', 'computer weekly', 'it pro', 'techradar', 'engadget', 'cnet', 'the decoder', 'venture beat', 'crunchbase news', 'pitchbook', 'sifted.eu', 'euronews', 'dw', 'deutsche welle', 'france 24', 'rte', 'the times', 'the telegraph', 'the independent', 'city a.m.', 'computerworld uk', 'the banker', 'global finance', 'risk.net', 'central banking', 'fintech magazine', 'tearsheet', 'the paypers', 'news18', 'deccan chronicle', 'tribune', 'the tribune']
};

// Noise rules (step 2 of the funnel). Each is a [label, regex on title].
export const NOISE_RULES = [
  ['sponsored / advertorial', /\b(sponsored|advertorial|brand ?story|partner content|brand connect|promoted|paid post|in association with)\b/i],
  ['press-release wire', /\b(pr newswire|business wire|globenewswire|accesswire|einpresswire|newsfile|prlog)\b/i],
  ['listicle / explainer', /^(top|best)\s+\d+|\b\d+\s+(stocks|things|ways|reasons|tips|best)\b|\bhow to\b|\bwhat is\b|\bexplained\b|\beverything you need to know\b/i],
  ['routine market update', /\b(share price today|stock price today|live updates?|market live|stocks? to (buy|watch)|sensex today|nifty today|closing bell|opening bell|price target|technical(s)? view|buy or sell|target price|multibagger|penny stock|horoscope|quiz|billionaires?|hedge funds? (keep |are )?(buying|selling|loading)|should you buy|is it time to buy|buy,? sell or hold|stock price, news, quote|quote and history|bank holidays?|shares? in (top )?focus|stocks? in focus|stocks? to track|closed or open today|deadlines and rule changes)\b/i],
  ['routine filing / notice', /\b(auction (result|of)|tender notice|money market operations|lending facility|reserve money|treasury bills?|weekly statistical|cut-off|state government securities|ways and means|dated securities|trading window|record date|board meeting intimation|loss of share certificate|variable rate (reverse )?repo|vrr auction|underwriting auction|auction under laf|notices? of attachment|recovery proceedings|demand notice|settlement order in respect|form 4\b|form 8-k|13f\b|(boosts|trims|raises|lowers|cuts|increases) (its )?(position|stake|holdings) in|shares (bought|sold) by|acquires new (position|stake))\b/i],
  // Guardrail: crime and local incidents (thefts, arrests, police cases) are not executive news, unless a tracked company is the subject.
  ['crime / local incident', /\b(theft|thieves|stolen|robbery|robbed|burglary|looted|murder(ed)?|kidnap(ped)?|assault(ed)?|arrested|detained|police|cops|fir|duped|cheated|locker)\b/i],
  ['opinion / column', /\b(opinion|op-?ed|column|editorial|letters? to the editor|my take|podcast|webinar)\b/i]
];

export const IMPACT_WORDS = ['ban', 'bans', 'fine', 'fined', 'penalty', 'penalises', 'penalizes', 'probe', 'investigation', 'lawsuit', 'sues', 'antitrust', 'acquire', 'acquires', 'acquisition', 'merger', 'merge', 'stake', 'layoff', 'layoffs', 'job cuts', 'rate cut', 'rate hike', 'repo', 'tariff', 'tariffs', 'export control', 'sanction', 'sanctions', 'guidance', 'profit', 'revenue', 'loss', 'deal', 'contract', 'wins', 'order', 'approval', 'approves', 'approved', 'licence', 'license', 'launch', 'launches', 'invest', 'investment', 'billion', 'crore', 'funding', 'ipo', 'rule', 'rules', 'regulation', 'framework', 'guidelines', 'circular', 'mandate', 'policy', 'act', 'bill', 'plant', 'fab', 'factory', 'outage', 'breach', 'hack', 'downgrade', 'upgrade', 'ceo', 'resigns', 'appoints', 'partnership', 'partners'];

export const URGENCY_WORDS = ['effective', 'from today', 'immediately', 'deadline', 'by march', 'by april', 'by december', 'by january', 'within', 'comes into force', 'kicks in', 'starts', 'from monday', 'from april', 'from january', 'this week', 'urgent', 'emergency', 'warns', 'halt', 'suspends', 'suspended', 'banned', 'set to', 'tomorrow', 'next week'];

export const OPINION_WORDS = ['opinion', 'view:', 'analysis:', 'column', 'why ', 'should ', 'could ', 'may ', 'might ', 'experts say', 'analysts say'];

// Importance score weights (sum = 1). Shown on the Under the hood page.
export const WEIGHTS = {
  closeness: 0.30,
  impact: 0.25,
  coverage: 0.20,
  newness: 0.15,
  urgency: 0.10
};

export const PICK = {
  itemsByAreas: { 1: 5, 2: 7, 3: 8, 4: 8 }, // items in the brief by number of areas (industry x market); companies add no slots
  maxItems: 8,           // hard cap
  capPerTopic: 2,        // max events per topic bucket, per area
  minScore: 0.30,        // floor: weaker events never fill a slot
  capPerCompany: 2,      // guardrail: one company (e.g. a competitor) can take at most 2 items in a brief
  materialScore: 0.55,   // materiality bar: "could change a decision this week"
  crossAreaBoost: 0.05,  // added per extra area an event shows up in (a fact, not an interpretation)
  freshnessHours: 48,
  officialFreshnessHours: 96,
  clusterOverlap: 0.5    // share of headline words two articles must share to be the same event
};

export const TOPIC_LABELS = {
  company: 'Tracked company',
  competitors: 'Competitors',
  regulation: 'Regulation',
  geopolitics: 'Geopolitics',
  industry: 'Industry'
};

// Groq model chain. LEAD_MODEL env var picks which model goes first; the rest are fallbacks.
// llama-3.3-70b-versatile was removed: Groq returned 404 (model retired).
export const MODEL_CHAIN = ['openai/gpt-oss-120b', 'openai/gpt-oss-20b', 'llama-3.1-8b-instant'];

export const SELECT_LIMITS = { industries: 2, markets: 2, companies: 3 };

export const LIMITS = {
  perIpPerDay: 20,
  globalPerDay: 300,       // stays well under Gmail's ~500/day
  cacheSeconds: 2 * 60 * 60
};
