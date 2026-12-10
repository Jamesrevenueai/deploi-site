/**
 * Industry classification with no dependencies, shared by the app (lib/compliance/regulated.ts) and the website
 * (src/pages/GrowthAudit.tsx), so both apply the same rule.
 */
export const INDUSTRY_CLASSES = ['general', 'healthcare', 'legal', 'financial'] as const
export type IndustryClass = (typeof INDUSTRY_CLASSES)[number]

const HEALTH = /\b(health|healthcare|medical|medicine|clinic|clinics|hospital|hospice|dental|dentist|orthodont\w*|chiropract\w*|physio\w*|physical therap\w*|therap\w*|aba|autism|behavio(u)?ral|mental health|psychiatr\w*|psycholog\w*|counsel(l)?ing|pharmac\w*|nurs(e|ing)|home care|home health|caregiv\w*|optometr\w*|dermatolog\w*|pediatric\w*|paediatric\w*|urgent care|med ?spa|telehealth|doctor|physician|patients?)\b/i
const LEGAL = /\b(law|laws|legal|lawyer\w*|attorney\w*|solicitor\w*|barrister\w*|paralegal\w*|notary|litigation|immigration services)\b/i
const FINANCIAL = /\b(bank|banking|financ\w*|insurance|insurer|invest\w*|wealth|accountant\w*|accounting|bookkeep\w*|tax|taxes|cpa|credit|lending|lender|loans?|mortgage\w*|brokerage|broker-dealer|fintech|payments? processing|crypto\w*)\b/i

/**
 * The class for a self-declared industry. Health first: when a description matches more than one class
 * (e.g. "health insurance"), the stricter data rule (no patient data) wins.
 */
export function classifyIndustry(text: unknown): IndustryClass {
  const t = typeof text === 'string' ? text.slice(0, 200) : ''
  if (HEALTH.test(t)) return 'healthcare'
  if (LEGAL.test(t)) return 'legal'
  if (FINANCIAL.test(t)) return 'financial'
  return 'general'
}

/** Industries offered at sign-up; anything else is typed and classified with classifyIndustry. */
export const SIGNUP_INDUSTRIES: { value: string; label: string }[] = [
  { value: 'online_store', label: 'Online store / e-commerce' },
  { value: 'home_services', label: 'Home services (HVAC, plumbing, roofing, cleaning…)' },
  { value: 'real_estate', label: 'Real estate / property management' },
  { value: 'restaurant', label: 'Restaurant / hospitality' },
  { value: 'professional_services', label: 'Professional services (agency, consulting…)' },
  { value: 'healthcare', label: 'Healthcare, therapy or dental' },
  { value: 'legal', label: 'Legal services' },
  { value: 'financial', label: 'Financial, insurance or accounting' },
  { value: 'other', label: 'Something else' },
]

export function classForSignup(choice: unknown, other: unknown): { cls: IndustryClass; label: string } {
  const c = typeof choice === 'string' ? choice : ''
  const opt = SIGNUP_INDUSTRIES.find(o => o.value === c)
  const typed = typeof other === 'string' ? other.trim().replace(/\s+/g, ' ').slice(0, 120) : ''
  if (c === 'healthcare' || c === 'legal' || c === 'financial') return { cls: c, label: opt!.label }
  const label = c === 'other' || !opt ? typed || 'Something else' : opt.label
  // a typed description (or a general choice with a regulated description) is classified; it can only make the rule stricter
  return { cls: classifyIndustry(`${c === 'other' || !opt ? '' : opt.label} ${typed}`), label }
}
