/**
 * The regulated-industry lock (founder decision 5, 2026-11-29; docs/DEPLOI_ASSESSMENT.md C7).
 *
 * Healthcare, legal and financial organizations run in forced Approval Mode: no agent may act on its own. Every
 * change, publication, message or review reply waits for a person's approval, whatever the owner chose. Enforced at:
 *   - lib/autonomy/index.ts modeFor and lib/events/loop.ts effectiveMode: the mode a loop runs in is ask_first
 *   - lib/autonomy/settings.ts setMode: "act and tell" is refused; listModes shows every action as ask_first
 *   - lib/engine/authorize.ts authorizeAgentAction: any "without asking" tier is denied at the moment of acting
 *     (code 'regulated'), so a grant edited in the database still cannot act alone
 *   - lib/agents/run.ts: an autonomous grant runs like review mode (every change waits for approval)
 * No patient, client or account data is ever ingested for these organizations (policy, docs/DEPLOI_ASSESSMENT.md C7).
 *
 * The class is self-declared at sign-up (industry_source 'self_declared') and correctable by staff ('staff').
 * Not declared: the organization's name is checked for regulated terms; a match is treated as regulated until staff
 * confirm otherwise. Self-declaring "general" does not override a regulated name: only staff can clear that.
 */
import type { Db } from '../db'

export const INDUSTRY_CLASSES = ['general', 'healthcare', 'legal', 'financial'] as const
export type IndustryClass = typeof INDUSTRY_CLASSES[number]
export const REGULATED: readonly IndustryClass[] = ['healthcare', 'legal', 'financial']
export const isIndustryClass = (v: unknown): v is IndustryClass => typeof v === 'string' && (INDUSTRY_CLASSES as readonly string[]).includes(v)
export const isRegulated = (c: IndustryClass | null | undefined) => Boolean(c && REGULATED.includes(c))

const TERMS: Record<Exclude<IndustryClass, 'general'>, RegExp> = {
  healthcare: /\b(health|healthcare|home ?care|homecare|hospice|clinic|clinics|medical|medicine|dental|dentist|dentistry|orthodont\w*|pediatric\w*|therapy|therapist|therap\w*|aba|autism|behavio(u)?ral|counsel(l)?ing|psychiatr\w*|psycholog\w*|mental health|chiropract\w*|physio\w*|pharmacy|pharmac\w*|nursing|nurse|hospital|optometr\w*|dermatolog\w*|urgent care|wellness center|med ?spa|rehab\w*|caregiv\w*|patient\w*|medicaid|medicare|claims?)\b/i,
  legal: /\b(law|lawyer|lawyers|attorney|attorneys|legal|law firm|esq|solicitor|paralegal|litigation|notary|immigration services)\b/i,
  financial: /\b(bank|banking|credit union|lending|lender|loan|loans|mortgage|insurance|insurer|financial|finance|wealth|investment|investments|invest|advisor|advisors|adviser|brokerage|broker|tax|taxes|accounting|accountant|cpa|bookkeep\w*|payroll|fintech|capital)\b/i,
}

/** The regulated class a piece of text suggests (organization name, website title), or null. Healthcare wins ties. */
export function inferIndustry(text: string | null | undefined): Exclude<IndustryClass, 'general'> | null {
  const t = (text ?? '').slice(0, 500)
  for (const c of ['healthcare', 'legal', 'financial'] as const) if (TERMS[c].test(t)) return c
  return null
}

export type OrgIndustry = { cls: IndustryClass | null; source: 'self_declared' | 'staff' | 'inferred' | 'none'; regulated: boolean }

/** The organization's class and whether the lock applies. Fails closed: an unreadable row is treated as regulated. */
export async function orgIndustry(db: Db, orgId: string): Promise<OrgIndustry> {
  let r: { name: string | null; industry_class: string | null; industry_source: string | null } | null
  try {
    r = await db.one('select name, industry_class, industry_source from agencies where id = $1', [orgId])
  } catch { return { cls: null, source: 'none', regulated: true } }
  if (!r) return { cls: null, source: 'none', regulated: false }
  const declared = isIndustryClass(r.industry_class) ? r.industry_class : null
  const inferred = inferIndustry(r.name)
  if (declared && r.industry_source === 'staff') return { cls: declared, source: 'staff', regulated: isRegulated(declared) }
  if (declared && isRegulated(declared)) return { cls: declared, source: 'self_declared', regulated: true }
  if (inferred) return { cls: inferred, source: 'inferred', regulated: true }
  if (declared) return { cls: declared, source: 'self_declared', regulated: false }
  return { cls: null, source: 'none', regulated: false }
}

export const regulatedReason = (c: IndustryClass | null) =>
  `${c ?? 'regulated'} businesses run in Approval Mode: every change and message waits for a person's approval`

/** Record a self-declared class at sign-up (never overrides a staff decision). */
export async function declareIndustry(db: Db, orgId: string, cls: IndustryClass, by: string) {
  await db.query(`update agencies set industry_class = $2, industry_source = 'self_declared', industry_set_by = $3, industry_set_at = now()
    where id = $1 and coalesce(industry_source, '') <> 'staff'`, [orgId, cls, by.slice(0, 160)])
}

/** Staff: set or confirm the class. This is the only way to clear a regulated inference. */
export async function setIndustryByStaff(db: Db, orgId: string, cls: IndustryClass, staffLabel: string) {
  if (!isIndustryClass(cls)) throw new Error('unknown industry class')
  await db.query(`update agencies set industry_class = $2, industry_source = 'staff', industry_set_by = $3, industry_set_at = now() where id = $1`, [orgId, cls, staffLabel.slice(0, 160)])
}

/**
 * health_privacy: text a healthcare organization's agent drafts (a review reply, a message, a post) must not confirm
 * that someone is a patient or mention their care. Returns the phrases found; any match means the draft is held
 * for a person to rewrite. Used for every healthcare draft before it is shown for approval.
 */
const HEALTH_PRIVACY: RegExp[] = [
  /\b(as|being|became|become) (a|our) (valued )?(patient|client)s?\b/i,
  /\byour (visit|appointment|treatment|diagnosis|therapy|session|procedure|surgery|prescription|medication|care plan|test results?|condition|symptoms|recovery|insurance claim)s?\b/i,
  /\b(we|our (team|staff|doctors?|therapists?|nurses?)) (treated|saw|examined|diagnosed|cared for|helped) (you|your (child|son|daughter|mother|father|parent|family))\b/i,
  /\b(thank you|thanks) for (choosing|trusting) (us|our (clinic|practice|office|team)) (with|for) (your|the) (care|treatment|health|child)\b/i,
  /\b(medical records?|patient (files?|portal|id|number))\b/i,
]
export function healthPrivacyViolations(text: string): string[] {
  const out: string[] = []
  for (const re of HEALTH_PRIVACY) { const m = re.exec(text ?? ''); if (m) out.push(m[0]) }
  return out
}
