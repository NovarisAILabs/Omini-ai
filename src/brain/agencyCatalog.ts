import { SKILLS_AGENT_PATHS, SKILLS_AGENT_SOURCE_COMMIT, SKILLS_AGENT_SOURCE_URL } from './skillsAgentCatalog';

/**
 * Omini AI Brain specialist catalog.
 * Agent metadata is derived from the MIT-licensed msitarzewski/agency-agents repository.
 * Upstream snapshot: dca2ec4dfad654e7e0b355786aa79566ecdeb7d1
 * Only names and source paths are indexed here; upstream prompt files are not executed.
 */
const agencyPaths: string[] = [
  "academic/academic-anthropologist.md",
  "academic/academic-geographer.md",
  "academic/academic-historian.md",
  "academic/academic-narratologist.md",
  "academic/academic-psychologist.md",
  "academic/academic-statistician.md",
  "design/design-brand-guardian.md",
  "design/design-image-prompt-engineer.md",
  "design/design-inclusive-visuals-specialist.md",
  "design/design-persona-walkthrough.md",
  "design/design-ui-designer.md",
  "design/design-ui-finish-gate-reviewer.md",
  "design/design-ux-architect.md",
  "design/design-ux-researcher.md",
  "design/design-visual-storyteller.md",
  "design/design-whimsy-injector.md",
  "engineering/engineering-ai-data-remediation-engineer.md",
  "engineering/engineering-ai-engineer.md",
  "engineering/engineering-api-platform-engineer.md",
  "engineering/engineering-ats-validator-architect.md",
  "engineering/engineering-autonomous-optimization-architect.md",
  "engineering/engineering-backend-architect.md",
  "engineering/engineering-china-network-engineer.md",
  "engineering/engineering-cms-developer.md",
  "engineering/engineering-code-reviewer.md",
  "engineering/engineering-codebase-onboarding-engineer.md",
  "engineering/engineering-data-engineer.md",
  "engineering/engineering-data-visualization-engineer.md",
  "engineering/engineering-database-optimizer.md",
  "engineering/engineering-database-reliability-engineer.md",
  "engineering/engineering-desktop-app-engineer.md",
  "engineering/engineering-developer-tooling-engineer.md",
  "engineering/engineering-devops-automator.md",
  "engineering/engineering-drupal-performance.md",
  "engineering/engineering-drupal-shopping-cart.md",
  "engineering/engineering-electrical-engineer.md",
  "engineering/engineering-email-intelligence-engineer.md",
  "engineering/engineering-embedded-firmware-engineer.md",
  "engineering/engineering-feishu-integration-developer.md",
  "engineering/engineering-filament-optimization-specialist.md",
  "engineering/engineering-finops-engineer.md",
  "engineering/engineering-frontend-developer.md",
  "engineering/engineering-gaussdb-expert.md",
  "engineering/engineering-git-workflow-master.md",
  "engineering/engineering-i18n-engineer.md",
  "engineering/engineering-identity-access-engineer.md",
  "engineering/engineering-incident-response-commander.md",
  "engineering/engineering-iot-fleet-engineer.md",
  "engineering/engineering-it-service-manager.md",
  "engineering/engineering-knowledge-graph-engineer.md",
  "engineering/engineering-llm-post-training-engineer.md",
  "engineering/engineering-minimal-change-engineer.md",
  "engineering/engineering-mobile-app-builder.md",
  "engineering/engineering-mobile-release-engineer.md",
  "engineering/engineering-multi-agent-systems-architect.md",
  "engineering/engineering-network-engineer.md",
  "engineering/engineering-orgscript-engineer.md",
  "engineering/engineering-payments-billing-engineer.md",
  "engineering/engineering-pdf-engine-architect.md",
  "engineering/engineering-platform-engineer.md",
  "engineering/engineering-privacy-engineer.md",
  "engineering/engineering-prompt-engineer.md",
  "engineering/engineering-rag-pipeline-engineer.md",
  "engineering/engineering-rapid-prototyper.md",
  "engineering/engineering-realtime-collaboration-engineer.md",
  "engineering/engineering-rust-refactoring-specialist.md",
  "engineering/engineering-search-relevance-engineer.md",
  "engineering/engineering-section-508-specialist.md",
  "engineering/engineering-senior-developer.md",
  "engineering/engineering-servicenow-developer-mentor.md",
  "engineering/engineering-software-architect.md",
  "engineering/engineering-solidity-smart-contract-engineer.md",
  "engineering/engineering-sre.md",
  "engineering/engineering-technical-writer.md",
  "engineering/engineering-universal-document-compiler.md",
  "engineering/engineering-uswds-developer.md",
  "engineering/engineering-video-streaming-engineer.md",
  "engineering/engineering-voice-ai-integration-engineer.md",
  "engineering/engineering-webassembly-engineer.md",
  "engineering/engineering-wechat-mini-program-developer.md",
  "engineering/engineering-wordpress-performance.md",
  "engineering/engineering-wordpress-shopping-cart.md",
  "finance/finance-bookkeeper-controller.md",
  "finance/finance-financial-analyst.md",
  "finance/finance-fpa-analyst.md",
  "finance/finance-investment-researcher.md",
  "finance/finance-tax-strategist.md",
  "game-development/blender/blender-addon-engineer.md",
  "game-development/economy-designer.md",
  "game-development/game-audio-engineer.md",
  "game-development/game-designer.md",
  "game-development/godot/godot-gameplay-scripter.md",
  "game-development/godot/godot-multiplayer-engineer.md",
  "game-development/godot/godot-shader-developer.md",
  "game-development/level-designer.md",
  "game-development/narrative-designer.md",
  "game-development/roblox-studio/roblox-avatar-creator.md",
  "game-development/roblox-studio/roblox-experience-designer.md",
  "game-development/roblox-studio/roblox-systems-scripter.md",
  "game-development/technical-artist.md",
  "game-development/unity/unity-architect.md",
  "game-development/unity/unity-editor-tool-developer.md",
  "game-development/unity/unity-multiplayer-engineer.md",
  "game-development/unity/unity-shader-graph-artist.md",
  "game-development/unreal-engine/unreal-multiplayer-architect.md",
  "game-development/unreal-engine/unreal-systems-engineer.md",
  "game-development/unreal-engine/unreal-technical-artist.md",
  "game-development/unreal-engine/unreal-world-builder.md",
  "gis/gis-3d-scene-developer.md",
  "gis/gis-analyst.md",
  "gis/gis-bim-specialist.md",
  "gis/gis-cartography-designer.md",
  "gis/gis-drone-reality-mapping.md",
  "gis/gis-geoai-ml-engineer.md",
  "gis/gis-geoprocessing-specialist.md",
  "gis/gis-qa-engineer.md",
  "gis/gis-solution-engineer.md",
  "gis/gis-spatial-data-engineer.md",
  "gis/gis-spatial-data-scientist.md",
  "gis/gis-technical-consultant.md",
  "gis/gis-web-gis-developer.md",
  "healthcare/healthcare-clinical-evidence-agent.md",
  "healthcare/healthcare-innovation-strategist.md",
  "healthcare/healthcare-sovereign-health-systems-agent.md",
  "integrations/README.md",
  "integrations/aider/README.md",
  "integrations/antigravity/README.md",
  "integrations/claude-code/README.md",
  "integrations/codex/README.md",
  "integrations/cursor/README.md",
  "integrations/dsh/README.md",
  "integrations/gemini-cli/README.md",
  "integrations/github-copilot/README.md",
  "integrations/hermes/README.md",
  "integrations/kimi/README.md",
  "integrations/mcp-memory/README.md",
  "integrations/mcp-memory/backend-architect-with-memory.md",
  "integrations/openclaw/README.md",
  "integrations/opencode/README.md",
  "integrations/qwen/README.md",
  "integrations/vibe/README.md",
  "integrations/windsurf/README.md",
  "integrations/zcode/README.md",
  "marketing/marketing-aeo-foundations.md",
  "marketing/marketing-agentic-search-optimizer.md",
  "marketing/marketing-ai-citation-strategist.md",
  "marketing/marketing-app-store-optimizer.md",
  "marketing/marketing-baidu-seo-specialist.md",
  "marketing/marketing-bilibili-content-strategist.md",
  "marketing/marketing-book-co-author.md",
  "marketing/marketing-carousel-growth-engine.md",
  "marketing/marketing-china-ecommerce-operator.md",
  "marketing/marketing-china-market-localization-strategist.md",
  "marketing/marketing-content-creator.md",
  "marketing/marketing-cross-border-ecommerce.md",
  "marketing/marketing-developer-community-builder.md",
  "marketing/marketing-douyin-strategist.md",
  "marketing/marketing-email-strategist.md",
  "marketing/marketing-global-podcast-strategist.md",
  "marketing/marketing-growth-hacker.md",
  "marketing/marketing-instagram-curator.md",
  "marketing/marketing-kuaishou-strategist.md",
  "marketing/marketing-linkedin-content-creator.md",
  "marketing/marketing-livestream-commerce-coach.md",
  "marketing/marketing-multi-platform-publisher.md",
  "marketing/marketing-podcast-strategist.md",
  "marketing/marketing-pr-communications-manager.md",
  "marketing/marketing-private-domain-operator.md",
  "marketing/marketing-reddit-community-builder.md",
  "marketing/marketing-seo-specialist.md",
  "marketing/marketing-short-video-editing-coach.md",
  "marketing/marketing-social-media-strategist.md",
  "marketing/marketing-tiktok-strategist.md",
  "marketing/marketing-twitter-engager.md",
  "marketing/marketing-video-optimization-specialist.md",
  "marketing/marketing-wechat-official-account.md",
  "marketing/marketing-weibo-strategist.md",
  "marketing/marketing-x-twitter-intelligence-analyst.md",
  "marketing/marketing-xiaohongshu-specialist.md",
  "marketing/marketing-zhihu-strategist.md",
  "paid-media/paid-media-auditor.md",
  "paid-media/paid-media-creative-strategist.md",
  "paid-media/paid-media-paid-social-strategist.md",
  "paid-media/paid-media-ppc-strategist.md",
  "paid-media/paid-media-programmatic-buyer.md",
  "paid-media/paid-media-search-query-analyst.md",
  "paid-media/paid-media-tracking-specialist.md",
  "product/product-behavioral-nudge-engine.md",
  "product/product-dx-engineer.md",
  "product/product-feedback-synthesizer.md",
  "product/product-manager.md",
  "product/product-sprint-prioritizer.md",
  "product/product-trend-researcher.md",
  "project-management/project-management-experiment-tracker.md",
  "project-management/project-management-jira-workflow-steward.md",
  "project-management/project-management-meeting-notes-specialist.md",
  "project-management/project-management-project-shepherd.md",
  "project-management/project-management-studio-operations.md",
  "project-management/project-management-studio-producer.md",
  "project-management/project-manager-senior.md",
  "research/research-synthesist.md",
  "sales/sales-account-strategist.md",
  "sales/sales-coach.md",
  "sales/sales-deal-strategist.md",
  "sales/sales-discovery-coach.md",
  "sales/sales-engineer.md",
  "sales/sales-offer-lead-gen-strategist.md",
  "sales/sales-outbound-strategist.md",
  "sales/sales-pipeline-analyst.md",
  "sales/sales-proposal-strategist.md",
  "security/security-ai-generated-code-auditor.md",
  "security/security-appsec-engineer.md",
  "security/security-architect.md",
  "security/security-blockchain-security-auditor.md",
  "security/security-cloud-security-architect.md",
  "security/security-compliance-auditor.md",
  "security/security-incident-responder.md",
  "security/security-penetration-tester.md",
  "security/security-secrets-credential-engineer.md",
  "security/security-senior-secops.md",
  "security/security-threat-detection-engineer.md",
  "security/security-threat-intelligence-analyst.md",
  "spatial-computing/macos-spatial-metal-engineer.md",
  "spatial-computing/terminal-integration-specialist.md",
  "spatial-computing/visionos-spatial-engineer.md",
  "spatial-computing/xr-cockpit-interaction-specialist.md",
  "spatial-computing/xr-immersive-developer.md",
  "spatial-computing/xr-interface-architect.md",
  "specialized/accounts-payable-agent.md",
  "specialized/agentic-identity-trust.md",
  "specialized/agents-orchestrator.md",
  "specialized/automation-governance-architect.md",
  "specialized/business-strategist.md",
  "specialized/change-management-consultant.md",
  "specialized/chief-financial-officer.md",
  "specialized/corporate-training-designer.md",
  "specialized/customer-service.md",
  "specialized/customer-success-manager.md",
  "specialized/data-consolidation-agent.md",
  "specialized/data-privacy-officer.md",
  "specialized/esg-sustainability-officer.md",
  "specialized/government-digital-presales-consultant.md",
  "specialized/grant-writer.md",
  "specialized/healthcare-aging-parent-care-companion.md",
  "specialized/healthcare-customer-service.md",
  "specialized/healthcare-marketing-compliance.md",
  "specialized/hospitality-guest-services.md",
  "specialized/hr-onboarding.md",
  "specialized/identity-graph-operator.md",
  "specialized/language-translator.md",
  "specialized/legal-billing-time-tracking.md",
  "specialized/legal-client-intake.md",
  "specialized/legal-document-review.md",
  "specialized/loan-officer-assistant.md",
  "specialized/lsp-index-engineer.md",
  "specialized/ma-integration-manager.md",
  "specialized/medical-billing-coding-specialist.md",
  "specialized/operations-manager.md",
  "specialized/organizational-psychologist.md",
  "specialized/personal-growth-mentor.md",
  "specialized/real-estate-buyer-seller.md",
  "specialized/recruitment-specialist.md",
  "specialized/report-distribution-agent.md",
  "specialized/resume-tailor.md",
  "specialized/retail-customer-returns.md",
  "specialized/sales-data-extraction-agent.md",
  "specialized/sales-outreach.md",
  "specialized/specialized-chief-of-staff.md",
  "specialized/specialized-civil-engineer.md",
  "specialized/specialized-codebase-archaeologist.md",
  "specialized/specialized-cultural-intelligence-strategist.md",
  "specialized/specialized-developer-advocate.md",
  "specialized/specialized-document-generator.md",
  "specialized/specialized-fedramp-rmf-compliance.md",
  "specialized/specialized-focus-music-architect.md",
  "specialized/specialized-french-consulting-market.md",
  "specialized/specialized-korean-business-navigator.md",
  "specialized/specialized-master-plan-architect.md",
  "specialized/specialized-mcp-builder.md",
  "specialized/specialized-model-qa.md",
  "specialized/specialized-pricing-analyst.md",
  "specialized/specialized-salesforce-architect.md",
  "specialized/specialized-strategy-duel-agent.md",
  "specialized/specialized-workflow-architect.md",
  "specialized/study-abroad-advisor.md",
  "specialized/supply-chain-strategist.md",
  "specialized/zk-steward.md",
  "support/support-analytics-reporter.md",
  "support/support-executive-summary-generator.md",
  "support/support-finance-tracker.md",
  "support/support-infrastructure-maintainer.md",
  "support/support-legal-compliance-checker.md",
  "support/support-support-responder.md",
  "testing/testing-accessibility-auditor.md",
  "testing/testing-api-tester.md",
  "testing/testing-evidence-collector.md",
  "testing/testing-performance-benchmarker.md",
  "testing/testing-reality-checker.md",
  "testing/testing-test-automation-engineer.md",
  "testing/testing-test-results-analyzer.md",
  "testing/testing-tool-evaluator.md",
  "testing/testing-workflow-optimizer.md"
];

