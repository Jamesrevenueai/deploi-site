/**
 * Regulated industries: healthcare, legal and financial businesses (founder decision 2026-11-29).
 *
 * FORCED APPROVAL MODE. For an organization whose `agencies.industry_class` is regulated, nothing an agent does
 * runs on its own: every store change, email, text, publication and pack action waits for a person's approval,
 * whatever the owner's settings, the agent's autonomy level or a standing grant say. Enforced in code at every
 * place an agent system decides whether it may act alone:
 *   lib/agents/plan.ts           qualifies()             engine store corrections go to review
 *   lib/engine/authorize.ts      authorizeAgentAction()  a "without asking" tier is refused (backstop, at the moment of acting)
 *   lib/autonomy/index.ts        modeFor()               every action type reads ask_first
 *   lib/autonomy/settings.ts     setMode()               act_and_tell cannot be chosen
 *   lib/events/loop.ts           effectiveMode()         pack loops (Office, phone, commerce) ask first
 *   lib/library/actions.ts       runner                  library auto-run grants are ignored
 *   lib/library/switches.ts      grantAutoRun()          auto-run grants cannot be created
 *
 * NO PATIENT, CLIENT OR ACCOUNT DATA. Healthcare organizations cannot enable the Office product (it reads inbound
 * messages, CRM contacts and calls), so no lead follow-up, inbox reading or CRM sync runs for them
 * (lib/products/index.ts). Deploi never asks for or stores patient records.
 *
 * Unknown values never weaken the rule: the column is constrained to the four classes, and a read that fails
 * throws (the caller's action fails closed) rather than answering "general".
 */
import type { Db } from '../db'

import { INDUSTRY_CLASSES, type IndustryClass } from './industry'
export { INDUSTRY_CLASSES, classifyIndustry, classForSignup, SIGNUP_INDUSTRIES, type IndustryClass } from './industry'
export const isIndustryClass = (v: unknown): v is IndustryClass => typeof v === 'string' && (INDUSTRY_CLASSES as readonly string[]).includes(v)
export const isRegulatedClass = (c: IndustryClass) => c !== 'general'

export const REGULATED_REASON = 'this business is in a regulated industry (healthcare, legal or financial), so every action waits for a person\'s approval'
export const HEALTHCARE_DATA_REASON = 'Deploi does not handle patient information, so features that read messages, contacts or calls are not available for healthcare businesses'

export async function industryClassOf(db: Db, orgId: string): Promise<IndustryClass> {
  const r = await db.one<{ industry_class: string }>('select industry_class from agencies where id = $1', [orgId])
  if (!r) return 'general' // no such organization: every caller refuses on its own for that
  if (!isIndustryClass(r.industry_class)) throw new Error('unknown industry class')
  return r.industry_class
}

export async function isRegulated(db: Db, orgId: string): Promise<boolean> {
  return isRegulatedClass(await industryClassOf(db, orgId))
}
