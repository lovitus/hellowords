# HelloWords · 词境

HelloWords is a calm, zoomable vocabulary world. Learners move from illustrated
places to objects, anatomy, nature, materials and microscopic detail, then roam
a structured lexical world containing every shipped word. Chinese meanings are
off by default, and the experience intentionally avoids quiz and streak pressure.

## Included in this version

「词汇大全」里的「实用表达」按办事顺序收录 25 个场景的 308 条双语表达，涵盖就诊取药、乘机、办公和家务。新增急诊问询、客舱用餐、访客登记、电梯问路和选衣试穿。打开一条表达可以查看例句、听发音、收藏，或进入对应场景。在实景里打开「本景词」，选择「表达」也能查阅这些内容。表达只关联使用场景，不占用图片锚点，也不计入万词表的词频排名。

The two authored phrase files in `scripts/data` use the scene ID as key and
store the English expression, Chinese gloss, English example and Chinese
translation in that order. The library build shares stable cards across
the four routes, individual scene books and the in-scene finder. It also
exports existing scene-specific examples for the exploration word cards.
Exploration loads this shared index on the first word lookup. Object cards
keep examples behind the 例句 button so nearby labels remain tappable.
Expressions without a photo anchor show both example lines immediately.

- reachable scene slices across home, city, nature, gardening, transport,
  health and microscopic science, with labels in five cumulative zoom bands;
- everyday errands with three illustrated wordbooks. Follow the bedroom laundry
  basket to the washing machines and on to the ironing board, or follow the
  checkout bag to a packing counter. Each room includes practical expressions
  for the task alongside its photographed vocabulary;
- individually illustrated destination scenes plus the large-canvas world
  atlas, whose 2604 × 989 base and 5208 × 1978 high tier preserve six audited
  source panels; no spatial scene uses an SVG cutaway;
- authored local detail zones across the scene world, grouping
  word batches around visible regions of each illustration;
- mouse, touch, wheel and pinch camera controls;
- photo magnification by wheel, pinch, or zoom buttons. A door on an object
  shows the destination name. Click the door or its “点击进入” prompt to enter.
  A fresh outward gesture at the overview returns to the parent;
- a folded minimap and a searchable photo directory. Choose a scene by its
  photograph or Chinese or English name, then follow its path back;
- English labels with optional Chinese meanings. The scene word index also
  includes related terms marked “图中未标注”. Opening one of those terms keeps
  the photograph in place;
- when several words share one spot in a photograph, tap its dot to see the
  English names and Chinese meanings, then choose a word to open its card.
  Tapping a named label opens that word directly;
- a vocabulary library with 24 everyday topics, photographic scene wordbooks,
  bilingual search, frequency and part-of-speech filters, and device-local
  favorites. Read continuously through the results or jump to a page beside
  the filters. The list shows pronunciations beside the words and measures
  each row so long definitions wrap in full. Open a scene wordbook to read
  its vocabulary or enter the scene;
- a semantic zoom plane accessible from the library where all 10,000 ranked English words remain
  reachable through four scale-dependent levels: 10 realms, 44 topics, 704
  subclusters and individual words, with collision-free screen-space bubbles;
- sense-reviewed spatial-to-lexical links that connect visible scene terms
  directly to their matching entries in the 10,000-word hierarchy;
- passive discovery tracking, searchable word focus, encounter cards and local
  pronunciation without compulsory testing;
- desktop and mobile layouts, keyboard-accessible controls and reduced motion;
- deterministic data generation, complete integrity checks and source notices;
- GitHub Actions build, browser tests, bundle analysis, and Chromium CPU/memory
  measurement.

All 10,000 ranked entries are reachable and searchable. The hosted correctness
report in `artifacts/correctness/scene-integrity.json` gives the current scene,
anchor and distinct display-term counts. It records historical human verification
and completed visual-model reviews separately.

## Local development

Requires Node.js 22.13 or newer.

```bash
npm ci
npm run dev
```

The production verification path mirrors GitHub Actions:

```bash
npm run verify
npm run test:e2e
PERF_RUN=1 npm run test:perf
```

## Vocabulary data

Frequency order comes from `wordfreq 3.1.1`; Chinese meanings and phonetics come
from ECDICT at commit `bc015ed2e24a7abef49fc6dbbb7fe32c1dadaf8b`;
semantic grouping uses the pinned Princeton WordNet 3.0 archive. Ranked data is
split into ten bands and semantic data into 44 topic shards, neither of which
is bundled into initial JavaScript.

See [data sources](docs/data-sources.md) and
[third-party notices](public/data/THIRD_PARTY_NOTICES.md) for versions,
checksums, attribution, and licenses. Ordinary CI validates committed data; the
manual generator verifies pinned upstream hashes before replacing it.

## Engineering decisions

- [Architecture](docs/architecture.md)
- [Performance budget](docs/performance-budget.md)
- [GitHub Actions workflow](.github/workflows/ci.yml)

Runtime performance reports separate visual transition latency, test-harness
latency, Chrome process CPU time, renderer task time, JS heap, DOM counts, RSS,
and Linux PSS. GitHub's `ubuntu-24.04` performance job is authoritative for PSS;
macOS reports RSS as a non-comparable local diagnostic.
