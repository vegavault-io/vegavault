# VegaVault — Open Collective onboarding runbook

> How to get VegaVault funded through **Open Collective**, fiscally hosted by the **Open Source Collective (OSC)** — a 501(c)(6) nonprofit. This is the "get rolling" checklist plus ready-to-use copy. Cross-refs: `COMPLIANCE.md` (§3, §8). *Not legal/tax advice — confirm the money handling with a CPA.*

## The one rule that governs the wording

VegaVault is **non-commercial and open-source**; costs are covered by **optional contributions** held by a nonprofit host. **Contributions are NOT tax-deductible** (OSC is 501(c)(6), not a 501(c)(3) charity). Everywhere you ask for money, say **"support / sponsor / help cover server costs"** — never *"donate to our nonprofit,"* *"charity,"* or *"tax-deductible."*

Host fee: **flat 10%** on incoming funds. No setup fees, no minimums, no other charges.

---

## Phase 1 — Make the repo OSC-ready (prerequisites)

OSC needs a genuinely open-source project. Do these before (or as part of) applying:

1. **License** — ✅ done: `LICENSE` (MIT) is in the repo root. (Covers the code only; data keeps its own terms.)
2. **Move to a GitHub organization** (you chose GitHub). Create an org (e.g. `vegavault`), move/mirror the repo there. OSC and GitHub Sponsors both want an **org-owned** repo, not a personal one. **Add a second admin/maintainer** — OSC prefers 2+.
3. **Keep restricted data OUT of the public repo** (this is the big one):
   - Ensure `dataSets/sources/**` (GEIPAN, and the Italy/Chile/Canada/etc. scraped mirrors) and any rights-constrained data are **git-ignored and absent from git history**. Per `CLAUDE.md` you already never commit raw archives, so this should hold — **verify** it (`git log --all -- dataSets/sources` should be empty of bulk data; if not, scrub with `git filter-repo`).
   - The app should load restricted data from the private mirror / Supabase, not from the public tree.
4. **Rotate/restrict secrets before the repo is public:**
   - **Cesium ion token** → domain-restrict it in the ion dashboard (limit to your Netlify domains).
   - **Supabase** → confirm RLS is on for public tables; ensure **no `service_role` key** is anywhere in the repo (the anon key is fine/public).
   - Scrub any secret that was ever committed (`git filter-repo` / BFG), then rotate it.
5. **Community files** — ✅ included: `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md` (contact address: `team@vegavault.io`). Add a short **README** describing the project, the **code = MIT / data = see COMPLIANCE.md** split, and a **Support** section (copy in Phase 4).
   - Note: `.github/FUNDING.yml` is included — it adds the Sponsor button once the Collective exists.

---

## Phase 2 — Create the Collective + apply to OSC

1. Go to **https://opencollective.com/opensource/apply/intro** (or opencollective.com → *Create a Collective* → *Open Source*).
2. Choose **"verify using GitHub"** and connect the **GitHub org/repo**. If the project clearly meets the criteria (OSI license + active development), approval is often **automatic**.
3. Pick the slug **`vegavault`** → your page becomes `opencollective.com/vegavault`.
4. Fill the application with the answers below.

### Draft application answers (edit to taste)

| Field | Suggested answer |
|---|---|
| **Collective name** | VegaVault |
| **Handle / slug** | vegavault |
| **What does your project do?** | VegaVault is a free, open-source web atlas that maps declassified and public-record UAP reports onto a 3D globe — every record cited and deep-linked to its official government/archive source. Non-commercial, provenance-first. |
| **Repository** | https://github.com/&lt;your-org&gt;/vegavault |
| **License** | MIT |
| **How will funds be used?** | To cover hosting and data/API costs that keep the atlas online — Netlify, Supabase, Cesium ion, map tiles. No salaries at this stage; costs reimbursed transparently through the ledger. |
| **Tags** | open-source, open-data, uap, mapping, cesium, transparency, civic-tech |
| **Admins** | you + a second maintainer |

---

## Phase 3 — (Optional) GitHub Sponsors → same Collective

If you want a "Sponsor" button on GitHub that flows into the same balance:

1. Go to **github.com/sponsors**, enroll the **GitHub organization** (not a personal account).
2. Select **"This organization is using a fiscal host"** → choose **Open Source Collective**.
3. Funds are added to your Collective balance monthly, minus the 10% fee.
4. Uncomment the `github:` line in `.github/FUNDING.yml` with your org handle.

---

## Phase 4 — Wire "Support" into the app + README

Add a Support link/button pointing at `https://opencollective.com/vegavault`. Use this copy (compliant framing):

> **Support VegaVault**
> VegaVault is a free, non-commercial, open-source atlas of declassified UAP records. It isn't sold or monetized — running costs (hosting, map and data APIs) are covered by optional contributions to our **Open Collective**, held by the **Open Source Collective**, a 501(c)(6) nonprofit fiscal host. **Contributions are not tax-deductible.** Every contribution and every expense is public on the ledger.
> **[ Support on Open Collective → ]**

README snippet:

```markdown
## Support
VegaVault runs on optional contributions via [Open Collective](https://opencollective.com/vegavault)
(fiscally hosted by the Open Source Collective, a 501(c)(6) nonprofit). Contributions cover
hosting/API costs and are **not tax-deductible**.

## License
Code: [MIT](LICENSE). Data: each source keeps its own terms — see [COMPLIANCE.md](COMPLIANCE.md).
Rights-constrained datasets are not included in this repository.
```

---

## Phase 5 — Get the money out (spend it on the bills)

- OSC holds the funds; you **draw them down as expenses** on the Collective:
  - **Reimbursement** — you paid a hosting/API bill, upload the receipt → paid back. Not income; no 1099.
  - **Invoice** — bill the Collective for work/services (e.g. via Teluric LLC). Taxable; OSC issues a **1099** over **$600/yr** and needs a **W-9**.
- For the recurring server bills, prefer **reimbursements** (clean cost pass-through). Everything is on the public ledger.

---

## Compliance reminders (don't skip)

- **Never** market it as a nonprofit/charity or "tax-deductible." "Support," not "donate."
- **Restricted data stays out of the public repo** — a public repo bundling GEIPAN etc. worsens the redistribution exposure (`COMPLIANCE.md` §4).
- Funding is **separate from** the content-rights posture: VegaVault uses **notice-and-takedown** (team@vegavault.io) rather than pre-clearance emails (D-030), so **nothing here gates on permission replies**. Keep restricted **bulk data** out of the public repo regardless (`COMPLIANCE.md` §0.5, §4).

---

## Quick checklist

- [ ] `LICENSE` (MIT) at repo root ✅
- [ ] Repo moved to a **GitHub org** + a **2nd admin** added
- [ ] Restricted data confirmed **absent from public tree + git history**
- [ ] **Cesium ion token domain-restricted**; no Supabase service key in repo; secrets rotated
- [ ] `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, README (with License + Support) present
- [ ] Applied at opencollective.com/opensource (verify via GitHub) → slug `vegavault`
- [ ] (Optional) GitHub Sponsors enrolled on the org → Open Source Collective
- [ ] "Support" link live in the app → opencollective.com/vegavault
- [ ] First hosting bill submitted as a **reimbursement**