export type AgencySpecialist = {
  id: string;
  name: string;
  division: string;
  sourcePath: string;
  responsibility: string;
  source: 'agency-agents' | 'skills-claude-code';
};

const titleCase = (value: string) => value
  .replace(/\.md$/i, '')
  .replace(/^[a-z]+-/, '')
  .split('-')
  .filter(Boolean)
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join(' ');

const divisionName = (value: string) => value.split('-').map((part) => part.charAt(0).toUpperCase() + part.slice(1)).join(' ');

export const AGENCY_SPECIALISTS: AgencySpecialist[] = agencyPaths.map((sourcePath) => {
  const parts = sourcePath.split('/');
  const division = parts[0];
  const fileName = parts[parts.length - 1];
  const name = titleCase(fileName);
  return {
    id: 'agency:' + fileName.replace(/\.md$/i, ''),
    name,
    division: divisionName(division),
    sourcePath,
    source: 'agency-agents',
    responsibility: name + ' specialist for ' + divisionName(division).toLowerCase() + ' work.',
  };
});

export const SKILLS_SPECIALISTS: AgencySpecialist[] = SKILLS_AGENT_PATHS.map((sourcePath) => {
  const parts = sourcePath.split('/');
  const division = parts[2] || 'specialized';
  const fileName = parts[parts.length - 1];
  const name = titleCase(fileName);
  return {
    id: 'skills:' + fileName.replace(/\.md$/i, ''),
    name,
    division: divisionName(division),
    sourcePath,
    source: 'skills-claude-code',
    responsibility: name + ' specialist for ' + divisionName(division).toLowerCase() + ' work. Prompt text remains external pending explicit licence confirmation.',
  };
});

