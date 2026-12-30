# KanbanKita monetization and launch plan

Agreed 30 December 2026. Starting point: payment gateway integrated, not publicly launched, no paying customers.

## Goal
One outside customer pays for any plan or add-on, without a refund, by **31 March 2027**. The owner's own test payment does not count.

## Audience
1. Small teams of 9–15 people, who already need the Tim plan.
2. Enterprise IT, only through team leads already known. Nothing custom-built for them yet.

## Pricing rule
Everything free today stays free. Selected new features can be paid, including for teams under 8.
Headline: **"Gratis sampai 8 orang. Bayar per tim, bukan per orang."**

## What is sold

| Offer | Price | Status |
|---|---|---|
| Tim plan | Rp 299.000/month | Built; needs a real payment test |
| Storage add-ons | +10 GB Rp 29.000/month, +50 GB Rp 99.000/month; annual at 10× monthly | Build before launch |
| AI Asisten | Planned Rp 49.000/workspace/month | Test demand before building |

### Storage add-on rules
- Prepaid for 1 or 12 months, with no auto-renewal.
- Applies to one workspace; several can be stacked.
- Available on every plan, including Gratis.
- Runs on its own dates, separate from the plan.
- On expiry, files stay accessible. New uploads pause if the workspace is over its limit.
- `/harga` shows add-on prices only once they can be bought.

### AI Asisten rules (if built)
- Available on any plan, including Gratis.
- 100 notes → tasks uses per month, with a hard stop at the limit.
- Trial of 7 days or 10 uses, whichever ends first.
- Notes → tasks ships first. Document assessment is priced later.
- Until it ships, show the price as "harga rencana" and take no payment.
- Check the provider's current rates before charging. Total usage costs stay under Rp 500.000/month.
- Details: [ai_assistant_paid_1week.md](ai_assistant_paid_1week.md). The price, limits and trial here take precedence.

## Before launch: 25 January 2027
In priority order; cut from the bottom if time runs short. Capacity is one person at 10–15 hours a week.

- [ ] 1. Make one real Rp 299.000 payment. Check that the plan activates and the money arrives in Midtrans.
- [x] 2. Correct the pricing copy and publish the new headline.
- [x] 3. Add the AI Asisten "coming soon" button with its planned price, and record who clicks. It is in the app sidebar; `/founder` lists who asked and counts teams, without the founder's own clicks.
- [ ] 4. Build the storage add-on purchase flow. If it slips, launch without it and keep the prices hidden.
- [ ] 5. Add an in-app banner for admins 7 days before a plan or add-on expires. It can ship after launch, but before the first customer's renewal. Message early customers personally on WhatsApp.

## After launch
- Contact 30 teams of 9–15 people directly, and personally set up 10, including Trello or ClickUp imports.
- Pause the YouTube build video until after launch. Use the finished teaser in outreach.

## Decision: 22 February 2027
- Build AI Asisten only if at least 5 different teams click "Notify me" **and** 2 say directly that they would pay the listed price.
- Otherwise, keep selling the Tim plan and ask why teams passed.
- If none of the 10 teams is active each week, fix that first, even if the click target is met.

## Not now
Report exports, client or guest access, paid WhatsApp notifications, automations and recurring tasks, automated renewal emails, and charging for existing workflow or scheduling features.
