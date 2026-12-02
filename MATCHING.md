# Consortium matching pilot

The matcher at `matcher.html` suggests partner **organisations** from CORDIS consortium participation records. The five Bocconi researchers are manually curated search starting points. They have not endorsed the tool. No automatic publication-author matching, contact scraping, external AI request, or personal suitability prediction is performed.

## Sources and scope

- Official CORDIS Horizon Europe CSV archive retrieved 26 November 2026; HTTP Last-Modified 10 November 2026. The archive SHA-256 and exact counts are in `data/matcher-manifest.json`.
- Include non-terminated RIA, IA, CSA and joint-undertaking equivalents with at least three listed organisations. Exclude ended participation rows. This is a corpus construction rule, not a call-eligibility test. Single-investigator ERC projects are excluded.
- Identify organisations by exact CORDIS organisation ID. Do not combine affiliates. Exclude Bocconi (999838850) from recommendations.
- Prior Bocconi connection means co-participation on a project in this same filtered corpus, not a verified direct relationship or a complete university collaboration history.
- Five official institutional profiles are summarised in `data/researcher-profiles.json`, each with URL and verification date. Profiles cover Bosetti, Profeta, Gennaioli, Percoco and Tarricone. Publication records are not merged automatically.
- The example topic HORIZON-CL2-2027-01-TRANSFO-01 concerns nature-positive urban environments and social inclusion. Dates and published outcomes were checked on EFSA's official page on 26 November 2026. Suggested expertise labels are our interpretation, not mandatory call requirements. See `data/matcher-call.json`.
- The new corpus does not refresh or overwrite the separately dated Bocconi portfolio or proposal-success benchmarks.

## Search and scoring

Two reproducible retrieval modes are available: experimental unsupervised ML topic matching (the UI default) and the original deterministic keyword baseline. Both support English descriptions. The following paragraph describes the keyword baseline. The tokenizer removes accents, lowercases, retains alphabetic words of at least three characters, removes a published stop list and deduplicates terms. Search expands simple singular/plural variants. Unsupported terms remain in the coverage denominator so they cannot silently inflate match quality.

For N corpus projects and document frequency df of each idea term, its weight is `ln(1 + (N+1)/(df+1))`. Idea coverage for a project is the sum of weights of its matched idea terms divided by the sum of all idea-term weights. The full project title, objective, keywords and EuroSciVoc fields are indexed. Repeated keyword stuffing does not increase coverage.

In keyword mode, a candidate must appear in a relevant project. Projects need at least 12% weighted idea coverage and, for queries of four or more terms, at least two matched idea terms. Researcher profile terms alone never retrieve candidates.

For each organisation, take its three most relevant retrieved projects (or fewer if fewer exist). Every scored component uses those same cited records:

- **Idea:** the idea weight × the strongest project’s weighted idea coverage (keyword mode) or latent-topic cosine similarity (ML mode).
- **Missing expertise:** the capability weight × the fraction of selected roles with keyword evidence in at least one cited project. At least one selected role must match.
- **Researcher profile:** the profile weight × the strongest cited project’s profile-tag coverage (keyword mode) or topic similarity to the profile terms (ML mode).

The UI defaults to the illustrative 43/43/14 preset; the baseline is 60/30/10. The no-capability fallbacks are described below. Round the sum to an integer and cap at 100. Ties use unrounded idea score and organisation name. The role keyword dictionary is public in `matcher-engine.js`.

Scores measure evidence overlap only. They are not calibrated probabilities, funding chances, researcher assessments or verified organisational capabilities. Shared project text does not show which participant delivered a particular work package. Current capacity, conflicts, interest, legal eligibility and the relevant human contacts require validation.

Country, type and prior-connection filters restrict organisations. The optional scheduled-date filter restricts evidence projects using today's date; it does not establish actual live activity. Selecting the example call records funding context and displays its source; the explicit example button fills a matching idea and role suggestions. The matcher does not parse or enforce full call rules.

## Shortlisting

