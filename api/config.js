// GET /api/config -> presets for the form, plus the live settings shown on the How it works page.
import { ROLES, ROLE_LENS, ROLE_TERMS, COMPANY_PROFILES, INDUSTRIES, MARKETS, OFFICIAL_FEEDS, WEIGHTS, PICK, NOISE_RULES, SOURCE_TIERS, LIMITS, SELECT_LIMITS } from '../lib/config.js';
import { PROMPTS, modelChain } from '../lib/llm.js';
import { emailConfigured } from '../lib/email.js';
import * as store from '../lib/store.js';

export default async function handler(req, res) {
  const [up, down, recent] = await Promise.all([store.get('fb:up'), store.get('fb:down'), store.readLog('feedback', 20)]);
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    roles: ROLES, roleLens: ROLE_LENS, roleTerms: ROLE_TERMS, companyProfiles: COMPANY_PROFILES,
    industries: Object.fromEntries(Object.entries(INDUSTRIES).map(([k, v]) => [k, { companies: v.companies, queries: v.queries }])),
    markets: Object.keys(MARKETS),
    officialFeeds: OFFICIAL_FEEDS,
    weights: WEIGHTS, pick: PICK, limits: LIMITS, selectLimits: SELECT_LIMITS,
    noiseRules: NOISE_RULES.map(([label, re]) => ({ label, pattern: re.source })),
    sourceTiers: SOURCE_TIERS,
    prompts: PROMPTS, models: modelChain(),
    status: { groq: !!process.env.GROQ_API_KEY, gemini: !!process.env.GEMINI_API_KEY, email: emailConfigured(), redis: store.hasRedis() },
    feedback: { up: up || 0, down: down || 0, recent }
  });
}