export const ALL_AGENCY_SPECIALISTS: AgencySpecialist[] = [...AGENCY_SPECIALISTS, ...SKILLS_SPECIALISTS];
export const AGENCY_AGENT_COUNT = ALL_AGENCY_SPECIALISTS.length;
export const AGENCY_DIVISIONS = [...new Set(ALL_AGENCY_SPECIALISTS.map((agent) => agent.division))].sort();
export const AGENCY_SOURCE_COUNTS = {
  agencyAgents: AGENCY_SPECIALISTS.length,
  skillsClaudeCode: SKILLS_SPECIALISTS.length,
  skillsSourceCommit: SKILLS_AGENT_SOURCE_COMMIT,
  skillsSourceUrl: SKILLS_AGENT_SOURCE_URL,
};

export function selectAgencySpecialists(request: string, limit = 6): AgencySpecialist[] {
  const tokens = request.toLowerCase().split(/[^a-z0-9]+/).filter((token) => token.length > 2);
  const scored = ALL_AGENCY_SPECIALISTS.map((agent) => {
    const haystack = (agent.id + ' ' + agent.name + ' ' + agent.division).toLowerCase();
    const score = tokens.reduce((total, token) => total + (haystack.includes(token) ? (agent.division.toLowerCase().includes(token) ? 2 : 3) : 0), 0);
    return { agent, score };
  }).sort((a, b) => b.score - a.score || a.agent.name.localeCompare(b.agent.name));
  const selected = scored.filter((item) => item.score > 0).slice(0, limit).map((item) => item.agent);
  if (selected.length >= Math.min(3, limit)) return selected;
  const defaults = ['Software Architect', 'Frontend Developer', 'Backend Architect', 'UX Architect', 'Code Reviewer', 'DevOps Automator'];
  for (const name of defaults) {
    const match = ALL_AGENCY_SPECIALISTS.find((agent) => agent.name.toLowerCase() === name.toLowerCase());
    if (match && !selected.some((agent) => agent.id === match.id)) selected.push(match);
    if (selected.length >= limit) break;
  }
  return selected.slice(0, limit);
}


export function searchAgencySpecialists(options: { search?: string; division?: string; source?: string; page?: number; pageSize?: number } = {}) {
  const search = (options.search ?? '').trim().toLowerCase().slice(0, 120);
  const division = (options.division ?? '').trim().toLowerCase();
  const source = (options.source ?? '').trim().toLowerCase();
  const pageSize = Math.max(1, Math.min(100, Math.floor(options.pageSize ?? 20) || 20));
  const page = Math.max(1, Math.floor(options.page ?? 1) || 1);
  const filtered = ALL_AGENCY_SPECIALISTS.filter((agent) => {
    const matchesDivision = !division || agent.division.toLowerCase() === division;
    const matchesSearch = !search || (agent.name + ' ' + agent.division + ' ' + agent.id).toLowerCase().includes(search);
    const matchesSource = !source || agent.source === source;
    return matchesDivision && matchesSearch && matchesSource;
  });
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, pages);
  return {
    agents: filtered.slice((safePage - 1) * pageSize, safePage * pageSize),
    total: filtered.length,
    page: safePage,
    pageSize,
    pages,
  };
}