Save up to five organisations in browser localStorage. Each saved item retains the original search context, score components, source snapshot, matched terms and project links. Storage failures fall back to an in-memory list with a warning. Export is JSON for team discussion. No messages or invitations are sent.

## Reproduce

```sh
python3 scripts/build_matcher_data.py /path/to/official-cordis-HORIZONprojects-csv.zip
python3 scripts/build_page.py
node tests/matcher.test.cjs
```

The importer is standard-library Python. For a new snapshot, update its explicit retrieval/modification metadata and verify the resulting counts. The saved archive is not committed. Parser recoveries rejoin objective semicolons only with validated trailing date and RCN anchors; repaired IDs and structurally excluded rows are recorded in the manifest.

`matcher.html` is the generated page. Keyword mode works as a standalone file; ML mode additionally fetches `data/semantic-model.json` and requires HTTP hosting. `data/matcher-corpus.json` is its evidence source. `matcher.template.html`, `matcher.css`, `matcher-engine.js` and `matcher.js` are editable. `scripts/build_page.py` rebuilds both the portfolio and matcher. No package installation is needed to browse the saved site. The page contains a complete index and is larger than the portfolio page.

## Validation and next steps

Automated checks verify organisation membership on every cited project, exact-ID exclusion, filter behaviour, date behaviour, score accounting, supported-role evidence, empty queries and deterministic ordering. These are implementation checks, not real-world relevance validation.

Before relying on the ranking, ask a funding adviser to review at least 20 researcher/idea searches, label relevant and irrelevant partners, and measure relevance among the first five results. Compare with a keyword-only baseline, inspect missed partners, refine role dictionaries and add verified work-package or publication evidence. Improve researcher coverage only with source and identity checks.

Country handling: CORDIS EL is normalised to GR. Ambiguous values (such as a multi-country field) remain in countryRaw and are unclassified for country filtering.

## Custom profiles
Choose “Enter your own profile” to supply an optional shortlist name and required English expertise (10–1,500 characters). The engine tokenises that expertise using the same stop words and matching rules as starter-profile keywords. It affects only the researcher-profile component and evidence tie-breaking; project-idea evidence is still required. Custom text is self-reported, not institutionally verified. Inputs are held in the page; saving a partner includes the profile expertise/name in its browser-local shortlist and subsequent JSON export. No server or AI service receives them. The Bocconi connection filter continues to refer to Bocconi, regardless of the custom user's affiliation.

## Experimental weighting option (2 December 2026)

The UI defaults to Experimental balanced (43 idea / 43 capability coverage / 14 profile), with Original baseline (60/30/10) available for comparison. The engine defaults to baseline for legacy callers. This preset changes weights only. The new ML mode separately changes retrieval and similarity features; the keyword baseline preserves its original thresholds. Data snapshots remain unchanged.

The balanced assumption is equal importance for idea relevance and capability coverage, with each approximately three times as important as profile overlap. Exact 3:3:1 priorities normalise to 42.857/42.857/14.286; the implementation deliberately uses rounded 43/43/14, not exact AHP weights. These are illustrative developer judgements. No expert elicitation, literature-derived numerical coefficients or recommendation-quality validation is claimed.

With no capability selections, balanced weights renormalise 43:14 to approximately 75.439/0/24.561. Baseline preserves its original 80/0/20 fallback. Each saved organisation/export records the preset, version, effective weights and score components. Existing saved records remain frozen and are labelled legacy baseline when preset metadata is absent.

Research basis (criteria and method, not percentages):
- Yang et al. (2014), A Weighted Topic Model Enhanced Approach for Complementary Collaborator Recommendation: https://aisel.aisnet.org/pacis2014/297/
- Vaez-Alaei et al. (2022), A partner selection framework for strategic alliances based on project complexity and partner's past experience: https://doi.org/10.1080/17517575.2021.1889038
- Saaty and Kułakowski (2016), Axioms of the Analytic Hierarchy Process: https://arxiv.org/abs/1605.05777

Evaluation required: elicit pairwise judgements from researchers and the Grants Office, check consistency, and compare presets on held-out expert-ranked ideas. Project-level capabilities remain proxies, not verified organisation contributions.


## Experimental ML topic matching (2 December 2026)

The committed model is trained on all 6,433 corpus projects using scikit-learn TF-IDF and 64-component TruncatedSVD (latent semantic analysis, LSA). Text includes title, objective and one occurrence of each term in that project's existing corpus index (including keyword and EuroSciVoc terms). Settings: accent stripping, lowercasing, alphabetic tokens of at least three characters, corpus stop words, sublinear TF, smoothed IDF, min_df=3, max_df=0.95, maximum 12,000 features, SVD seed 42 and 10 iterations. TF-IDF vectors and latent vectors are L2-normalised. Query and corpus vectors use the same trained vocabulary, IDF and projection. Unknown terms contribute no ML features; recognised terms do not guarantee relevant results.

This is actual unsupervised machine learning of corpus term relationships, not a supervised partner-suitability model. It has no relevance, rejection, grant outcome or expert preference labels. It does not learn ranking weights. LSA captures corpus-specific co-occurrence and does not provide general language understanding or guaranteed synonym recognition.

ML retrieval keeps the top 200 projects with cosine similarity at least 0.15, applying the scheduled-date filter before truncation. These are provisional retrieval parameters. Organisation filters then apply. The top-three evidence rule and keyword-based capability proxy are retained. Profile overlap becomes latent cosine similarity (negative values clamped to zero); the idea feature is project-query cosine similarity. Different modes therefore have different score meanings and are not calibrated for direct numerical comparison. No improvement over keyword retrieval has been established.

Training and reproduction (optional; not needed by website visitors):

```sh
python3 -m pip install -r requirements-ml.txt
python3 scripts/train_semantic_model.py
python3 scripts/build_page.py
node tests/semantic-shapley.test.cjs
```

The model JSON exports little-endian float32 IDF, projection and document vectors. `matcher-semantic.js` performs browser inference without a server or third-party runtime. Query text remains in the browser. The manifest records corpus SHA-256, package versions, vocabulary, seed and provenance; fixtures contain independent Python predictions for JavaScript parity checks. Retrain and regenerate fixtures whenever the corpus or training settings change. Loading validates the ordered project IDs and array sizes; automated checks also verify the exact corpus hash.

The explained variance ratio in the manifest is a decomposition diagnostic, **not recommendation accuracy**. There is no held-out expert relevance evaluation. Next: collect expert-ranked searches, compare precision@5 and missed partners against the keyword baseline, and only then consider supervised learning using separate training/validation/test queries.

## Exact Shapley explanation of the weighted ranker

Every result now includes an exact three-factor interventional Shapley explanation. The factors are idea similarity, requested-capability coverage and researcher-profile similarity. The explanation enumerates all eight feature coalitions (equivalently all six feature orders), replacing missing factors with their mean across **all candidate organisations passing the current search's retrieval, evidence and filters**, not just the first five displayed. Candidate membership and selected project evidence remain fixed.

For this additive ranker, factor i contributes `weight_i × (feature_i − mean_feature_i)`. The reference score is the weighted mean of those three background features. Reference plus three signed contributions equals the unrounded score; the displayed integer and rounded contributions can introduce small visual rounding differences. A negative contribution means below this candidate background on that factor, not negative absolute capability. Changing filters changes the background and can change explanations.

This explains the manually weighted ranker, not LSA dimensions, the retrieval stage, excluded candidates, a causal effect, or a probability of success. It does not redistribute attribution for correlated features. Exact enumeration needs no SHAP runtime package. Method references: official [LinearExplainer documentation](https://shap.readthedocs.io/en/stable/generated/shap.LinearExplainer.html) and [TruncatedSVD documentation](https://scikit-learn.org/stable/modules/generated/sklearn.decomposition.TruncatedSVD.html).

Tests verify Python/JavaScript inference agreement, evidence membership, filters, deterministic results, unknown-query behaviour, corpus identity, and Shapley efficiency, dummy, symmetry, negative contributions and all six feature orders. Saved shortlists include retrieval mode, model ID, raw features, weights, reference population and contributions; old saved items retain their original meaning.
